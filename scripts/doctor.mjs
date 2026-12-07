#!/usr/bin/env node
/**
 * Diagnóstico de un entorno de AFRODITAS. Dice qué está configurado, qué responde y qué falta.
 * Nunca imprime valores de secretos: solo «presente» o «ausente».
 *
 *   npm run doctor                         comprueba las variables del entorno actual
 *   APP_URL=https://… npm run doctor       además prueba el despliegue desde fuera
 *
 * Código de salida 1 si algo configurado no funciona; lo que falta por configurar se lista como aviso.
 */
import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const env = (k) => (process.env[k] ?? "").trim();
const rows = [];
let failed = false;
const add = (state, what, detail = "") => {
  if (state === "FALLA") failed = true;
  rows.push([state, what, detail]);
};
const timeout = (ms) => AbortSignal.timeout(ms);
const msg = (e) => (e instanceof Error ? e.message : String(e)).split("\n")[0].slice(0, 160);

/* ── 1. Variables ───────────────────────────────────────────── */
const GROUPS = [
  ["Núcleo", ["APP_URL", "DATABASE_URL", "AUTH_SECRET", "TOKEN_ENCRYPTION_KEY"], true],
  ["Redis", ["REDIS_URL"], false],
  ["Google OAuth", ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"], true],
  ["n8n", ["N8N_WEBHOOK_BASE_URL", "WEBHOOK_SIGNING_SECRET"], false],
  ["OpenAI", ["OPENAI_API_KEY", "OPENAI_REASONING_MODEL", "OPENAI_FAST_MODEL"], false],
  ["Higgsfield", ["HIGGSFIELD_API_KEY"], false],
  ["Evolution API", ["EVOLUTION_API_BASE_URL", "EVOLUTION_INSTANCE_ID", "EVOLUTION_API_KEY"], false],
];
for (const [name, keys, required] of GROUPS) {
  const missing = keys.filter((k) => !env(k));
  // Estas son las variables de ESTA terminal, no las del despliegue: las de Vercel se auditan con `npm run vercel:env`.
  const where = "Variables de esta terminal";
  if (missing.length === 0) add("OK", `${where} · ${name}`, "presentes");
  else if (missing.length === keys.length && !required) add("AVISO", `${where} · ${name}`, "sin configurar: funciona en simulación o queda deshabilitado");
  else add(required ? "FALTA" : "AVISO", `${where} · ${name}`, `ausentes aquí: ${missing.join(", ")}`);
}
if (env("AUTH_SECRET") && env("AUTH_SECRET").length < 32) add("FALLA", "AUTH_SECRET", "demasiado corto: usa al menos 32 caracteres (npm run secrets)");
if (env("ALLOW_DEMO_LOGIN") === "true") add("AVISO", "ALLOW_DEMO_LOGIN", "activo: correcto en staging con datos ficticios, nunca en producción");
if (env("PGSSL_ALLOW_SELF_SIGNED") === "true") add("AVISO", "PGSSL_ALLOW_SELF_SIGNED", "activo: la conexión va cifrada pero no se comprueba el certificado; mejor fijar PGSSL_CA");
if (/sslmode=disable/.test(env("DATABASE_URL")) && !/@(localhost|127\.0\.0\.1)/.test(env("DATABASE_URL")))
  add("FALLA", "DATABASE_URL", "sslmode=disable hacia un servidor remoto: las credenciales y los datos viajarían en claro");

/* ── 2. PostgreSQL ──────────────────────────────────────────── */
if (env("DATABASE_URL")) {
  const url = env("DATABASE_URL");
  const { default: pg } = await import("pg");
  const needsTls = !/sslmode=disable/.test(url) && !/@(localhost|127\.0\.0\.1)/.test(url);
  const client = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: 8000,
    ssl: needsTls
      ? env("PGSSL_CA")
        ? { ca: env("PGSSL_CA"), rejectUnauthorized: true }
        : { rejectUnauthorized: env("PGSSL_ALLOW_SELF_SIGNED") !== "true" }
      : undefined,
  });
  try {
    await client.connect();
    const v = await client.query("SHOW server_version");
    const tls = await client.query("SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()");
    add("OK", "PostgreSQL · conexión", `versión ${v.rows[0].server_version}, TLS ${tls.rows[0]?.ssl ? "sí" : "no"}`);
    const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "db", "migrations");
    const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
    const has = await client.query("SELECT to_regclass('public.schema_migrations') AS t");
    const applied = has.rows[0].t ? (await client.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name) : [];
    const pending = files.filter((f) => !applied.includes(f));
    if (pending.length) add("FALTA", "PostgreSQL · migraciones", `pendientes: ${pending.join(", ")} → npm run db:migrate`);
    else {
      add("OK", "PostgreSQL · migraciones", `${files.length} aplicadas`);
      const n = await client.query("SELECT (SELECT count(*)::int FROM users) AS users, (SELECT count(*)::int FROM events_outbox WHERE status = 'dead') AS dead");
      add(n.rows[0].dead ? "AVISO" : "OK", "PostgreSQL · datos", `${n.rows[0].users} cuentas, ${n.rows[0].dead} eventos sin entregar (dead)`);
    }
  } catch (e) {
    add("FALLA", "PostgreSQL · conexión", msg(e));
  } finally {
    await client.end().catch(() => {});
  }
}

