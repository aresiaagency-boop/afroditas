import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { can } from "@/lib/auth/rbac";
import { getDb, q, q1 } from "@/lib/db";
import { DEMO, DEMO_FINANCE, uid } from "@/lib/db/seed";
import { sessionSecret } from "@/lib/env";
import { inPersonError, inPersonTerm } from "@/lib/finance/inperson";
import { GUIDE_SECTIONS, getPlanKind, MAX_PRICE_CENTS, MEDIA_STORAGE_READY, MIN_PRICE_CENTS, PLAN_KINDS } from "@/lib/finance/services";
import { MAX_PLATFORM_FEE_BPS, madridMonthStart, PLATFORM_FEE_BPS, SETTLEMENT_HOLD_DAYS, settlementProof, splitOrder, verifySettlement } from "@/lib/finance/settlement";
import {
  addExpense, adminCancelOrder, adminConfirmPayment, adminDeleteOffer, adminEditOrderAmount, adminRefundOrder, adminSetOfferStatus, cancelOrderByMember, cancelOrderByPro,
  confirmOrderByMember, decideOrder, deleteExpense, deleteSettlement, deliverOrder, expenseTotals, financeSummary, getGoal, houseTotals, keyFigures, listAllOrders,
  listAllSettlements, listExpenses, listMemberOrders, listOwnOffers, listProOrders, listSettlements, offersForMember, offersOf, paySettlement, publishOffer, requestOrder,
  retireOffer, setGoal, setOfferStatus, updateOffer, voidSettlement, weeklyNet,
} from "@/lib/repos/finance";
import { screenText } from "@/lib/security/safety";

// Personas de la demostración (datos ficticios): ver src/lib/db/seed.ts.
const adrian = DEMO.member; // match con Isis
const leo = uid(51); // match con Valeria
const mateo = uid(52); // sin match con nadie
const valeria = DEMO.pro;
const isis = uid(11);
const fields = { title: "Prueba", description: "Texto de prueba", priceCents: 5000 };

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

describe("El catálogo de planes de placer", () => {
  it("son servicios a distancia, entregables con lo que la app ya tiene", () => {
    expect(PLAN_KINDS.length).toBeGreaterThanOrEqual(7);
    expect(PLAN_KINDS.length).toBeLessThanOrEqual(9);
    expect(new Set(PLAN_KINDS.map((k) => k.id)).size).toBe(PLAN_KINDS.length);
    for (const k of PLAN_KINDS) {
      expect(["chat", "reservado"]).toContain(k.channel);
      expect(k.suggested[0]).toBeGreaterThanOrEqual(MIN_PRICE_CENTS);
      expect(k.suggested[1]).toBeLessThanOrEqual(MAX_PRICE_CENTS);
      expect(k.suggested[0]).toBeLessThan(k.suggested[1]);
      // Lo que describe el plan (no su lista de «lo que no») no habla de verse.
      for (const text of [k.name, k.what, k.gets, k.delivery]) expect(inPersonTerm(text), `${k.id}: ${text}`).toBeNull();
      expect(k.what).not.toMatch(/videollamada|llamada de vídeo/i);
    }
  });

  it("cada tipo trae su guía completa, sin relleno, y pasa el filtro de la casa", () => {
    for (const k of PLAN_KINDS) {
      for (const sec of GUIDE_SECTIONS) {
        expect(k.guide[sec.key].length, `${k.id}.${sec.key}`).toBeGreaterThanOrEqual(2);
        for (const line of k.guide[sec.key]) {
          expect(line.length).toBeLessThan(220);
          expect(screenText(line).allowed, line).toBe(true);
          expect(line).not.toMatch(/garantiz|siempre ganar|ingresos asegurados|inhackeable/i);
        }
      }
      expect(k.guide.never.join(" ")).toMatch(/Nada de verse/);
    }
  });

  it("no promete subir archivos que la app aún no guarda", () => {
    expect(MEDIA_STORAGE_READY).toBe(false);
    expect(getPlanKind("no-existe")).toBeUndefined();
  });
});

