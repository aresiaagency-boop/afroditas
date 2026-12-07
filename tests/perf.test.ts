import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import nextConfig from "../next.config";
import { BUDGET_KEYS, HTTP_ONLY, ROUTES } from "../scripts/perf-routes.mjs";
import { ADULT_COOKIE, SESSION_COOKIE, VISITOR_STATE_SCRIPT } from "@/lib/auth/cookies";
import { q } from "@/lib/db";
import { DEMO, uid } from "@/lib/db/seed";
import { loadSnapshot, migrationHash, snapshotIsCurrent, type Lite, type LiteCtor } from "@/lib/db/snapshot";
import { listEncounters, sharedInConversation } from "@/lib/repos/experiences";
import { getConversation } from "@/lib/repos/messaging";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("portada estática", () => {
  it("la página de la portada no lee cookies ni sesión: se puede servir sin arrancar ninguna función", () => {
    const page = read("src/app/page.tsx");
    expect(page).not.toMatch(/next\/headers|cookies\(|getViewer|auth\/session/);
    // El componente compartido tampoco: quien decide es la ruta que lo usa.
    expect(read("src/components/shell/landing.tsx")).not.toMatch(/next\/headers|cookies\(|getViewer|auth\/session/);
  });

  it("solo quien trae cookie de sesión va a la variante dinámica, y esa sí comprueba la sesión en servidor", async () => {
    const rewrites = await nextConfig.rewrites!();
    const before = Array.isArray(rewrites) ? [] : (rewrites.beforeFiles ?? []);
    expect(before).toEqual([{ source: "/", has: [{ type: "cookie", key: SESSION_COOKIE }], destination: "/portada" }]);
    expect(read("src/app/portada/page.tsx")).toMatch(/await getViewer\(\)/);
  });

  it("los medios de la portada se guardan un día en el navegador y las cabeceras de seguridad siguen en todo", async () => {
    const headers = await nextConfig.headers!();
    const hero = headers.find((h) => h.source === "/hero/:path*");
    expect(hero?.headers).toEqual([{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }]);
    const all = headers.find((h) => h.source === "/:path*");
    expect(all?.headers.map((h) => h.key)).toEqual(expect.arrayContaining(["X-Frame-Options", "X-Content-Type-Options", "Strict-Transport-Security", "Rating"]));
  });
});

describe("puerta de edad sin servidor", () => {
  /** Ejecuta el guion del <head> con unas cookies dadas y devuelve lo que deja en <html>. */
  const run = (cookie: string) => {
    const document = { cookie, documentElement: { dataset: {} as Record<string, string> } };
    new Function("document", VISITOR_STATE_SCRIPT)(document);
    return document.documentElement.dataset;
  };

  it("solo retira la puerta a quien trae la cookie de mayoría de edad con valor 1", () => {
    expect(run(`${ADULT_COOKIE}=1`)).toEqual({ adult: "1" });
    expect(run(`otra=x; ${ADULT_COOKIE}=1; mas=y`)).toEqual({ adult: "1" });
  });

  it("quien no la ha aceptado sigue viendo la puerta: sin cookie, con otro valor o con un nombre parecido", () => {
    for (const cookie of ["", "otra=1", `${ADULT_COOKIE}=0`, `${ADULT_COOKIE}=10`, `x${ADULT_COOKIE}=1`, `${ADULT_COOKIE}x=1`, `${SESSION_COOKIE}=1`]) {
      expect(run(cookie), cookie).toEqual({});
    }
  });

  it("la puerta está visible por defecto y solo se oculta con html[data-adult=\"1\"]", () => {
    const css = read("src/components/shell/visitor.module.css");
    expect(css).toMatch(/:global\(html\[data-adult="1"\]\) \.gate \{\s*display: none;/);
    expect(css.match(/display: none/g)).toHaveLength(1);
    // Sin JavaScript el guion no corre y la puerta se queda: el componente no depende de un efecto para mostrarse.
    const gate = read("src/components/shell/age-gate.tsx");
    expect(gate).toMatch(/useSyncExternalStore\(never, alreadyAdult, \(\) => false\)/);
    expect(gate).toMatch(/<dialog open=\{!closed\} /);
  });

  it("las páginas con sesión siguen exigiendo la cookie en servidor", () => {
    expect(read("src/app/(app)/layout.tsx")).toMatch(/get\(ADULT_COOKIE\)\?\.value !== "1"\) redirect\("\/"\)/);
  });
});

describe("copia de arranque del modo simulación", () => {
  const migrations = [
    { name: "0001_a.sql", sql: "CREATE TABLE a (id int);" },
    { name: "0002_b.sql", sql: "CREATE TABLE b (id int);" },
  ];
  const manifest = { pglite: "1.0.0", migrations: Object.fromEntries(migrations.map((m) => [m.name, migrationHash(m.sql)])) };

  it("vale si lleva exactamente las migraciones del repositorio", () => {
    expect(snapshotIsCurrent(manifest, migrations, "1.0.0")).toBe(true);
    expect(snapshotIsCurrent(manifest, migrations)).toBe(true);
  });

  it("no vale si una migración cambió, falta, sobra o es otra versión de PGlite", () => {
    expect(snapshotIsCurrent(manifest, [migrations[0]!, { name: "0002_b.sql", sql: "CREATE TABLE b (id bigint);" }], "1.0.0")).toBe(false);
    expect(snapshotIsCurrent(manifest, [...migrations, { name: "0003_c.sql", sql: "SELECT 1;" }], "1.0.0")).toBe(false);
    expect(snapshotIsCurrent(manifest, [migrations[0]!], "1.0.0")).toBe(false);
    expect(snapshotIsCurrent(manifest, [migrations[0]!, { name: "0002_otro.sql", sql: migrations[1]!.sql }], "1.0.0")).toBe(false);
    expect(snapshotIsCurrent(manifest, migrations, "2.0.0")).toBe(false);
    expect(snapshotIsCurrent({}, migrations)).toBe(false);
  });

  describe("generada por scripts/sim-snapshot.mjs", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "afroditas-sim-"));
    const real = () =>
      execFileSync("ls", [path.join(root, "db", "migrations")], { encoding: "utf8" })
        .split("\n")
        .filter((f) => f.endsWith(".sql"))
        .sort()
        .map((name) => ({ name, sql: read(`db/migrations/${name}`) }));
    let PGlite: LiteCtor;
    const opened: Lite[] = [];
    const schema = async (lite: Lite) =>
      (await lite.query(`SELECT tablename AS n FROM pg_tables WHERE schemaname = 'public' UNION ALL SELECT indexname FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1`)).rows.map((r) => (r as { n: string }).n);

    beforeAll(async () => {
      execFileSync(process.execPath, [path.join(root, "scripts", "sim-snapshot.mjs"), dir], { env: { ...process.env, DATABASE_URL: "" } });
      PGlite = ((await import("@electric-sql/pglite")) as unknown as { PGlite: LiteCtor }).PGlite;
    });
    afterAll(async () => {
      await Promise.all(opened.map((l) => l.close().catch(() => undefined)));
      rmSync(dir, { recursive: true, force: true });
    });

    it("arranca con el mismo esquema que aplicar las migraciones desde cero, y sin datos", async () => {
      const restored = await loadSnapshot(PGlite, real(), dir);
      expect(restored).not.toBeNull();
      opened.push(restored!);
      const fresh = new PGlite();
      opened.push(fresh);
      for (const m of real()) await fresh.exec(m.sql);
      expect(await schema(restored!)).toEqual(await schema(fresh));
      expect((await restored!.query(`SELECT count(*)::int AS n FROM users`)).rows).toEqual([{ n: 0 }]);
    });

    it("se descarta si la copia no corresponde a las migraciones: se arranca desde cero", async () => {
      const changed = real().map((m, i) => (i === 0 ? { ...m, sql: `${m.sql}\n-- cambio` } : m));
      expect(await loadSnapshot(PGlite, changed, dir)).toBeNull();
      expect(await loadSnapshot(PGlite, real(), path.join(dir, "no-existe"))).toBeNull();
    });

    it("se descarta, sin romper el arranque, si el archivo está dañado", async () => {
      writeFileSync(path.join(dir, "pgdata.tar.gz"), "esto no es un tar");
      expect(await loadSnapshot(PGlite, real(), dir)).toBeNull();
    });
  });
});

