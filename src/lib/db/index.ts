import "server-only";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { env, isSimulation } from "@/lib/env";

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
  readonly driver: "postgres" | "pglite-simulation";
}

type Global = typeof globalThis & { __afroditasDb?: Promise<Db> };
const g = globalThis as Global;

async function readMigrations(): Promise<Array<{ name: string; sql: string }>> {
  const dir = path.join(process.cwd(), "db", "migrations");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  return Promise.all(files.map(async (name) => ({ name, sql: await readFile(path.join(dir, name), "utf8") })));
}

async function createPostgres(): Promise<Db> {
  const { Pool } = await import("pg");
  const url = env.databaseUrl!;
  const needsTls = !/sslmode=disable/.test(url) && !/@(localhost|127\.0\.0\.1)/.test(url);
  const pool = new Pool({
    connectionString: url,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 8_000,
    // PGSSL_CA permite fijar la CA del servidor de EasyPanel; sin ella se exige TLS igualmente.
    ssl: needsTls
      ? process.env.PGSSL_CA
        ? { ca: process.env.PGSSL_CA, rejectUnauthorized: true }
        : { rejectUnauthorized: process.env.PGSSL_ALLOW_SELF_SIGNED !== "true" }
      : undefined,
  });
  return {
    driver: "postgres",
    async query<T>(sql: string, params: unknown[] = []) {
      const res = await pool.query(sql, params as unknown[]);
      return res.rows as T[];
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
  };
}

type Lite = { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>; exec(sql: string): Promise<unknown>; waitReady: Promise<void>; close(): Promise<void> };
type LiteCtor = new (options?: { loadDataDir?: Blob }) => Lite;

/**
 * Copia del directorio de datos que deja `scripts/sim-snapshot.mjs` en el build: PGlite ya inicializado
 * y con las migraciones aplicadas. Cargarla evita repetir `initdb` en cada arranque en frío.
 * Solo se usa si las migraciones que lleva son exactamente las de `db/migrations`; ante cualquier duda
 * (falta el archivo, otra versión de PGlite, error al cargar) se devuelve `null` y se arranca desde cero.
 */
async function fromSnapshot(PGlite: LiteCtor, migrations: Array<{ name: string; sql: string }>): Promise<Lite | null> {
  const dir = path.join(process.cwd(), "db", "simulation");
  let lite: Lite | undefined;
  try {
    const manifest = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8")) as { pglite?: string; migrations?: Record<string, string> };
    const baked = manifest.migrations ?? {};
    if (Object.keys(baked).length !== migrations.length) return null;
    for (const m of migrations) {
      if (baked[m.name] !== createHash("sha256").update(m.sql).digest("hex")) return null;
    }
    // La versión instalada puede no ser legible dentro de la función desplegada; si se lee y no coincide, no se usa la copia.
    const installed = await readFile(path.join(process.cwd(), "node_modules", "@electric-sql", "pglite", "package.json"), "utf8")
      .then((raw) => (JSON.parse(raw) as { version?: string }).version)
      .catch(() => undefined);
    if (installed && manifest.pglite && installed !== manifest.pglite) return null;

    const tar = gunzipSync(await readFile(path.join(dir, "pgdata.tar.gz")));
    lite = new PGlite({ loadDataDir: new Blob([tar], { type: "application/x-tar" }) });
    await lite.waitReady;
    await lite.query("SELECT 1 FROM users LIMIT 1");
    return lite;
  } catch {
    await lite?.close().catch(() => undefined);
    return null;
  }
}

async function createSimulation(): Promise<Db> {
  const { PGlite } = (await import("@electric-sql/pglite")) as unknown as { PGlite: LiteCtor };
  const migrations = await readMigrations();
  const restored = await fromSnapshot(PGlite, migrations);
  const lite = restored ?? new PGlite();
  const db: Db = {
    driver: "pglite-simulation",
    async query<T>(sql: string, params: unknown[] = []) {
      const res = await lite.query(sql, params as unknown[]);
      return res.rows as T[];
    },
    async exec(sql: string) {
      await lite.exec(sql);
    },
  };
  if (!restored) for (const m of migrations) await db.exec(m.sql);
  const { seedSimulation } = await import("./seed");
  await seedSimulation(db);
  return db;
}

/**
 * Punto único de acceso a datos.
 * - Con DATABASE_URL: PostgreSQL de EasyPanel (las migraciones se aplican con `npm run db:migrate`).
 * - Sin DATABASE_URL: PostgreSQL embebido en memoria (PGlite) con datos ficticios. Mismo SQL.
 */
export function getDb(): Promise<Db> {
  if (!g.__afroditasDb) {
    g.__afroditasDb = (isSimulation ? createSimulation() : createPostgres()).catch((err) => {
      g.__afroditasDb = undefined;
      throw err;
    });
  }
  return g.__afroditasDb;
}

export async function q<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> {
  const db = await getDb();
  return db.query<T>(sql, params);
}

export async function q1<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined> {
  const rows = await q<T>(sql, params);
  return rows[0];
}
