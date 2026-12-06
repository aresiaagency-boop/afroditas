import { beforeAll, describe, expect, it } from "vitest";
import { can } from "@/lib/auth/rbac";
import { COMMISSION_BPS, COMMISSIONABLE, commissionProof, commissionSeal, HOLD_DAYS, MAX_COMMISSION_BPS, quoteCommission, verifyCommission } from "@/lib/billing/commissions";
import { PLANS } from "@/lib/billing/plans";
import { getDb, q, q1 } from "@/lib/db";
import { DEMO, DEMO_COMMISSIONS, uid } from "@/lib/db/seed";
import { cancelMembership, setMembership } from "@/lib/repos/billing";
import { answerReferral, createReferral, listAllCommissions, listCommissions, listReferrals, payCommission, referable } from "@/lib/repos/commissions";

// Datos ficticios: ver src/lib/db/seed.ts.
const valeria = DEMO.pro; // match con Leo (El Portal Rojo) y con Bruno (Ultra)
const isis = uid(11); // match con Adrián
const bruno = uid(56); // Ultra, con una recomendación de Valeria sin responder
const mateo = uid(52); // Oro; sin match con nadie
const nico = uid(55); // sin paquete
const secret = new TextEncoder().encode("clave-de-prueba");

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

describe("comisión: cuánto y sobre qué", () => {
  it("nunca pasa del 10 %", () => {
    expect(MAX_COMMISSION_BPS).toBe(1000);
    for (const id of COMMISSIONABLE) {
      expect(COMMISSION_BPS[id]).toBeGreaterThan(0);
      expect(COMMISSION_BPS[id]).toBeLessThanOrEqual(MAX_COMMISSION_BPS);
      const quote = quoteCommission(id, null)!;
      expect(quote.amountCents).toBeLessThanOrEqual(Math.floor(PLANS[id].monthlyCents / 10));
    }
  });

  it("cliente nuevo: sobre el precio; subida: sobre la diferencia; renovar o bajar: nada", () => {
    expect(quoteCommission("portal-rojo", null)).toEqual({ kind: "new", baseCents: 149000, rateBps: 1000, amountCents: 14900 });
    expect(quoteCommission("oro", null)).toEqual({ kind: "new", baseCents: 9900, rateBps: 1000, amountCents: 990 });
    expect(quoteCommission("macho-alfa", "ultra")).toEqual({ kind: "upgrade", baseCents: 34100, rateBps: 1000, amountCents: 3410 });
    expect(quoteCommission("ultra", "ultra")).toBeNull();
    expect(quoteCommission("oro", "macho-alfa")).toBeNull();
  });

  it("solo los paquetes de Amado dan comisión", () => {
    expect([...COMMISSIONABLE]).toEqual(["oro", "ultra", "macho-alfa", "portal-rojo"]);
  });

  it("la huella y el sello detectan cualquier cambio", () => {
    const facts = { referralId: "r", proId: "p", memberId: "m", plan: "ultra", kind: "new", baseCents: 24900, rateBps: 1000, amountCents: 2490, verifiedAt: "2026-12-06T10:00:00.000Z" };
    const proof = commissionProof(facts);
    const seal = commissionSeal(secret, proof);
    expect(proof).toMatch(/^[0-9a-f]{64}$/);
    expect(verifyCommission(facts, proof, seal, secret)).toBe(true);
    expect(verifyCommission({ ...facts, amountCents: 24900 }, proof, seal, secret)).toBe(false); // importe inflado
    expect(verifyCommission({ ...facts, proId: "otra" }, proof, seal, secret)).toBe(false); // otra beneficiaria
    expect(verifyCommission({ ...facts, rateBps: 2000, amountCents: 4980 }, commissionProof({ ...facts, rateBps: 2000, amountCents: 4980 }), seal, secret)).toBe(false); // por encima del tope
    expect(verifyCommission(facts, proof, seal, new TextEncoder().encode("otra-clave"))).toBe(false);
  });
});