describe("eval/finanzas.jsonl: reparto y barrera contra el encuentro en persona", () => {
  type Case = { id: string; kind: "split"; base: number; bps?: number; fee: number; net: number; vat: number; total: number } | { id: string; kind: "inperson"; text: string; blocked: boolean };
  const cases = readFileSync(new URL("../eval/finanzas.jsonl", import.meta.url), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Case);
  for (const c of cases) {
    it(c.id, () => {
      if (c.kind === "split") {
        const s = splitOrder(c.base, c.bps);
        expect([s.feeCents, s.netCents, s.vatCents, s.totalCents]).toEqual([c.fee, c.net, c.vat, c.total]);
        expect(s.feeCents + s.netCents).toBe(c.base);
        expect(s.feeBps).toBeLessThanOrEqual(MAX_PLATFORM_FEE_BPS);
      } else {
        expect(!!inPersonError(c.text), c.text).toBe(c.blocked);
      }
    });
  }
  it("la casa se queda el 20 % y ese es también el tope", () => {
    expect(PLATFORM_FEE_BPS).toBe(2000);
    expect(MAX_PLATFORM_FEE_BPS).toBe(2000);
    expect(PLATFORM_FEE_BPS).toBeLessThanOrEqual(MAX_PLATFORM_FEE_BPS);
  });
});

describe("Ofrecer un plan: solo ella, solo del catálogo, solo con la edad verificada", () => {
  it("un Amado, administración o un tipo inventado no publican nada", async () => {
    expect(await publishOffer(adrian, "carta-de-deseo", fields)).toEqual({ ok: false, reason: "unverified" });
    expect(await publishOffer(DEMO.admin, "carta-de-deseo", fields)).toEqual({ ok: false, reason: "unverified" });
    expect(await publishOffer(valeria, "cita-en-hotel", fields)).toEqual({ ok: false, reason: "kind" });
    expect(await publishOffer(valeria, "audio-al-oido", { ...fields, priceCents: 499 })).toEqual({ ok: false, reason: "price" });
    expect(await publishOffer(valeria, "audio-al-oido", { ...fields, priceCents: 500_001 })).toEqual({ ok: false, reason: "price" });
  });

  it("una Amante sin verificar no ofrece, y un plan vivo por tipo", async () => {
    await q(`UPDATE users SET age_verified_at = NULL WHERE id = $1::uuid`, [uid(17)]);
    expect(await publishOffer(uid(17), "carta-de-deseo", fields)).toEqual({ ok: false, reason: "unverified" });
    await q(`UPDATE users SET age_verified_at = now() WHERE id = $1::uuid`, [uid(17)]);
    expect(await publishOffer(valeria, "carta-de-deseo", fields)).toEqual({ ok: false, reason: "exists" });
    const res = await publishOffer(valeria, "audio-al-oido", fields);
    expect(res.ok).toBe(true);
    expect((await listOwnOffers(valeria)).map((o) => o.kind.id).sort()).toEqual(["audio-al-oido", "carta-de-deseo", "pieza-a-medida", "rol-por-mensajes"]);
  });

  it("nadie edita, pausa ni retira el plan de otra", async () => {
    expect(await updateOffer(isis, DEMO_FINANCE.valeriaCarta, fields)).toBe(false);
    expect(await setOfferStatus(isis, DEMO_FINANCE.valeriaCarta, "paused")).toBe(false);
    expect(await retireOffer(isis, DEMO_FINANCE.valeriaCarta)).toEqual({ ok: false });
    expect(await updateOffer(valeria, DEMO_FINANCE.valeriaCarta, { title: "La reina te escribe", description: "Una carta larga.", priceCents: 6000 })).toBe(true);
  });

  it("un Amado ve los planes de las Amantes con las que tiene match, y solo los activos", async () => {
    expect((await offersForMember(adrian)).map((o) => o.proAlias)).toEqual(["isis.dorada", "isis.dorada"]);
    expect(await offersForMember(mateo)).toEqual([]);
    const forLeo = await offersForMember(leo);
    expect(forLeo.every((o) => o.proAlias === "valeria.noir" && o.status === "active")).toBe(true);
    expect(forLeo.some((o) => o.kind.id === "pieza-a-medida")).toBe(false); // en pausa
    const profile = await offersOf({ id: mateo, role: "member" }, "valeria.noir");
    expect(profile.offers.length).toBeGreaterThan(0); // los ve en su perfil…
    expect(profile.canOrder).toBe(false); // …pero sin match no puede pedir
  });
});

