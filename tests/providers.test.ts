import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error -- módulo de scripts sin tipos: reglas puras de la auditoría de Vercel
import { auditEnv, namesIn, REQUIRED_PRODUCTION } from "../scripts/vercel-env-rules.mjs";

type Finding = { level: "falta" | "riesgo" | "aviso" | "bien"; text: string };
type Row = { name: string; targets: string[]; type: string };

/** Carga `env` y el adaptador de Higgsfield con las variables que se le den, como si arrancara el servidor. */
async function boot(vars: Record<string, string>) {
  vi.resetModules();
  for (const k of ["DATABASE_URL", "ALLOW_DEMO_LOGIN", "HIGGSFIELD_API_KEY", "HIGGSFIELD_IMAGE_MODEL_PATH", "HIGGSFIELD_VIDEO_MODEL_PATH", "OPENAI_API_KEY", "OPENAI_FAST_MODEL", "OPENAI_REASONING_MODEL", "AUTH_SECRET"]) vi.stubEnv(k, vars[k] ?? "");
  const env = await import("@/lib/env");
  const higgsfield = await import("@/lib/integrations/higgsfield");
  const registry = await import("@/lib/integrations/registry");
  return { env, higgsfield, registry };
}
const HF = { HIGGSFIELD_API_KEY: "clave-de-prueba", HIGGSFIELD_IMAGE_MODEL_PATH: "modelo/de/prueba" };
// La dirección no se abre: `env` solo mira si existe.
const REAL = { DATABASE_URL: "postgres://prueba@127.0.0.1:1/nada", AUTH_SECRET: "secreto-de-prueba-0123456789abcdef0123456789abcdef" };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Motores de pago: apagados mientras el acceso de demostración esté abierto", () => {
  it("en demostración, con la clave y el modelo puestos, Higgsfield sigue apagado", async () => {
    const { env, higgsfield, registry } = await boot(HF);
    expect(env.isSimulation).toBe(true);
    expect(env.demoLoginEnabled).toBe(true);
    expect(env.paidProvidersEnabled).toBe(false);
    expect(higgsfield.higgsfieldConfigured("image")).toBe(false);
    const status = registry.integrationStatuses().find((i) => i.key === "higgsfield")!;
    expect(status.state).toBe("simulación");
    expect(status.detail).toMatch(/apagado mientras el acceso de demostración esté abierto/);
  });

  it("en modo real, con el acceso de demostración cerrado, se enciende", async () => {
    const { env, higgsfield, registry } = await boot({ ...REAL, ...HF });
    expect(env.isSimulation).toBe(false);
    expect(env.paidProvidersEnabled).toBe(true);
    expect(higgsfield.higgsfieldConfigured("image")).toBe(true);
    expect(higgsfield.higgsfieldConfigured("video")).toBe(false); // sin ruta de modelo de vídeo
    expect(registry.integrationStatuses().find((i) => i.key === "higgsfield")!.state).toBe("conectada");
  });

  it("en modo real pero con las cuentas de ejemplo abiertas, vuelve a apagarse", async () => {
    const { env, higgsfield } = await boot({ ...REAL, ...HF, ALLOW_DEMO_LOGIN: "true" });
    expect(env.isSimulation).toBe(false);
    expect(env.demoLoginEnabled).toBe(true);
    expect(higgsfield.higgsfieldConfigured("image")).toBe(false);
  });

  it("sin clave no hay nada que encender, en ningún modo", async () => {
    expect((await boot(REAL)).higgsfield.higgsfieldConfigured("image")).toBe(false);
    expect((await boot({})).higgsfield.higgsfieldConfigured("image")).toBe(false);
  });

  it("los tres motores de pago preguntan lo mismo antes de llamar a nadie", () => {
    const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
    expect(read("../src/lib/integrations/higgsfield.ts")).toMatch(/if \(!paidProvidersEnabled \|\| !env\.higgsfieldApiKey\) return false/);
    expect(read("../src/lib/agents/run.ts")).toMatch(/if \(paidProvidersEnabled && env\.openaiApiKey && model\)/);
    expect(read("../src/lib/integrations/evolution.ts")).toMatch(/if \(!paidProvidersEnabled \|\|/);
    expect(read("../src/lib/env.ts")).toMatch(/export const paidProvidersEnabled = !demoLoginEnabled;/);
  });
});

