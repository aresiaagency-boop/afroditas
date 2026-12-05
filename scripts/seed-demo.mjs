#!/usr/bin/env node
/**
 * Carga los datos FICTICIOS de demostración en un PostgreSQL real (staging o pruebas locales).
 * Nunca en producción: exige una confirmación explícita y una tabla `users` vacía.
 *
 *   DATABASE_URL=postgres://… SEED_DEMO=datos-ficticios npm run db:seed-demo
 *
 * Para entrar después con las cuentas de demostración hace falta ALLOW_DEMO_LOGIN=true.
 * Requiere Node >= 22.18 (importa el módulo TypeScript del seed sin compilar).
 */
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Falta DATABASE_URL.");
  process.exit(2);
}
if (process.env.SEED_DEMO !== "datos-ficticios") {
  console.error("Confirma con SEED_DEMO=datos-ficticios. Esto inserta cuentas, mensajes e importes inventados.");
  process.exit(2);
}

const needsTls = !/sslmode=disable/.test(url) && !/@(localhost|127\.0\.0\.1)/.test(url);
const client = new pg.Client({
  connectionString: url,
  ssl: needsTls ? { rejectUnauthorized: process.env.PGSSL_ALLOW_SELF_SIGNED !== "true" } : undefined,
});

try {
  await client.connect();
  const { rows } = await client.query("SELECT count(*)::int AS n FROM users");
  if (rows[0].n > 0) {
    console.error(`La tabla users ya tiene ${rows[0].n} fila(s). El seed solo se carga en una base vacía.`);
    process.exit(1);
  }
  const { seedSimulation } = await import("../src/lib/db/seed.ts");
  await client.query("BEGIN");
  await seedSimulation({
    driver: "postgres",
    query: async (sql, params = []) => (await client.query(sql, params)).rows,
    exec: async (sql) => void (await client.query(sql)),
  });
  await client.query("COMMIT");
  const after = await client.query("SELECT (SELECT count(*)::int FROM users) AS users, (SELECT count(*)::int FROM posts) AS posts");
  console.log(`Datos de demostración cargados: ${after.rows[0].users} cuentas, ${after.rows[0].posts} publicaciones.`);
} catch (err) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(`No se pudo cargar el seed: ${err instanceof Error ? err.message : err}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
