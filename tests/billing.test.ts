import { beforeAll, describe, expect, it } from "vitest";
import { can } from "@/lib/auth/rbac";
import { AMANTE_PLANS, formatEuros, getPlan, MEMBER_PLANS, PLAN_IDS, PLANS, VAT_BPS, withVat } from "@/lib/billing/plans";
import { getDb, q } from "@/lib/db";
import { DEMO, uid } from "@/lib/db/seed";
import { canLightFlame, cancelMembership, flameAllowance, getMembership, listOpenRequests, requestMembership, setMembership } from "@/lib/repos/billing";
import { redoorAccess } from "@/lib/repos/redoor";

// Datos ficticios de la demostración: ver src/lib/db/seed.ts.
const adrian = DEMO.member; // El Portal Rojo
const mateo = uid(52); // Oro, con una llama encendida este mes
const santi = uid(53); // Ultra
const nico = uid(55); // sin paquete, con una solicitud de Oro abierta
const valeria = DEMO.pro;

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

describe("paquetes y precios", () => {
  it("los precios que fijó la dueña", () => {
    expect(formatEuros(PLANS.oro.monthlyCents)).toBe("99 €");
    expect(formatEuros(PLANS.ultra.monthlyCents)).toBe("249 €");
    expect(formatEuros(PLANS["macho-alfa"].monthlyCents)).toBe("590 €");
    expect(formatEuros(PLANS["portal-rojo"].monthlyCents)).toBe("1.490 €");
    expect(formatEuros(PLANS["diosa-gestion"].monthlyCents)).toBe("190 €");
    expect(formatEuros(2490)).toBe("24,90 €");
    expect(formatEuros(341005)).toBe("3.410,05 €");
  });

  it("todos los precios son más IVA: la base no cambia y el total lleva el 21 %", () => {
    expect(VAT_BPS).toBe(2100);
    expect(formatEuros(withVat(PLANS.oro.monthlyCents))).toBe("119,79 €");
    expect(formatEuros(withVat(PLANS.ultra.monthlyCents))).toBe("301,29 €");
    expect(formatEuros(withVat(PLANS["macho-alfa"].monthlyCents))).toBe("713,90 €");
    expect(formatEuros(withVat(PLANS["portal-rojo"].monthlyCents))).toBe("1.802,90 €");
    expect(formatEuros(withVat(PLANS["diosa-gestion"].monthlyCents))).toBe("229,90 €");
  });

  it("El Portal Rojo es el más caro, el de más rango y el único que abre la sección", () => {
    const top = PLANS["portal-rojo"];
    for (const id of PLAN_IDS) if (id !== "portal-rojo") expect(PLANS[id].monthlyCents, id).toBeLessThan(top.monthlyCents);
    expect(MEMBER_PLANS.map((p) => p.id)).toEqual(["oro", "ultra", "macho-alfa", "portal-rojo"]);
    expect(PLAN_IDS.filter((id) => PLANS[id].portalRojo)).toEqual(["portal-rojo"]);
    expect(AMANTE_PLANS.map((p) => p.id)).toEqual(["diosa-gestion"]);
  });

  it("cada paquete sube el cupo de llamas", () => {
    expect([PLANS.oro.flamesPerMonth, PLANS.ultra.flamesPerMonth, PLANS["macho-alfa"].flamesPerMonth, PLANS["portal-rojo"].flamesPerMonth]).toEqual([5, 15, null, null]);
  });

  it("ningún paquete vende un encuentro ni una práctica", () => {
    for (const id of PLAN_IDS) {
      const text = `${PLANS[id].tagline} ${PLANS[id].includes.join(" ")}`.toLowerCase();
      for (const banned of ["cita incluida", "encuentro incluido", "sesión incluida", "servicio sexual", "por práctica", "por encuentro"]) expect(text, id).not.toContain(banned);
    }
    expect(getPlan("no-existe")).toBeUndefined();
  });
});

