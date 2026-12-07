import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb, q, q1 } from "@/lib/db";
import { DEMO, DEMO_FINANCE, DEMO_HOUSE, DEMO_TEMPLES, uid } from "@/lib/db/seed";
import { PLANS } from "@/lib/billing/plans";
import { PLATFORM_FEE_BPS } from "@/lib/finance/settlement";
import { adminConfirmPayment, adminRefundOrder, confirmOrderByMember, decideOrder, deliverOrder, listSettlements, requestOrder } from "@/lib/repos/finance";
import { answerInvite, housesOf, leaveHouse } from "@/lib/repos/house";
import { houseCommissions, listTempleDues, payTempleCommissions, syncTempleCommissions } from "@/lib/repos/temple-commissions";
import { MAX_TEMPLE_COMMISSION_BPS, TEMPLE_COMMISSION_BPS, TEMPLE_COMMISSION_HOLD_DAYS, templeCommission } from "@/lib/temples/commission";
import { HOUSE_TERMS } from "@/lib/temples/house";

// Personas de la demostración (datos ficticios): ver src/lib/db/seed.ts.
const club = DEMO_HOUSE.owner; // lleva el Templo de Madrid
const temple = DEMO_TEMPLES.madrid.id;
const valeria = DEMO.pro; // invitada, sin contestar; tiene tres liquidaciones antiguas con Leo
const isis = uid(11); // figura en la casa desde hace 39 días
const leo = uid(51); // match con Valeria
const quota = PLANS["diosa-gestion"].monthlyCents;
const rows = (where = "true") => q<{ source: string; pro_id: string; base_cents: number; house_cents: number; amount_cents: number; status: string; source_ref: string }>(`SELECT source, pro_id, base_cents, house_cents, amount_cents, status, source_ref FROM temple_commissions WHERE ${where} ORDER BY created_at`);

/** Un plan de Valeria pedido por Leo, de principio a fin: devuelve el pedido y su liquidación. */
async function soldPlan(): Promise<{ orderId: string; settlementId: string; netCents: number; feeCents: number; baseCents: number }> {
  const order = await requestOrder(leo, DEMO_FINANCE.valeriaRol, "");
  if (!order.ok) throw new Error(`no se pudo pedir: ${order.reason}`);
  expect((await decideOrder(valeria, order.id, true)).ok).toBe(true);
  expect((await adminConfirmPayment(order.id, "TRANSF-PRUEBA")).ok).toBe(true);
  expect((await deliverOrder(valeria, order.id)).ok).toBe(true);
  expect((await confirmOrderByMember(leo, order.id)).ok).toBe(true);
  const s = (await q1<{ id: string; net_cents: number; fee_cents: number; base_cents: number }>(`SELECT id, net_cents, fee_cents, base_cents FROM pleasure_settlements WHERE order_id = $1::uuid`, [order.id]))!;
  return { orderId: order.id, settlementId: s.id, netCents: s.net_cents, feeCents: s.fee_cents, baseCents: s.base_cents };
}

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

