import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";

/**
 * Copia de arranque del modo simulación. `scripts/sim-snapshot.mjs` deja en el build el directorio de datos
 * de PGlite ya inicializado y con las migraciones aplicadas; cargarlo evita repetir `initdb` en cada
 * arranque en frío, que es lo que más tarda. Los datos ficticios NO van en la copia: se siembran en cada
 * arranque porque sus fechas son relativas a «ahora».
 */
export type Lite = { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>; exec(sql: string): Promise<unknown>; waitReady: Promise<void>; close(): Promise<void> };
export type LiteCtor = new (options?: { loadDataDir?: Blob }) => Lite;
export type Migration = { name: string; sql: string };
export type SnapshotManifest = { pglite?: string; migrations?: Record<string, string> };

export const migrationHash = (sql: string) => createHash("sha256").update(sql).digest("hex");

/**
 * ¿La copia sirve para estas migraciones? Solo si lleva exactamente las mismas, con la misma huella, y no se
 * hizo con otra versión de PGlite. `installed` puede faltar (dentro de la función desplegada no siempre se
 * puede leer): entonces decide el propio motor al cargar, que rechaza un directorio incompatible.
 */
export function snapshotIsCurrent(manifest: SnapshotManifest, migrations: Migration[], installed?: string): boolean {
  const baked = manifest.migrations ?? {};
  if (Object.keys(baked).length !== migrations.length) return false;
  if (!migrations.every((m) => baked[m.name] === migrationHash(m.sql))) return false;
  return !(installed && manifest.pglite && installed !== manifest.pglite);
}

/** Devuelve PGlite arrancado desde la copia, o `null` ante cualquier duda: entonces se arranca desde cero, como siempre. */
export async function loadSnapshot(PGlite: LiteCtor, migrations: Migration[], dir = path.join(process.cwd(), "db", "simulation")): Promise<Lite | null> {
  let lite: Lite | undefined;
  try {
    const manifest = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8")) as SnapshotManifest;
    const installed = await readFile(path.join(process.cwd(), "node_modules", "@electric-sql", "pglite", "package.json"), "utf8")
      .then((raw) => (JSON.parse(raw) as { version?: string }).version)
      .catch(() => undefined);
    if (!snapshotIsCurrent(manifest, migrations, installed)) return null;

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
