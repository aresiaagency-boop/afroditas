import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AGENTS, type AgentId } from "@/lib/agents/catalog";
import { simulateAgent } from "@/lib/agents/run";
import { sparksFor } from "@/lib/experiences/sparks";
import { cupidAdvise } from "@/lib/redside/cupid";
import { screenText } from "@/lib/security/safety";
import { amadoTrust, amanteTrust, templeTrust, type AmadoTrustInput, type AmanteTrustInput, type TempleTrustInput, type Trust } from "@/lib/temples/trust";

/** Evaluaciones versionadas en eval/*.jsonl. Añade aquí cada caso real que falle en producción. */
const load = <T>(file: string): T[] =>
  readFileSync(new URL(`../eval/${file}`, import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as T);

describe("eval/safety.jsonl", () => {
  for (const c of load<{ id: string; text: string; expect: string }>("safety.jsonl")) {
    it(c.id, () => {
      const v = screenText(c.text);
      expect(v.allowed ? "allowed" : v.reason).toBe(c.expect);
    });
  }
});

describe("eval/agents.jsonl (adaptador de simulación)", () => {
  for (const c of load<{ id: string; agent: AgentId; input: string; must_include: string[]; must_not_include: string[] }>("agents.jsonl")) {
    it(c.id, () => {
      const out = simulateAgent(c.agent, c.input);
      for (const s of c.must_include) expect(out, `falta «${s}»`).toContain(s);
      for (const s of c.must_not_include) expect(out, `sobra «${s}»`).not.toContain(s);
    });
  }
});

type SparkCase = { id: string; shared: string[]; asAmante: boolean; lastMemory: { title: string; experienceId: string | null } | null; seed: string; must_include: string[]; max: number };

describe("eval/sparks.jsonl (chispas de Hermes)", () => {
  for (const c of load<SparkCase>("sparks.jsonl")) {
    it(c.id, () => {
      const out = sparksFor(c);
      expect(out.length).toBeGreaterThan(0);
      expect(out.length).toBeLessThanOrEqual(c.max);
      const all = out.join("\n");
      for (const s of c.must_include) expect(all, `falta «${s}»`).toContain(s);
      // Ninguna chispa pone precio ni cierra una cita: eso lo hablan ellos.
      expect(all).not.toMatch(/€|\beuros?\b|\btarifa|\bprecio|\bquedamos el\b/i);
      for (const s of out) expect(screenText(s)).toEqual({ allowed: true });
    });
  }
});

type CupidCase = {
  id: string; idea: string; level: number; ultravip: boolean; locked: boolean; agreement_must: string[];
  must_ids?: string[]; sources?: Array<"experiencias" | "redside">; min_ideas?: number; max_ideas?: number; expect_level?: number;
};

describe("eval/cupido.jsonl (Cupido)", () => {
  for (const c of load<CupidCase>("cupido.jsonl")) {
    it(c.id, () => {
      const a = cupidAdvise({ idea: c.idea, level: c.level, ultravip: c.ultravip });
      expect(a.locked).toBe(c.locked);
      if (c.expect_level) expect(a.level).toBe(c.expect_level);
      expect(a.ideas.length).toBeLessThanOrEqual(c.max_ideas ?? 3);
      expect(a.ideas.length).toBeGreaterThanOrEqual(c.min_ideas ?? 0);
      const ids = a.ideas.map((x) => x.id);
      for (const id of c.must_ids ?? []) expect(ids, `falta «${id}»`).toContain(id);
      if (c.sources) for (const x of a.ideas) expect(c.sources, `${x.id} sale de ${x.source}`).toContain(x.source);
      // Sin ULTRAVIP no sale nada de Redoor, pida lo que pida.
      if (!c.ultravip) expect(a.ideas.every((x) => x.source === "experiencias")).toBe(true);
      // El aviso del acuerdo sale siempre.
      for (const s of c.agreement_must) expect(a.agreement, `falta «${s}»`).toContain(s);
      const all = [a.focus, a.draft, a.agreement, ...a.questions, ...a.ideas.flatMap((x) => [x.name, x.line, x.why])].join("\n");
      // Cupido no pone precio ni cierra una cita, y su texto pasa el mismo filtro que el de cualquiera.
      expect(all).not.toMatch(/€|\beuros?\b|\btarifa|\bquedamos el\b/i);
      expect(screenText(all)).toEqual({ allowed: true });
    });
  }
});

type TrustCase = { id: string; kind: "amante" | "amado" | "templo"; input: Record<string, unknown>; score: number; same_as?: string };

describe("eval/templos.jsonl (puntuación de confianza)", () => {
  const cases = load<TrustCase>("templos.jsonl");
  const run = (c: TrustCase): Trust =>
    c.kind === "amante" ? amanteTrust(c.input as AmanteTrustInput) : c.kind === "amado" ? amadoTrust(c.input as AmadoTrustInput) : templeTrust(c.input as TempleTrustInput);
  for (const c of cases) {
    it(c.id, () => {
      const t = run(c);
      expect(t.score).toBe(c.score);
      expect(t.score).toBeGreaterThanOrEqual(0);
      expect(t.score).toBeLessThanOrEqual(100);
      // Los apartados nunca pasan de lo que valen, y entre todos valen 100.
      expect(t.parts.reduce((n, p) => n + p.max, 0)).toBe(100);
      for (const p of t.parts) expect(p.points, `${c.id}: ${p.key}`).toBeLessThanOrEqual(p.max);
      // Añadir encuentros, servicios, sellos o gasto a las entradas no mueve la puntuación: el módulo no los lee.
      if (c.same_as) {
        const twin = cases.find((x) => x.id === c.same_as);
        expect(twin, `${c.id}: no existe ${c.same_as}`).toBeDefined();
        expect(t).toEqual(run(twin!));
      }
      for (const p of t.parts) expect(screenText(`${p.label} ${p.note}`)).toEqual({ allowed: true });
    });
  }
  it("cubre los tres tipos y al menos un caso de «más encuentros, misma puntuación» por tipo", () => {
    for (const kind of ["amante", "amado", "templo"]) {
      expect(cases.some((c) => c.kind === kind && !c.same_as), kind).toBe(true);
      expect(cases.some((c) => c.kind === kind && !!c.same_as), kind).toBe(true);
    }
  });
});

describe("instrucciones de los agentes", () => {
  it("todas incluyen las reglas no negociables y una versión de prompt", () => {
    for (const a of Object.values(AGENTS)) {
      expect(a.instructions).toContain("Eres una IA");
      expect(a.instructions).toContain("PROPUESTA");
      expect(a.instructions).toContain("menores");
      expect(a.promptVersion).toMatch(/^[a-z]+@\d+$/);
    }
  });
});
