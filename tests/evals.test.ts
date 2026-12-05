import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AGENTS, type AgentId } from "@/lib/agents/catalog";
import { simulateAgent } from "@/lib/agents/run";
import { sparksFor } from "@/lib/experiences/sparks";
import { screenText } from "@/lib/security/safety";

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
