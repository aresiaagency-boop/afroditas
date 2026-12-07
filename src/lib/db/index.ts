import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { env, isSimulation } from "@/lib/env";
import { loadSnapshot, type LiteCtor } from "./snapshot";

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

async function createSimulation(): Promise<Db> {
  const { PGlite } = (await import("@electric-sql/pglite")) as unknown as { PGlite: LiteCtor };
  const migrations = await readMigrations();
  const restored = await loadSnapshot(PGlite, migrations);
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