describe("comisiones: quien no debe, no puede", () => {
  it("los permisos por rol", () => {
    expect(can("professional", "referral.create")).toBe(true);
    expect(can("member", "referral.create")).toBe(false);
    expect(can("member", "referral.answer")).toBe(true);
    expect(can("professional", "referral.answer")).toBe(false);
    expect(can("admin", "commission.pay")).toBe(true);
    expect(can("professional", "commission.pay")).toBe(false);
  });

  it("solo se recomienda a un Amado con match, y un paquete que no tenga ya", async () => {
    expect((await referable(valeria)).map((p) => p.alias).sort()).toEqual(["bruno.s", "leo.park"]);
    expect(await createReferral(valeria, "mateo_bcn", "ultra")).toEqual({ ok: false, reason: "match" }); // sin match
    expect(await createReferral(valeria, "leo.park", "ultra")).toEqual({ ok: false, reason: "has" }); // ya tiene uno superior
    expect(await createReferral(valeria, "bruno.s", "ultra")).toEqual({ ok: false, reason: "has" }); // ya tiene ese
    expect(await createReferral(valeria, "bruno.s", "diosa-gestion")).toEqual({ ok: false, reason: "plan" });
    expect(await createReferral(valeria, "bruno.s", "macho-alfa")).toEqual({ ok: false, reason: "open" }); // ya se lo recomendó (semilla)
  });

  it("sin la confirmación del Amado no hay comisión", async () => {
    // Bruno sube a Macho Alfa sin haber confirmado la recomendación de Valeria.
    const before = (await listCommissions(valeria)).length;
    expect(await setMembership(bruno, "macho-alfa", 30)).toBe(true);
    expect((await listCommissions(valeria)).length).toBe(before);
    // Vuelve a Ultra para el resto de pruebas.
    await cancelMembership(bruno);
    await setMembership(bruno, "ultra", 30);
  });

  it("nadie responde por otro, y confirmar una cierra las demás", async () => {
    const id = DEMO_COMMISSIONS.openReferral;
    expect(await answerReferral(nico, id, true)).toEqual({ ok: false });
    expect(await answerReferral(valeria, id, true)).toEqual({ ok: false });
    // Otra Amante con match le recomienda lo mismo.
    await q(`INSERT INTO flames (member_id, pro_id, matched_at) VALUES ($1::uuid, $2::uuid, now())`, [bruno, isis]);
    const other = await createReferral(isis, "bruno.s", "macho-alfa");
    expect(other.ok).toBe(true);
    expect(await answerReferral(bruno, id, true)).toEqual({ ok: true, proId: valeria });
    expect((await listReferrals(isis)).find((r) => r.otherAlias === "bruno.s")?.status).toBe("declined");
    // Ya confirmada, no se puede responder otra vez.
    expect(await answerReferral(bruno, id, false)).toEqual({ ok: false });
  });

  it("con recomendación confirmada y paquete activado, nace la comisión comprobada", async () => {
    expect(await setMembership(bruno, "macho-alfa", 30)).toBe(true);
    const [c] = (await listCommissions(valeria)).filter((x) => x.memberAlias === "bruno.s");
    expect(c).toMatchObject({ kind: "upgrade", baseCents: 34100, rateBps: 1000, amountCents: 3410, status: "verified", intact: true });
    expect(c!.proof).toMatch(/^[0-9a-f]{64}$/);
    expect(Math.round((Date.parse(c!.payableAt) - Date.parse(c!.verifiedAt)) / 86_400_000)).toBe(HOLD_DAYS);
    // Renovar el mismo paquete no genera otra.
    await setMembership(bruno, "macho-alfa", 30);
    expect((await listCommissions(valeria)).filter((x) => x.memberAlias === "bruno.s")).toHaveLength(1);
    // Cada Amante ve solo las suyas.
    expect((await listCommissions(isis)).length).toBe(0);
  });

  it("no se paga antes de plazo, ni si el registro está manipulado, ni dos veces", async () => {
    const mine = (await listCommissions(valeria)).find((x) => x.memberAlias === "bruno.s")!;
    expect(await payCommission(mine.id, "TRANSF-1")).toEqual({ ok: false, reason: "early" });
    // La de la semilla ya pasó el plazo.
    const due = DEMO_COMMISSIONS.payable;
    expect((await listAllCommissions())[0]).toMatchObject({ id: due, status: "payable", amountCents: 14900, intact: true });
    await q(`UPDATE commissions SET amount_cents = 149000 WHERE id = $1::uuid`, [due]);
    expect(await payCommission(due, "TRANSF-2")).toEqual({ ok: false, reason: "tampered" });
    await q(`UPDATE commissions SET amount_cents = 14900 WHERE id = $1::uuid`, [due]);
    expect(await payCommission(due, "TRANSF-2")).toEqual({ ok: true, proId: valeria, amountCents: 14900 });
    expect(await payCommission(due, "TRANSF-3")).toEqual({ ok: false, reason: "missing" });
    expect((await q1<{ paid_ref: string }>(`SELECT paid_ref FROM commissions WHERE id = $1::uuid`, [due]))?.paid_ref).toBe("TRANSF-2");
  });

  it("si el paquete se cancela antes del plazo, la comisión se anula", async () => {
    expect(await cancelMembership(bruno)).toBe(true);
    const c = (await listCommissions(valeria)).find((x) => x.memberAlias === "bruno.s")!;
    expect(c.status).toBe("void");
    expect(await payCommission(c.id, "TRANSF-4")).toEqual({ ok: false, reason: "missing" });
    // La que ya estaba pagada no se toca.
    expect((await listCommissions(valeria)).find((x) => x.id === DEMO_COMMISSIONS.payable)?.status).toBe("paid");
  });

  it("si él dice que no, no se le vuelve a recomendar ese paquete en un mes", async () => {
    await setMembership(nico, "oro", 30);
    await q(`INSERT INTO flames (member_id, pro_id, matched_at) VALUES ($1::uuid, $2::uuid, now())`, [nico, valeria]);
    const r = await createReferral(valeria, "nico.v", "ultra");
    expect(r.ok).toBe(true);
    expect(await answerReferral(nico, (r as { id: string }).id, false)).toEqual({ ok: true, proId: valeria });
    expect(await createReferral(valeria, "nico.v", "ultra")).toEqual({ ok: false, reason: "recent" });
    expect(mateo).not.toBe(nico);
  });
});
