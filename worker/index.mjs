#!/usr/bin/env node
/**
 * Worker de AFRODITAS para EasyPanel (proceso largo; NO corre en Vercel).
 *
 *  1. Reentrega a n8n los eventos del outbox que fallaron.
 *  2. Cierra los trabajos audiovisuales de Higgsfield consultando su estado.
 *
 * Redis da el bloqueo de líder: con varias réplicas solo una trabaja a la vez.
 * Variables: DATABASE_URL (obligatoria), REDIS_URL, N8N_WEBHOOK_BASE_URL, WEBHOOK_SIGNING_SECRET,
 * HIGGSFIELD_API_KEY, HIGGSFIELD_API_BASE_URL, WORKER_INTERVAL_MS, PGSSL_CA, PGSSL_ALLOW_SELF_SIGNED.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { pollMediaJobs, retryOutbox } from "./jobs.mjs";

const env = (k) => (process.env[k] && process.env[k].trim() !== "" ? process.env[k].trim() : undefined);
const url = env("DATABASE_URL");
if (!url) {
  console.error("[worker] Falta DATABASE_URL.");
  process.exit(2);
}
const interval = Math.max(2000, Number(env("WORKER_INTERVAL_MS") ?? 5000));
const once = process.argv.includes("--once");

const needsTls = !/sslmode=disable/.test(url) && !/@(localhost|127\.0\.0\.1)/.test(url);
const pool = new pg.Pool({
  connectionString: url,
  max: 3,
  ssl: needsTls
    ? env("PGSSL_CA")
      ? { ca: env("PGSSL_CA"), rejectUnauthorized: true }
      : { rejectUnauthorized: env("PGSSL_ALLOW_SELF_SIGNED") !== "true" }
    : undefined,
});
const db = { query: async (sql, params = []) => (await pool.query(sql, params)).rows };

/* Bloqueo de líder en Redis: SET NX con caducidad, renovado en cada vuelta por su dueño. */
const LOCK_KEY = "afroditas:worker:leader";
const me = randomUUID();
let redis = null;
if (env("REDIS_URL")) {
  const { default: Redis } = await import("ioredis");
  redis = new Redis(env("REDIS_URL"), { maxRetriesPerRequest: 2 });
  redis.on("error", (e) => console.error(`[worker] Redis: ${e.message}`));
} else {
  console.warn("[worker] Sin REDIS_URL: sin bloqueo de líder. Ejecuta una sola réplica.");
}

async function isLeader() {
  if (!redis) return true;
  const ttl = Math.ceil((interval * 4) / 1000);
  try {
    if ((await redis.set(LOCK_KEY, me, "EX", ttl, "NX")) === "OK") return true;
    if ((await redis.get(LOCK_KEY)) === me) {
      await redis.expire(LOCK_KEY, ttl);
      return true;
    }
    return false;
  } catch {
    return false; // sin Redis no se puede saber quién manda: mejor no duplicar trabajo
  }
}

let stopping = false;
async function tick() {
  if (!(await isLeader())) return;
  const outbox = await retryOutbox({ db, n8nBaseUrl: env("N8N_WEBHOOK_BASE_URL"), secret: env("WEBHOOK_SIGNING_SECRET") });
  const media = await pollMediaJobs({ db, apiKey: env("HIGGSFIELD_API_KEY"), baseUrl: env("HIGGSFIELD_API_BASE_URL") });
  const touched = Object.values(outbox).concat(Object.values(media)).some((n) => n > 0);
  if (touched) console.log(`[worker] ${new Date().toISOString()} outbox=${JSON.stringify(outbox)} media=${JSON.stringify(media)}`);
}

async function shutdown() {
  if (stopping) return;
  stopping = true;
  try {
    if (redis && (await redis.get(LOCK_KEY)) === me) await redis.del(LOCK_KEY);
  } catch {}
  await redis?.quit().catch(() => {});
  await pool.end().catch(() => {});
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

console.log(`[worker] en marcha · intervalo ${interval} ms · n8n ${env("N8N_WEBHOOK_BASE_URL") ? "sí" : "no"} · higgsfield ${env("HIGGSFIELD_API_KEY") ? "sí" : "no"} · redis ${redis ? "sí" : "no"}`);
do {
  try {
    await tick();
  } catch (err) {
    console.error(`[worker] vuelta fallida: ${err instanceof Error ? err.message : err}`);
  }
  if (once) break;
  await new Promise((r) => setTimeout(r, interval));
} while (!stopping);
if (once) await shutdown();
