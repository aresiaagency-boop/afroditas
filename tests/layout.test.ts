import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILT_IN_EXCEPTIONS, EXTRA_AUDIT_ROUTES, INTENTIONAL, MODALS, ROLES, RULES, VIEWPORTS, screenshotRoutes, type LayoutRole } from "../scripts/layout-rules.mjs";

/**
 * La auditoría de maquetación (`npm run audit:layout`) necesita navegador y servidor: no corre aquí.
 * Este test vigila lo que sí se puede comprobar sin ellos: que los casos de `eval/layout.jsonl` estén bien
 * formados y apunten a pantallas, tamaños y reglas que existen, y que la lista de excepciones siga corta y explicada.
 */
type Case = { id: string; role: LayoutRole; route: string; viewport: string; rule: string; sub?: string; expected: string; expect: { findings: number } };

const cases: Case[] = readFileSync(new URL("../eval/layout.jsonl", import.meta.url), "utf8")
  .split("\n")
  .filter((l) => l.trim())
  .map((l) => JSON.parse(l) as Case);

describe("eval/layout.jsonl", () => {
  it("tiene entre 6 y 16 casos con identificador único", () => {
    expect(cases.length).toBeGreaterThanOrEqual(6);
    expect(cases.length).toBeLessThanOrEqual(16);
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
  });

  it("cada caso apunta a un rol, una ruta, un tamaño y una regla que la auditoría recorre", async () => {
    const routes = await screenshotRoutes();
    for (const c of cases) {
      expect(ROLES, c.id).toContain(c.role);
      expect([...routes[c.role], ...(EXTRA_AUDIT_ROUTES[c.role] ?? [])], `${c.id}: ruta ${c.route}`).toContain(c.route);
      const vp = VIEWPORTS[c.viewport];
      expect(vp, `${c.id}: tamaño ${c.viewport}`).toBeDefined();
      if (vp?.only) expect(vp.only, `${c.id}: ${c.viewport} solo se mide en ciertas rutas`).toContain(c.route);
      expect(Object.keys(RULES), c.id).toContain(c.rule);
      expect(c.id).toMatch(/^[a-z0-9-]+$/);
      expect(c.expected.length, `${c.id}: falta decir qué se espera`).toBeGreaterThan(20);
      expect(Number.isInteger(c.expect.findings) && c.expect.findings >= 0, c.id).toBe(true);
    }
  });

  it("cubre todas las reglas", () => {
    expect(new Set(cases.map((c) => c.rule))).toEqual(new Set(Object.keys(RULES)));
  });
});

describe("reglas de la auditoría de maquetación", () => {
  it("mide los cinco tamaños de móvil y tableta, el horizontal, el teclado abierto y tres de escritorio", () => {
    for (const vp of ["320x640", "360x740", "390x844", "414x896", "768x1024", "844x390", "390x480", "1280x800", "1440x900", "1920x1080"]) expect(VIEWPORTS[vp], vp).toBeDefined();
  });

  it("las pantallas salen de scripts/screenshots.mjs: todos los roles tienen rutas y ninguna se repite", async () => {
    const routes = await screenshotRoutes();
    for (const role of ROLES) {
      expect(routes[role].length, role).toBeGreaterThan(0);
      expect(new Set(routes[role]).size, role).toBe(routes[role].length);
      for (const extra of EXTRA_AUDIT_ROUTES[role] ?? []) expect(routes[role], `${role}: ${extra} ya está en las capturas`).not.toContain(extra);
    }
  });

  it("los diálogos que se abren pertenecen a pantallas que se recorren", async () => {
    const routes = await screenshotRoutes();
    for (const m of MODALS) expect([...routes[m.role], ...(EXTRA_AUDIT_ROUTES[m.role] ?? [])], m.open).toContain(m.route);
  });

  it("la lista de excepciones es corta y cada una dice por qué", () => {
    expect(INTENTIONAL.length + BUILT_IN_EXCEPTIONS.length).toBeLessThanOrEqual(12);
    for (const x of [...INTENTIONAL, ...BUILT_IN_EXCEPTIONS]) {
      expect(Object.keys(RULES), x.why).toContain(x.rule);
      expect(x.why.length, `excepción de ${x.rule} sin explicar`).toBeGreaterThan(40);
    }
  });
});
