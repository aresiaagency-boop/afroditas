/**
 * Audita las variables de entorno del proyecto en Vercel: qué falta para salir de la demostración, qué integración
 * está a medias, qué secreto está en claro o en más entornos de la cuenta. Es lo que se ve en
 * Settings → Environment Variables, comprobado contra lo que el código lee de verdad.
 *
 *   VERCEL_TOKEN=… VERCEL_PROJECT_ID=prj_… [VERCEL_TEAM_ID=team_…] npm run vercel:env
 *
 * Solo lee nombres, entornos y tipo. Nunca pide el valor de una variable (no usa `decrypt`) y no cambia nada.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { auditEnv, namesIn } from "./vercel-env-rules.mjs";

const project = process.env.VERCEL_PROJECT_ID;
if (!project) {
  console.error("Falta VERCEL_PROJECT_ID (Vercel → proyecto → Settings → General → Project ID).");
  process.exit(2);
}
const team = process.env.VERCEL_TEAM_ID ? `?teamId=${process.env.VERCEL_TEAM_ID}` : "";
// Sin VERCEL_TOKEN se confía en un proxy que ponga la credencial (así corre en la nube de desarrollo).
const headers = { authorization: `Bearer ${process.env.VERCEL_TOKEN ?? "proxy-injected"}` };

const root = new URL("..", import.meta.url).pathname;
const known = new Set();
const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(ts|tsx|mjs|js)$/.test(entry)) for (const n of namesIn(readFileSync(path, "utf8"))) known.add(n);
  }
};
for (const dir of ["src", "scripts", "worker"]) walk(join(root, dir));
for (const file of ["next.config.ts", "next.config.mjs"]) {
  try {
    for (const n of namesIn(readFileSync(join(root, file), "utf8"))) known.add(n);
  } catch {
    // ese archivo no existe en este proyecto
  }
}

const res = await fetch(`https://api.vercel.com/v9/projects/${project}/env${team}`, { headers });
if (!res.ok) {
  console.error(`Vercel respondió HTTP ${res.status}. Revisa el token, el proyecto y el equipo.`);
  process.exit(2);
}
// De cada entrada solo se guardan tres datos: cómo se llama, en qué entornos está y de qué tipo es.
const rows = ((await res.json()).envs ?? []).map((e) => ({ name: e["key"], targets: [].concat(e.target ?? []), type: e.type }));
rows.sort((a, b) => a.name.localeCompare(b.name));

console.log(`Variables en Vercel: ${rows.length} entradas, ${new Set(rows.map((r) => r.name)).size} nombres\n`);
for (const r of rows) console.log(`  ${r.name.padEnd(34)} ${r.targets.join("+").padEnd(34)} ${r.type}`);
const findings = auditEnv(rows, [...known]);
const LABEL = { falta: "FALTA ", riesgo: "RIESGO", aviso: "AVISO ", bien: "OK    " };
console.log("");
for (const level of ["falta", "riesgo", "aviso", "bien"]) for (const f of findings.filter((x) => x.level === level)) console.log(`${LABEL[level]} ${f.text}`);
const count = (l) => findings.filter((f) => f.level === l).length;
console.log(`\n${count("bien")} correctas · ${count("falta")} por completar · ${count("riesgo")} riesgos · ${count("aviso")} avisos`);
process.exit(count("riesgo") ? 1 : 0);