describe("La regla: la paga la casa, de su parte", () => {
  it("el 10 % de la base, y nunca más que la parte de la casa", () => {
    expect(TEMPLE_COMMISSION_BPS).toBe(1000);
    expect(TEMPLE_COMMISSION_BPS).toBeLessThanOrEqual(MAX_TEMPLE_COMMISSION_BPS);
    expect(MAX_TEMPLE_COMMISSION_BPS).toBeLessThan(PLATFORM_FEE_BPS); // cabe siempre dentro del 20 % de la casa
    expect(templeCommission(6000, 1200)).toBe(600);
    expect(templeCommission(12000, 2400)).toBe(1200);
    expect(templeCommission(999, 199)).toBe(99);
    expect(templeCommission(quota, quota)).toBe(quota / 10);
    // Si la casa cobró menos (un pedido antiguo con otro reparto), la comisión se queda en lo que cobró la casa.
    expect(templeCommission(10000, 500)).toBe(500);
    expect(templeCommission(10000, 0)).toBe(0);
    expect(templeCommission(10000, 2000, 5000)).toBe(1000); // un porcentaje mayor se recorta al tope
    expect(templeCommission(-1, 100)).toBe(0);
    expect(templeCommission(10.5, 100)).toBe(0);
  });

  it("el compromiso lo dice: sale de AFRODITAS, no de ella, y nunca de un encuentro", () => {
    const text = HOUSE_TERMS.join(" ");
    expect(text).toMatch(/Sale de la parte de AFRODITAS; a la Amante no se le descuenta nada/);
    expect(text).toMatch(/No hay comisión sobre encuentros/);
    expect(text).toMatch(/no cobra a ninguna Amante por figurar, ni un porcentaje de lo que gane/);
    expect(text).toMatch(/solo ve el total de cada mes/);
  });

  it("el repositorio solo escribe en su propia tabla: no toca liquidaciones, pedidos ni cuotas", () => {
    const repo = readFileSync(new URL("../src/lib/repos/temple-commissions.ts", import.meta.url), "utf8");
    const written = [...repo.matchAll(/(?:INSERT INTO|UPDATE|DELETE FROM)\s+([a-z_]+)/g)].map((m) => m[1]);
    expect(written.length).toBeGreaterThanOrEqual(4);
    expect([...new Set(written)]).toEqual(["temple_commissions"]);
    expect(repo).not.toMatch(/encounters|appointments|services\b|agenda/);
    const action = readFileSync(new URL("../src/app/house-actions.ts", import.meta.url), "utf8");
    expect(action.slice(action.indexOf("export async function payTempleAction"))).toMatch(/await guard\("commission\.pay"/);
  });
});

describe("Qué genera comisión", () => {
  it("la cuota de quien figura en la casa; nada de quien solo está invitada, aunque tenga liquidaciones", async () => {
    await syncTempleCommissions();
    const all = await rows();
    expect(all).toEqual([expect.objectContaining({ source: "cuota", pro_id: isis, base_cents: quota, house_cents: quota, amount_cents: quota / 10, status: "pending" })]);
    expect((await listSettlements(valeria)).length).toBeGreaterThanOrEqual(3);
    expect(all.some((r) => r.pro_id === valeria)).toBe(false);
  });

  it("apuntar dos veces no duplica nada", async () => {
    await syncTempleCommissions();
    await syncTempleCommissions();
    expect((await rows()).length).toBe(1);
  });

  it("el club ve totales por mes, sin nombres ni operaciones sueltas; otra cuenta no ve nada", async () => {
    const months = await houseCommissions(club);
    expect(months).toEqual([{ month: new Date().toISOString().slice(0, 7), pendingCents: quota / 10, paidCents: 0, operations: 1 }]);
    const json = JSON.stringify(months);
    expect(json).not.toMatch(/isis|alias|pro|settlement|[0-9a-f]{8}-[0-9a-f]{4}/i);
    expect(await houseCommissions(valeria)).toEqual([]);
    expect(await houseCommissions(DEMO.admin)).toEqual([]);
  });

  it("lo vendido antes de entrar en la casa no cuenta; lo vendido después sí, y a ella no se le descuenta nada", async () => {
    const invite = (await housesOf(valeria)).find((h) => h.status === "invited")!;
    expect(await answerInvite(valeria, invite.id, true)).not.toBeNull();
    await syncTempleCommissions();
    // Sus tres liquidaciones antiguas son de antes de aceptar: ninguna genera comisión. Su cuota vigente empezó antes: tampoco.
    expect((await rows(`pro_id = '${valeria}'`)).length).toBe(0);

    const sale = await soldPlan();
    expect(sale).toMatchObject({ baseCents: 12000, feeCents: 2400, netCents: 9600 });
    await syncTempleCommissions();
    const mine = await rows(`pro_id = '${valeria}'`);
    expect(mine).toEqual([expect.objectContaining({ source: "plan", source_ref: sale.settlementId, base_cents: 12000, house_cents: 2400, amount_cents: 1200, status: "pending" })]);
    // Lo de ella sigue siendo el 80 %: la comisión ha salido de los 2.400 de la casa.
    expect((await q1<{ net_cents: number; fee_cents: number }>(`SELECT net_cents, fee_cents FROM pleasure_settlements WHERE id = $1::uuid`, [sale.settlementId]))).toEqual({ net_cents: 9600, fee_cents: 2400 });
    expect((await houseCommissions(club))[0]).toMatchObject({ pendingCents: quota / 10 + 1200, operations: 2 });
  });

  it("si el plan se devuelve, su comisión se anula", async () => {
    const sale = await soldPlan();
    await syncTempleCommissions();
    expect((await rows(`source_ref = '${sale.settlementId}'`))[0]).toMatchObject({ status: "pending", amount_cents: 1200 });
    expect((await adminRefundOrder(sale.orderId, "DEVOLUCION-PRUEBA")).ok).toBe(true);
    await syncTempleCommissions();
    expect((await rows(`source_ref = '${sale.settlementId}'`))[0]).toMatchObject({ status: "void" });
    expect((await houseCommissions(club))[0]).toMatchObject({ pendingCents: quota / 10 + 1200, operations: 2 });
  });

  it("si ella deja la casa, lo que venda después ya no genera comisión", async () => {
    const mine = (await housesOf(valeria)).find((h) => h.status === "active")!;
    expect(await leaveHouse(valeria, mine.id)).not.toBeNull();
    const before = (await rows()).length;
    const sale = await soldPlan();
    await syncTempleCommissions();
    expect((await rows()).length).toBe(before);
    expect((await rows(`source_ref = '${sale.settlementId}'`)).length).toBe(0);
  });

  it("un Templo suspendido o sin cuenta propia no genera comisiones nuevas", async () => {
    await q(`DELETE FROM temple_commissions WHERE source = 'cuota'`);
    await q(`UPDATE temples SET status = 'suspended' WHERE id = $1::uuid`, [temple]);
    await syncTempleCommissions();
    expect((await rows(`source = 'cuota'`)).length).toBe(0);
    await q(`UPDATE temples SET status = 'affiliated' WHERE id = $1::uuid`, [temple]);
    await syncTempleCommissions();
    expect((await rows(`source = 'cuota'`)).length).toBe(1);
  });
});

describe("Pagar la comisión", () => {
  it("no se paga antes del plazo; pasado el plazo, Dirección paga todo lo cumplido de una vez", async () => {
    let due = (await listTempleDues()).find((d) => d.templeId === temple)!;
    expect(due).toMatchObject({ payableCents: 0, holdCents: quota / 10 + 1200, paidCents: 0, ownerAlias: "club.venus" });
    expect(await payTempleCommissions(temple, "TRANSF-PRONTO")).toEqual({ ok: false });
    await q(`UPDATE temple_commissions SET earned_at = now() - make_interval(days => $1::int) WHERE status = 'pending' AND source = 'plan'`, [TEMPLE_COMMISSION_HOLD_DAYS + 1]);
    due = (await listTempleDues()).find((d) => d.templeId === temple)!;
    expect(due).toMatchObject({ payableCents: 1200, holdCents: quota / 10 });
    expect(await payTempleCommissions(temple, "TRANSF-COMISION-1")).toMatchObject({ ok: true, cents: 1200, operations: 1, ownerId: club });
    expect(await payTempleCommissions(temple, "TRANSF-COMISION-2")).toEqual({ ok: false });
    expect((await houseCommissions(club)).reduce((s, m) => s + m.paidCents, 0)).toBe(1200);
    expect(await payTempleCommissions(DEMO_TEMPLES.barcelona.id, "TRANSF")).toEqual({ ok: false });
  });

  it("la base no admite una comisión mayor que la parte de la casa, ni por encima del 10 %, ni repetida", async () => {
    const ins = (amount: number, house: number, bps: number, ref: string) =>
      q(`INSERT INTO temple_commissions (temple_id, source, source_ref, base_cents, house_cents, bps, amount_cents, earned_at) VALUES ($1::uuid, 'plan', $5, 10000, $3::int, $4::int, $2::int, now())`, [temple, amount, house, bps, ref]);
    await expect(ins(2001, 2000, 1000, "prueba-mayor")).rejects.toThrow();
    await expect(ins(1000, 2000, 1001, "prueba-porcentaje")).rejects.toThrow();
    await ins(1000, 2000, 1000, "prueba-unica");
    await expect(ins(1000, 2000, 1000, "prueba-unica")).rejects.toThrow();
    await expect(q(`INSERT INTO temple_commissions (temple_id, source, source_ref, base_cents, house_cents, bps, amount_cents, earned_at) VALUES ($1::uuid, 'encuentro', 'prueba-encuentro', 10000, 2000, 1000, 1000, now())`, [temple])).rejects.toThrow();
  });
});