describe("membresías: quien no debe, no puede", () => {
  it("los permisos por rol", () => {
    expect(can("member", "membership.request")).toBe(true);
    expect(can("professional", "membership.request")).toBe(true);
    expect(can("admin", "membership.request")).toBe(false);
    expect(can("admin", "membership.manage")).toBe(true);
    expect(can("member", "membership.manage")).toBe(false);
    expect(can("professional", "membership.manage")).toBe(false);
  });

  it("un paquete solo vale para su público", async () => {
    expect(await setMembership(valeria, "portal-rojo", 30)).toBe(false);
    expect(await setMembership(santi, "diosa-gestion", 30)).toBe(false);
    expect(await setMembership(DEMO.admin, "oro", 30)).toBe(false);
    expect(await requestMembership(valeria, "professional", "oro")).toEqual({ ok: false, reason: "audience" });
    expect((await getMembership(valeria))?.plan.id).toBe("diosa-gestion");
  });

  it("El Portal Rojo se abre con su paquete y se cierra sin él", async () => {
    expect((await redoorAccess(santi))?.ultravip).toBe(false);
    expect(await setMembership(santi, "portal-rojo", 30)).toBe(true);
    expect((await redoorAccess(santi))?.ultravip).toBe(true);
    // Bajar de paquete cierra la puerta.
    expect(await setMembership(santi, "macho-alfa", 30)).toBe(true);
    expect((await redoorAccess(santi))?.ultravip).toBe(false);
    // Y cancelar también.
    await setMembership(santi, "portal-rojo", 30);
    expect(await cancelMembership(santi)).toBe(true);
    expect((await redoorAccess(santi))?.ultravip).toBe(false);
    expect((await getMembership(santi))?.active).toBe(false);
    expect(await setMembership(santi, "ultra", 30)).toBe(true);
  });

  it("un paquete caducado no cuenta", async () => {
    await q(`UPDATE memberships SET current_period_end = now() - interval '1 day' WHERE user_id = $1::uuid`, [santi]);
    expect((await getMembership(santi))?.active).toBe(false);
    expect((await flameAllowance(santi)).limit).toBe(0);
    await setMembership(santi, "ultra", 30);
    expect((await flameAllowance(santi)).limit).toBe(15);
  });
});

describe("cupo de llamas", () => {
  it("sin paquete no se enciende ninguna", async () => {
    const a = await flameAllowance(nico);
    expect(a).toMatchObject({ plan: null, limit: 0, left: 0 });
    expect(await canLightFlame(nico, "valeria.noir")).toEqual({ ok: false, reason: "no-plan", limit: 0 });
  });

  it("Oro da cinco al mes y avisa cuando se acaban", async () => {
    const before = await flameAllowance(mateo);
    expect(before.limit).toBe(5);
    expect(before.used).toBe(1); // la que ya tenía encendida con Valeria
    expect(await canLightFlame(mateo, "isis.dorada")).toEqual({ ok: true });
    // Gasta las cuatro que le quedan.
    for (const n of [11, 12, 13, 14]) await q(`INSERT INTO flames (member_id, pro_id) VALUES ($1::uuid, $2::uuid)`, [mateo, uid(n)]);
    expect((await flameAllowance(mateo)).left).toBe(0);
    expect(await canLightFlame(mateo, "cleo.ambar")).toEqual({ ok: false, reason: "quota", limit: 5 });
    // Una que ya tiene encendida no gasta: sigue pudiendo «encenderla».
    expect(await canLightFlame(mateo, "valeria.noir")).toEqual({ ok: true });
    // Las del mes pasado no cuentan.
    await q(`UPDATE flames SET created_at = now() - interval '40 days' WHERE member_id = $1::uuid AND pro_id = $2::uuid`, [mateo, uid(14)]);
    expect((await flameAllowance(mateo)).left).toBe(1);
  });

  it("Macho Alfa y El Portal Rojo no tienen límite", async () => {
    expect((await flameAllowance(adrian)).left).toBeNull();
    expect(await canLightFlame(adrian, "valeria.noir")).toEqual({ ok: true });
  });
});

describe("solicitudes de paquete", () => {
  it("una a la vez, y la casa las ve", async () => {
    expect((await listOpenRequests()).map((r) => r.alias)).toContain("nico.v");
    expect(await requestMembership(nico, "member", "ultra")).toEqual({ ok: false, reason: "open" });
    // Activar el paquete cierra la solicitud.
    expect(await setMembership(nico, "oro", 30)).toBe(true);
    expect((await listOpenRequests()).map((r) => r.alias)).not.toContain("nico.v");
    expect(await requestMembership(nico, "member", "oro")).toEqual({ ok: false, reason: "current" });
    expect(await requestMembership(nico, "member", "portal-rojo")).toEqual({ ok: true });
  });
});