describe("migración 0008: índices", () => {
  it("existen en la base de simulación", async () => {
    const rows = await q<{ indexname: string }>(`SELECT indexname FROM pg_indexes WHERE schemaname = 'public'`);
    expect(rows.map((r) => r.indexname)).toEqual(
      expect.arrayContaining(["notifications_unread_idx", "messages_unread_idx", "conversations_member_idx", "posts_story_live_idx", "subscriptions_pro_idx"]),
    );
  });
});

describe("conversación: las lecturas en paralelo no abren nada a quien no participa", () => {
  it("un tercero no recibe la conversación, ni lo compartido, ni los recuerdos, ni marca nada como leído", async () => {
    const conv = (await q<{ id: string; pro_id: string; member_id: string }>(`SELECT id, pro_id, member_id FROM conversations WHERE member_id = $1::uuid LIMIT 1`, [DEMO.member]))[0]!;
    const outsider = (await q<{ id: string }>(`SELECT id FROM users WHERE role = 'member' AND id <> $1::uuid LIMIT 1`, [DEMO.member]))[0]!.id;
    await q(`INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1::uuid, $2::uuid, 'sin leer, para el test de velocidad')`, [conv.id, conv.pro_id]);
    const unread = async () => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM messages WHERE conversation_id = $1::uuid AND read_at IS NULL`, [conv.id]))[0]!.n;
    const before = await unread();
    expect(before).toBeGreaterThan(0);

    const [c, shared, encounters] = await Promise.all([getConversation(conv.id, outsider), sharedInConversation(conv.id, outsider), listEncounters(conv.id, outsider)]);
    expect(c).toBeNull();
    expect(shared).toBeNull();
    expect(encounters).toEqual([]);
    expect(await unread()).toBe(before);

    // Quien sí participa la recibe entera y sus mensajes pendientes quedan leídos.
    const mine = await getConversation(conv.id, DEMO.member);
    expect(mine?.messages.at(-1)?.body).toBe("sin leer, para el test de velocidad");
    expect((await q<{ n: number }>(`SELECT count(*)::int AS n FROM messages WHERE conversation_id = $1::uuid AND sender_id <> $2::uuid AND read_at IS NULL`, [conv.id, DEMO.member]))[0]!.n).toBe(0);
    expect(uid(1)).toBe(DEMO.admin);
  });
});

describe("eval/perf.jsonl", () => {
  type Budget = { id: string; profile?: string } & Record<string, unknown>;
  const budgets: Budget[] = read("eval/perf.jsonl").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Budget);
  const ids = [...HTTP_ONLY, ...ROUTES].map((r) => r.id);

  it("cada presupuesto apunta a una ruta que la medición recorre y solo usa métricas conocidas", () => {
    expect(budgets.length).toBeGreaterThanOrEqual(ROUTES.length);
    for (const b of budgets) {
      expect(ids, b.id).toContain(b.id);
      const keys = Object.keys(b).filter((k) => !["id", "profile", "nota"].includes(k));
      expect(keys.length, b.id).toBeGreaterThan(0);
      for (const k of keys) {
        expect(BUDGET_KEYS, `${b.id}.${k}`).toContain(k);
        expect(typeof b[k], `${b.id}.${k}`).toBe("number");
        expect(b[k] as number, `${b.id}.${k}`).toBeGreaterThan(0);
      }
      if (b.profile) expect(["mobile", "desktop"]).toContain(b.profile);
    }
  });

  it("todas las rutas medidas tienen tope de TTFB, LCP, CLS y JavaScript en móvil", () => {
    for (const r of ROUTES) {
      const b = budgets.find((x) => x.id === r.id && (x.profile ?? "mobile") === "mobile");
      expect(b, r.id).toBeDefined();
      for (const k of ["ttfb_warm_ms", "lcp_ms", "cls", "js_kb"]) expect(b![k], `${r.id}.${k}`).toBeTypeOf("number");
    }
  });
});
