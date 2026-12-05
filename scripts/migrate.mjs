#!/usr/bin/env node
/**
 * Aplica db/migrations/*.sql a PostgreSQL (EasyPanel) en orden, una sola vez cada una.
 *
 *   DATABASE_URL=postgres://… npm run db:migrate            aplica las pendientes
 *   DATABASE_URL=postgres://… npm run db:migrate -- --status solo lista el estado
 *   node scripts/migrate.mjs --if-enabled                    en el build: solo con MIGRATE_ON_BUILD=true
 *
 * Cada migración corre en su propia transacción y queda registrada en `schema_migrations`
 * con su huella SHA-256. Si un archivo ya aplicado cambia, el script se detiene:
 * las migraciones aplicadas no se editan, se añade una nueva.
 * Un bloqueo consultivo evita que dos despliegues migren a la vez.
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

// En el build de Vercel: `--if-enabled` solo migra si MIGRATE_ON_BUILD=true y hay DATABASE_URL.
// Así una vista previa sin base de datos (simulación) compila sin tocar nada.
if (process.argv.includes("--if-enabled") && (process.env.MIGRATE_ON_BUILD !== "true" || !process.env.DATABASE_URL)) {
  console.log("Migraciones en el build: desactivadas (MIGRATE_ON_BUILD distinto de true o sin DATABASE_URL).");
  process.exit(0);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Falta DATABASE_URL. En simulación (PGlite) no hay nada que migrar.");
  process.exit(2);
}
const statusOnly = process.argv.includes("--status");
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "db", "migrations");

const needsTls = !/sslmode=disable/.test(url) && !/@(localhost|127\.0\.0\.1)/.test(url);
const client = new pg.Client({
  connectionString: url,
  ssl: needsTls
    ? process.env.PGSSL_CA
      ? { ca: process.env.PGSSL_CA, rejectUnauthorized: true }
      : { rejectUnauthorized: process.env.PGSSL_ALLOW_SELF_SIGNED !== "true" }
    : undefined,
});

const LOCK_KEY = 4_020_251_205; // identificador fijo del bloqueo consultivo de AFRODITAS

try {
  await client.connect();
  await client.query("SELECT pg_advisory_lock($1)", [LOCK_KEY]);
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    checksum text NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const applied = new Map((await client.query("SELECT name, checksum FROM schema_migrations")).rows.map((r) => [r.name, r.checksum]));
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();

  let pending = 0;
  for (const name of files) {
    const sql = await readFile(path.join(dir, name), "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    const known = applied.get(name);
    if (known) {
      if (known !== checksum) {
        console.error(`✗ ${name} cambió después de aplicarse. No edites migraciones aplicadas: crea una nueva.`);
        process.exitCode = 1;
        break;
      }
      console.log(`· ${name} ya aplicada`);
      continue;
    }
    pending++;
    if (statusOnly) {
      console.log(`○ ${name} pendiente`);
      continue;
    }
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)", [name, checksum]);
      await client.query("COMMIT");
      console.log(`✓ ${name} aplicada`);
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(`✗ ${name} falló y se revirtió: ${err instanceof Error ? err.message : err}`);
      process.exitCode = 1;
      break;
    }
  }
  if (!process.exitCode) console.log(statusOnly ? `${pending} pendiente(s)` : pending ? "Migraciones al día." : "Nada que aplicar.");
} catch (err) {
  console.error(`No se pudo migrar: ${err instanceof Error ? err.message : err}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