/* ── 3. Redis ───────────────────────────────────────────────── */
if (env("REDIS_URL")) {
  const { default: Redis } = await import("ioredis");
  const redis = new Redis(env("REDIS_URL"), { lazyConnect: true, connectTimeout: 6000, maxRetriesPerRequest: 0, retryStrategy: () => null });
  redis.on("error", () => {});
  try {
    await redis.connect();
    add((await redis.ping()) === "PONG" ? "OK" : "FALLA", "Redis · conexión", "responde");
  } catch (e) {
    add("FALLA", "Redis · conexión", msg(e));
  } finally {
    redis.disconnect();
  }
}

/* ── 4. n8n ─────────────────────────────────────────────────── */
if (env("N8N_WEBHOOK_BASE_URL")) {
  const target = `${env("N8N_WEBHOOK_BASE_URL").replace(/\/$/, "")}/afroditas-events`;
  try {
    // Sin firma a propósito: un flujo publicado debe rechazarla; un 404 significa que no está importado o publicado.
    const res = await fetch(target, { method: "POST", headers: { "content-type": "application/json" }, body: "{}", signal: timeout(10000) });
    if (res.status === 401 || res.status === 403) add("OK", "n8n · enrutador de eventos", `publicado y exige firma (HTTP ${res.status})`);
    else if (res.status === 404) add("FALTA", "n8n · enrutador de eventos", "no está importado o no está publicado (HTTP 404): ver n8n/README.md");
    else add("FALLA", "n8n · enrutador de eventos", `respondió HTTP ${res.status} a una petición sin firma; debería rechazarla`);
  } catch (e) {
    add("FALLA", "n8n · enrutador de eventos", msg(e));
  }
}

/* ── 5. Despliegue visto desde fuera ────────────────────────── */
if (env("APP_URL")) {
  const base = env("APP_URL").replace(/\/$/, "");
  add("OK", "Google · URI de redirección a registrar", `${base}/api/auth/google/callback`);
  try {
    const res = await fetch(`${base}/api/health`, { signal: timeout(15000) });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.status === "ok") add(body.simulation ? "AVISO" : "OK", "App · salud", body.simulation ? "responde, pero en SIMULACIÓN: falta DATABASE_URL en ese despliegue" : `responde con ${body.database}`);
    else add("FALLA", "App · salud", `HTTP ${res.status}`);
    const h = res.headers;
    const okHeaders = h.get("x-frame-options") === "DENY" && h.get("x-content-type-options") === "nosniff" && !!h.get("rating");
    add(okHeaders ? "OK" : "FALLA", "App · cabeceras de seguridad", okHeaders ? "presentes" : "faltan X-Frame-Options, nosniff o Rating");
    const feed = await fetch(`${base}/api/feed`, { signal: timeout(15000) });
    add(feed.status === 401 ? "OK" : "FALLA", "App · API exige sesión", `HTTP ${feed.status}`);
    const demo = await fetch(`${base}/api/auth/demo`, { method: "POST", signal: timeout(15000) });
    add(demo.status === 404 ? "OK" : "AVISO", "App · acceso de demostración", demo.status === 404 ? "apagado" : `encendido (HTTP ${demo.status}): solo válido con datos ficticios`);
    const hook = await fetch(`${base}/api/events/n8n`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}", signal: timeout(15000) });
    add([401, 503].includes(hook.status) ? "OK" : "FALLA", "App · webhook de entrada", hook.status === 503 ? "sin WEBHOOK_SIGNING_SECRET: rechaza todo" : `rechaza peticiones sin firma (HTTP ${hook.status})`);
  } catch (e) {
    add("FALLA", "App · alcance", msg(e));
  }
}

/* ── Informe ────────────────────────────────────────────────── */
const w = Math.max(...rows.map((r) => r[1].length));
for (const [state, what, detail] of rows) console.log(`${state.padEnd(6)} ${what.padEnd(w)}  ${detail}`);
const count = (s) => rows.filter((r) => r[0] === s).length;
console.log("\nLas variables de arriba son las de esta terminal. Para las del proyecto en Vercel: npm run vercel:env");
console.log(`\n${count("OK")} correctas · ${count("FALTA")} por configurar · ${count("AVISO")} avisos · ${count("FALLA")} fallos`);
process.exit(failed ? 1 : 0);