describe("Un pedido, de principio a fin", () => {
  let orderId = "";

  it("sin match no se pide; con match sí, y solo uno abierto por pareja y tipo", async () => {
    expect(await requestOrder(mateo, DEMO_FINANCE.valeriaCarta, "")).toEqual({ ok: false, reason: "match" });
    expect(await requestOrder(adrian, DEMO_FINANCE.valeriaCarta, "")).toEqual({ ok: false, reason: "match" });
    expect(await requestOrder(valeria, DEMO_FINANCE.isisGuion, "")).toEqual({ ok: false, reason: "offer" }); // una Amante no pide
    expect(await requestOrder(adrian, DEMO_FINANCE.valeriaPieza, "")).toEqual({ ok: false, reason: "offer" }); // en pausa
    const res = await requestOrder(adrian, DEMO_FINANCE.isisGuion, "Con velas.");
    expect(res).toMatchObject({ ok: true, proId: isis });
    if (res.ok) orderId = res.id;
    expect(await requestOrder(adrian, DEMO_FINANCE.isisGuion, "")).toEqual({ ok: false, reason: "open" });
    // El audio ya lo tenía pedido (datos de ejemplo): tampoco se duplica.
    expect(await requestOrder(adrian, DEMO_FINANCE.isisAudio, "")).toEqual({ ok: false, reason: "open" });
  });

  it("el precio y el reparto quedan congelados en el pedido: 80 % para ella, 20 % para la casa, IVA aparte", async () => {
    const o = (await listMemberOrders(adrian)).find((x) => x.id === orderId)!;
    expect([o.baseCents, o.feeBps, o.feeCents, o.netCents, o.vatCents, o.totalCents]).toEqual([9000, 2000, 1800, 7200, 1890, 10890]);
    expect(o.status).toBe("requested");
    await updateOffer(isis, DEMO_FINANCE.isisGuion, { title: "Tu ritual, escrito", description: "", priceCents: 20000 });
    expect((await listMemberOrders(adrian)).find((x) => x.id === orderId)!.baseCents).toBe(9000);
  });

  it("cada paso lo da quien debe, y en su orden", async () => {
    expect(await adminConfirmPayment(orderId, "REF-1")).toEqual({ ok: false }); // aún no aceptado
    expect(await decideOrder(valeria, orderId, true)).toEqual({ ok: false }); // otra Amante
    expect(await decideOrder(adrian, orderId, true)).toEqual({ ok: false });
    expect((await decideOrder(isis, orderId, true)).ok).toBe(true);
    expect(await deliverOrder(isis, orderId)).toEqual({ ok: false }); // sin cobrar no se entrega
    expect(await confirmOrderByMember(adrian, orderId)).toEqual({ ok: false });
    expect((await adminConfirmPayment(orderId, "REF-1")).ok).toBe(true);
    expect(await cancelOrderByMember(adrian, orderId)).toEqual({ ok: false }); // ya pagado: él no lo cancela solo
    expect(await deliverOrder(valeria, orderId)).toEqual({ ok: false });
    expect((await deliverOrder(isis, orderId)).ok).toBe(true);
    expect(await confirmOrderByMember(leo, orderId)).toEqual({ ok: false }); // otro Amado
    expect((await confirmOrderByMember(adrian, orderId)).ok).toBe(true);
  });

  it("al confirmar nace la liquidación, con su huella, su sello y su plazo de espera", async () => {
    const s = (await listSettlements(isis)).find((x) => x.orderId === orderId)!;
    expect([s.baseCents, s.feeCents, s.netCents, s.status, s.intact]).toEqual([9000, 1800, 7200, "verified", true]);
    const days = (Date.parse(s.payableAt) - Date.parse(s.confirmedAt)) / 86_400_000;
    expect(Math.round(days)).toBe(SETTLEMENT_HOLD_DAYS);
    expect(await paySettlement(s.id, "PAGO-1")).toEqual({ ok: false, reason: "early" });
    await q(`UPDATE pleasure_settlements SET payable_at = now() - interval '1 minute' WHERE id = $1::uuid`, [s.id]);
    expect(await paySettlement(s.id, "PAGO-1")).toMatchObject({ ok: true, proId: isis, netCents: 7200 });
    expect(await paySettlement(s.id, "PAGO-2")).toEqual({ ok: false, reason: "missing" });
    expect(await deleteSettlement(s.id)).toEqual({ ok: false }); // una pagada no se borra
  });

  it("si alguien toca un importe en la base, la liquidación deja de coincidir y no se paga", async () => {
    const before = (await listAllSettlements()).find((x) => x.id === DEMO_FINANCE.settlementPayable)!;
    expect([before.status, before.intact, before.netCents]).toEqual(["payable", true, 4800]);
    await q(`UPDATE pleasure_settlements SET net_cents = 5400, fee_cents = 600 WHERE id = $1::uuid`, [DEMO_FINANCE.settlementPayable]);
    expect((await listAllSettlements()).find((x) => x.id === DEMO_FINANCE.settlementPayable)!.intact).toBe(false);
    expect(await paySettlement(DEMO_FINANCE.settlementPayable, "PAGO-X")).toEqual({ ok: false, reason: "tampered" });
    await q(`UPDATE pleasure_settlements SET net_cents = 4800, fee_cents = 1200 WHERE id = $1::uuid`, [DEMO_FINANCE.settlementPayable]);
    expect((await listAllSettlements()).find((x) => x.id === DEMO_FINANCE.settlementPayable)!.intact).toBe(true);
  });

  it("la prueba cubre quién, cuánto y cuándo", () => {
    const f = { orderId: "o", proId: "p", memberId: "m", kind: "carta-de-deseo", baseCents: 6000, feeBps: 2000, feeCents: 1200, netCents: 4800, confirmedAt: "2026-12-01T00:00:00.000Z" };
    const proof = settlementProof(f);
    expect(proof).toMatch(/^[0-9a-f]{64}$/);
    expect(settlementProof({ ...f, proId: "otra" })).not.toBe(proof);
    expect(settlementProof({ ...f, netCents: 4801 })).not.toBe(proof);
    expect(verifySettlement({ ...f, feeBps: 2500, feeCents: 1500, netCents: 4500 }, proof, "0".repeat(64), sessionSecret())).toBe(false);
  });
});

