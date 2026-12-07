#!/usr/bin/env node
/**
 * Prepara en el build el arranque del modo simulación (PGlite).
 *
 * Arrancar PGlite desde cero ejecuta `initdb` dentro de WebAssembly: es lo que más tarda de un
 * arranque en frío. Este script lo hace UNA vez, aplica las migraciones y guarda el directorio de
 * datos resultante en `db/simulation/`. En ejecución, `src/lib/db/index.ts` lo carga en vez de
 * repetir `initdb` y las migraciones; los datos ficticios se siguen sembrando en cada arranque,
 * porque sus fechas son relativas a «ahora».
 *
 * La copia lleva la huella de cada migración: si en ejecución no coinciden (o falta el archivo),
 * la app arranca como siempre, desde cero. No se versiona: se genera en `npm run build`.
 *
 *   node scripts/sim-snapshot.mjs          genera db/simulation/ (no hace nada con DATABASE_URL)
 *   node scripts/sim-snapshot.mjs <dir>    la deja en otra carpeta (lo usan los tests)
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, "db", "simulation");

// Con base de datos real no hay simulación que preparar: tampoco se sube peso de más a la función.
if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim() !== "") {
  await rm(out, { recursive: true, force: true });
  console.log("Copia de simulación: no se genera (hay DATABASE_URL).");
  process.exit(0);
}

try {
  const t0 = performance.now();
  const require = createRequire(import.meta.url);
  const { PGlite } = await import("@electric-sql/pglite");
  const version = JSON.parse(await readFile(path.join(path.dirname(require.resolve("@electric-sql/pglite")), "..", "package.json"), "utf8")).version;

  const dir = path.join(root, "db", "migrations");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const lite = new PGlite();
  const migrations = {};
  for (const name of files) {
    const sql = await readFile(path.join(dir, name), "utf8");
    await lite.exec(sql);
    migrations[name] = createHash("sha256").update(sql).digest("hex");
  }
  const dump = Buffer.from(await (await lite.dumpDataDir("gzip")).arrayBuffer());
  await lite.close();

  await mkdir(out, { recursive: true });
  await writeFile(path.join(out, "pgdata.tar.gz"), dump);
  await writeFile(path.join(out, "manifest.json"), JSON.stringify({ pglite: version, migrations }, null, 2) + "\n");
  console.log(`Copia de simulación: ${files.length} migraciones, ${(dump.length / 1024 / 1024).toFixed(1)} MB, ${Math.round(performance.now() - t0)} ms.`);
} catch (err) {
  // Sin copia la app arranca igual, solo más despacio: el build no se detiene por esto.
  await rm(out, { recursive: true, force: true });
  console.warn(`Copia de simulación: no se pudo generar (${err instanceof Error ? err.message : err}). La app arrancará desde cero.`);
}