describe("Auditoría de variables de Vercel (npm run vercel:env)", () => {
  const row = (name: string, targets: string[] = ["production"], type = "sensitive"): Row => ({ name, targets, type });
  const full = REQUIRED_PRODUCTION.map((n: string) => row(n));
  const find = (rows: Row[], known: string[] = []) => auditEnv(rows, [...REQUIRED_PRODUCTION, ...known]) as Finding[];
  const levels = (fs: Finding[], level: Finding["level"]) => fs.filter((f) => f.level === level).map((f) => f.text);

  it("dice qué falta para salir de la demostración", () => {
    const fs = find(full.filter((r: Row) => r.name !== "DATABASE_URL" && r.name !== "ADMIN_EMAILS"));
    expect(levels(fs, "falta")[0]).toMatch(/Faltan en producción: DATABASE_URL, ADMIN_EMAILS/);
    expect(levels(find(full), "bien")).toContain("Producción tiene todas las variables obligatorias.");
  });

  it("una variable que solo está en vistas previas no cuenta como puesta en producción", () => {
    const rows = [...full.filter((r: Row) => r.name !== "DATABASE_URL"), row("DATABASE_URL", ["preview"])];
    expect(levels(find(rows), "falta")[0]).toMatch(/DATABASE_URL/);
  });

  it("avisa de una integración a medias, y no de una que ni se ha empezado", () => {
    const fs = find([...full, row("HIGGSFIELD_API_KEY")], ["HIGGSFIELD_API_KEY"]);
    expect(levels(fs, "falta").join(" ")).toMatch(/Higgsfield.*está a medias: falta una de HIGGSFIELD_IMAGE_MODEL_PATH o HIGGSFIELD_VIDEO_MODEL_PATH/);
    expect(JSON.stringify(fs)).not.toMatch(/OpenAI|Redsys|Evolution/);
    const done = find([...full, row("HIGGSFIELD_API_KEY"), row("HIGGSFIELD_VIDEO_MODEL_PATH", ["production"], "plain")], ["HIGGSFIELD_API_KEY", "HIGGSFIELD_VIDEO_MODEL_PATH"]);
    expect(levels(done, "bien").join(" ")).toMatch(/Higgsfield.*completo/);
    const openai = find([...full, row("OPENAI_API_KEY")], ["OPENAI_API_KEY"]);
    expect(levels(openai, "falta").join(" ")).toMatch(/OpenAI.*falta OPENAI_FAST_MODEL, OPENAI_REASONING_MODEL/);
  });

  it("marca como riesgo un secreto en claro y una clave de pago fuera de producción", () => {
    const fs = find([...full.filter((r: Row) => r.name !== "AUTH_SECRET"), row("AUTH_SECRET", ["production"], "plain"), row("HIGGSFIELD_API_KEY", ["production"]), row("HIGGSFIELD_API_KEY", ["preview"]), row("HIGGSFIELD_API_KEY", ["development"])], ["HIGGSFIELD_API_KEY"]);
    const risks = levels(fs, "riesgo").join(" | ");
    expect(risks).toMatch(/AUTH_SECRET \(production\) está guardada en claro/);
    expect(risks).toMatch(/HIGGSFIELD_API_KEY también está en preview y development/);
    // Una dirección pública o un interruptor en claro no son un riesgo.
    expect(levels(find([...full.filter((r: Row) => r.name !== "APP_URL"), row("APP_URL", ["production"], "plain"), row("MIGRATE_ON_BUILD", ["production"], "plain")], ["MIGRATE_ON_BUILD"]), "riesgo")).toEqual([]);
  });

  it("avisa si producción y vistas previas comparten el secreto que firma, y de variables que nadie lee", () => {
    const fs = find([...full.filter((r: Row) => r.name !== "AUTH_SECRET"), row("AUTH_SECRET", ["production", "preview"]), row("HIGSFIELD_API_KEY"), row("VERCEL_URL"), row("BLOB_READ_WRITE_TOKEN")]);
    const warns = levels(fs, "aviso").join(" | ");
    expect(warns).toMatch(/AUTH_SECRET es la misma en producción y en vistas previas/);
    expect(warns).toMatch(/El código no lee estas variables: HIGSFIELD_API_KEY\./);
  });

  it("solo trabaja con nombres: el guion no pide valores a Vercel ni los imprime", () => {
    const script = readFileSync(new URL("../scripts/vercel-env-audit.mjs", import.meta.url), "utf8");
    expect(script).not.toMatch(/decrypt\s*[=:]/); // el comentario lo nombra para decir que no lo usa
    expect(script).not.toMatch(/\.value\b/);
    expect(script).not.toMatch(/method:\s*"(POST|PATCH|DELETE|PUT)"/);
    const rules = readFileSync(new URL("../scripts/vercel-env-rules.mjs", import.meta.url), "utf8");
    expect(rules).not.toMatch(/\.value\b/);
  });

  it("encuentra los nombres que lee el código", () => {
    expect(namesIn('const a = opt("DATABASE_URL"); const b = process.env.REDIS_URL; const c = process.env["APP_URL"]; req("AUTH_SECRET")')).toEqual(["DATABASE_URL", "REDIS_URL", "APP_URL", "AUTH_SECRET"]);
    const known = namesIn(readFileSync(new URL("../src/lib/env.ts", import.meta.url), "utf8"));
    for (const name of REQUIRED_PRODUCTION) expect(known, name).toContain(name);
  });
});