describe("Cancelar y devolver", () => {
  it("él cancela antes de pagar; ella, hasta antes de entregar; lo cobrado queda por devolver", async () => {
    const bruno = uid(56);
    expect((await cancelOrderByMember(adrian, DEMO_FINANCE.orderRequested)).ok).toBe(false); // el pedido es de Bruno
    expect((await decideOrder(valeria, DEMO_FINANCE.orderRequested, true)).ok).toBe(true);
    expect((await adminConfirmPayment(DEMO_FINANCE.orderRequested, "REF-B")).ok).toBe(true);
    expect(await cancelOrderByPro(isis, DEMO_FINANCE.orderRequested)).toEqual({ ok: false });
    expect(await cancelOrderByPro(valeria, DEMO_FINANCE.orderRequested)).toMatchObject({ ok: true, wasPaid: true, memberId: bruno });
    expect((await listMemberOrders(bruno)).find((o) => o.id === DEMO_FINANCE.orderRequested)!.refundDue).toBe(true);
    expect((await houseTotals()).refundsDue).toBeGreaterThanOrEqual(1);
    expect((await adminRefundOrder(DEMO_FINANCE.orderRequested, "DEV-1")).ok).toBe(true);
    expect((await listMemberOrders(bruno)).find((o) => o.id === DEMO_FINANCE.orderRequested)!.status).toBe("refunded");
  });

  it("dirección cambia un importe solo antes del cobro, cancela cualquier pedido vivo y no reembolsa lo ya pagado a la Amante", async () => {
    expect((await adminEditOrderAmount(DEMO_FINANCE.orderAccepted, 5000)).ok).toBe(true);
    const o = (await listMemberOrders(adrian)).find((x) => x.id === DEMO_FINANCE.orderAccepted)!;
    expect([o.baseCents, o.feeCents, o.netCents, o.vatCents]).toEqual([5000, 1000, 4000, 1050]);
    expect(await adminEditOrderAmount(DEMO_FINANCE.orderHold, 5000)).toEqual({ ok: false }); // ya confirmado
    expect(await adminCancelOrder(DEMO_FINANCE.orderAccepted, "Prueba")).toMatchObject({ ok: true, wasPaid: false });
    expect(await adminCancelOrder(DEMO_FINANCE.orderAccepted, "Otra vez")).toEqual({ ok: false });
    expect(await adminRefundOrder(DEMO_FINANCE.orderPaid, "DEV-2")).toEqual({ ok: false, reason: "settled" });
  });

  it("dirección anula o borra una liquidación sin pagar, pausa y borra planes, pero no publica por nadie", async () => {
    expect((await voidSettlement(DEMO_FINANCE.settlementHold, "Prueba")).ok).toBe(true);
    expect(await voidSettlement(DEMO_FINANCE.settlementPaid, "No")).toEqual({ ok: false });
    expect((await deleteSettlement(DEMO_FINANCE.settlementHold)).ok).toBe(true);
    expect((await adminSetOfferStatus(DEMO_FINANCE.isisAudio, "paused")).ok).toBe(true);
    expect((await offersForMember(adrian)).some((o) => o.id === DEMO_FINANCE.isisAudio)).toBe(false);
    expect((await adminDeleteOffer(DEMO_FINANCE.isisAudio)).ok).toBe(true);
    const repo = readFileSync(new URL("../src/lib/repos/finance.ts", import.meta.url), "utf8");
    // Una sola inserción de planes en toda la capa de datos, y es la de ella.
    expect(repo.match(/INSERT INTO pleasure_plans/g)).toHaveLength(1);
    expect(repo.slice(repo.indexOf("/* ── Dirección")).includes("INSERT INTO pleasure_plans")).toBe(false);
  });
});

describe("Tus Finanzas: cada Amante ve lo suyo, y sus gastos son solo suyos", () => {
  it("el resumen suma planes y comisiones, y separa en espera, pagable y cobrado", async () => {
    const s = await financeSummary(valeria, madridMonthStart());
    expect(s.plans.paidCents).toBe(12000); // «Siete noches»: 150 € menos el 20 %
    expect(s.plans.dueCents).toBe(4800); // la carta, con el plazo cumplido
    expect(s.commissions.dueCents).toBe(14900); // la comisión del paquete de Leo
    expect(s.all.dueCents).toBe(s.plans.dueCents + s.commissions.dueCents);
    expect(s.all.totalCents).toBe(s.plans.totalCents + s.commissions.totalCents);
    expect((await weeklyNet(valeria)).length).toBe(12);
    expect((await keyFigures(valeria)).confirmed).toBeGreaterThanOrEqual(2);
  });

  it("pedidos, liquidaciones y resumen no cruzan de una Amante a otra", async () => {
    expect((await listProOrders(valeria)).every((o) => o.proAlias === "valeria.noir")).toBe(true);
    expect((await listProOrders(isis)).every((o) => o.proAlias === "isis.dorada")).toBe(true);
    expect((await listSettlements(isis)).every((x) => x.proAlias === "isis.dorada")).toBe(true);
    expect((await listMemberOrders(leo)).every((o) => o.memberAlias === "leo.park")).toBe(true);
    expect(await listProOrders(adrian)).toEqual([]);
  });

  it("gastos y objetivo: solo los escribe y los lee ella", async () => {
    expect((await listExpenses(valeria)).length).toBe(3);
    expect(await listExpenses(isis)).toEqual([]);
    const one = (await listExpenses(valeria))[0]!;
    expect(await deleteExpense(isis, one.id)).toBe(false);
    expect(await addExpense(adrian, { concept: "No", category: "otros", amountCents: 100, spentOn: "2026-12-01" })).toBe(false);
    expect(await addExpense(isis, { concept: "Micrófono", category: "equipo", amountCents: 4500, spentOn: "2026-12-01" })).toBe(true);
    expect((await expenseTotals(isis, "2026-01-01")).totalCents).toBe(4500);
    expect(await getGoal(valeria)).toBe(150000);
    expect(await setGoal(adrian, 1000)).toBe(false);
    expect(await getGoal(isis)).toBeNull();
  });

  it("dirección ve pedidos y liquidaciones, pero no la nota de él ni los gastos de ella", async () => {
    const all = await listAllOrders();
    expect(all.length).toBeGreaterThanOrEqual(5);
    expect(all.every((o) => o.note === "")).toBe(true);
    const repo = readFileSync(new URL("../src/lib/repos/finance.ts", import.meta.url), "utf8");
    const admin = repo.slice(repo.indexOf("/* ── Dirección"));
    expect(admin).not.toMatch(/finance_expenses|finance_goals/);
    // Toda consulta de gastos u objetivo lleva el identificador de su dueña.
    for (const m of repo.matchAll(/(FROM|INTO|UPDATE) finance_(expenses|goals)[^`]*`/g)) expect(m[0], m[0]).toMatch(/pro_id|u\.id = \$1/);
    const page = readFileSync(new URL("../src/app/(app)/admin/finanzas/page.tsx", import.meta.url), "utf8");
    expect(page).not.toMatch(/listExpenses|getGoal|expenseTotals/);
  });
});

describe("Permisos y forma del sistema", () => {
  it("cada papel tiene lo suyo y nada más", () => {
    expect(can("professional", "plan.offer")).toBe(true);
    expect(can("member", "plan.offer")).toBe(false);
    expect(can("admin", "plan.offer")).toBe(false); // dirección no publica planes
    expect(can("member", "plan.order")).toBe(true);
    expect(can("professional", "plan.order")).toBe(false);
    expect(can("professional", "finance.own")).toBe(true);
    expect(can("admin", "finance.own")).toBe(false);
    expect(can("admin", "finance.manage")).toBe(true);
    expect(can("professional", "finance.manage")).toBe(false);
    expect(can("member", "finance.manage")).toBe(false);
  });

  it("toda acción pasa por su permiso; las del panel de ella piden además el pase de Tus Finanzas", () => {
    const src = readFileSync(new URL("../src/app/finance-actions.ts", import.meta.url), "utf8");
    const actions = src.split(/\nexport async function /).slice(1);
    expect(actions.length).toBeGreaterThanOrEqual(22);
    const owner = ["publishPlan", "updatePlan", "togglePlan", "retirePlan", "answerOrder", "deliverPlan", "cancelOrderAsPro", "addMyExpense", "removeMyExpense", "saveMyGoal"];
    const member = ["orderPlan", "cancelMyOrder", "confirmReceived"];
    for (const body of actions) {
      const name = body.slice(0, body.indexOf("("));
      if (name === "leaveFinance") continue;
      const head = body.slice(0, 420);
      if (owner.includes(name)) expect(/await finance\("(plan\.offer|finance\.own)"/.test(head), name).toBe(true);
      else if (member.includes(name)) expect(/await guard\("plan\.order"/.test(head), name).toBe(true);
      else expect(/return director\(/.test(head), name).toBe(true);
    }
    expect(src).toMatch(/hasPass\("finanzas", v\.id\)/);
    expect(src).toMatch(/guard\("finance\.manage"/);
    // Los textos de ella y de él pasan el filtro de la casa y la barrera contra el encuentro en persona.
    expect(src.match(/textError\(/g)!.length).toBeGreaterThanOrEqual(4);
  });

  it("las tablas de planes no tienen lugar, hora de cita ni agenda, y la casa nunca pasa del 20 %", async () => {
    const cols = await q<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_name LIKE 'pleasure\\_%' OR table_name LIKE 'finance\\_%'`,
    );
    expect(cols.length).toBeGreaterThan(40);
    for (const c of cols) expect(`${c.table_name}.${c.column_name}`).not.toMatch(/place|location|address|lugar|direccion|meet|cita|starts_at|ends_at|duration|hotel|agenda|booking/);
    await expect(q(`UPDATE pleasure_orders SET fee_bps = 2500 WHERE id = $1::uuid`, [DEMO_FINANCE.orderPaid])).rejects.toThrow();
    await expect(q(`UPDATE pleasure_orders SET fee_cents = 9000, net_cents = 6000 WHERE id = $1::uuid`, [DEMO_FINANCE.orderPaid])).rejects.toThrow();
    const repo = readFileSync(new URL("../src/lib/repos/finance.ts", import.meta.url), "utf8");
    expect(repo).not.toMatch(/\b(encounters|appointments|services|messages)\b\s+[a-z]\b.*(JOIN|FROM)/);
    expect((await q1<{ n: number }>(`SELECT count(*)::int AS n FROM pleasure_orders WHERE fee_cents * 10000 > base_cents::bigint * 2000`))!.n).toBe(0);
  });
});
