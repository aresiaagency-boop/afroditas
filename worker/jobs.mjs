/**
 * Trabajos del worker de AFRODITAS (EasyPanel). Funciones puras con dependencias inyectadas
 * para poder probarlas sin red (tests/worker.test.ts).
 *
 * `db` es cualquier objeto con `query(sql, params) → Promise<filas[]>`.
 */
import { createHash, createHmac } from "node:crypto";

export const N8N_EVENTS_PATH = "afroditas-events";
export const MAX_ATTEMPTS = 8;

/** Misma firma que src/lib/security/hmac.ts: `t=<unix>,v1=<hex>` sobre `<unix>.<cuerpo>`. */
export function signPayload(body, secret, timestamp = Math.floor(Date.now() / 1000)) {
  const mac = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${mac}`;
}

const b64url = (v) => Buffer.from(v).toString("base64url");

/**
 * JWT HS256 equivalente a src/lib/security/webhook-jwt.ts (sin dependencias):
 * `bsha` = SHA-256 del cuerpo, `jti` = id del evento, caduca a los 120 s.
 */
export function signWebhookJwt(body, secret, eventId, now = Math.floor(Date.now() / 1000)) {
  const head = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ bsha: createHash("sha256").update(body).digest("hex"), iss: "afroditas", jti: eventId, iat: now, exp: now + 120 }));
  const mac = createHmac("sha256", secret).update(`${head}.${claims}`).digest("base64url");
  return `${head}.${claims}.${mac}`;
}

/** Espera creciente entre intentos: 30 s, 1 min, 2 min… con tope de 1 hora. */
export function backoffSeconds(attempts) {
  return Math.min(3600, 30 * 2 ** Math.max(0, attempts - 1));
}

/**
 * Reentrega a n8n los eventos `failed` o `pending` atascados. Devuelve el recuento por resultado.
 * Un evento que agota MAX_ATTEMPTS pasa a `dead` y deja de reintentarse.
 */
export async function retryOutbox({ db, fetchImpl = fetch, n8nBaseUrl, secret, batch = 20 }) {
  const out = { delivered: 0, failed: 0, dead: 0 };
  if (!n8nBaseUrl || !secret) return out;
  const rows = await db.query(
    `SELECT id, type, version, owner_id, payload, attempts, created_at
       FROM events_outbox
      WHERE status IN ('pending','failed') AND next_attempt_at <= now()
        AND created_at < now() - interval '20 seconds'
      ORDER BY created_at
      LIMIT $1::int`,
    [batch],
  );
  for (const row of rows) {
    const envelope = {
      id: row.id,
      type: row.type,
      version: row.version,
      owner: row.owner_id,
      occurredAt: new Date(row.created_at).toISOString(),
      payload: typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload,
    };
    const body = JSON.stringify(envelope);
    let error = null;
    try {
      const res = await fetchImpl(`${n8nBaseUrl.replace(/\/$/, "")}/${N8N_EVENTS_PATH}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${signWebhookJwt(body, secret, envelope.id)}`,
          "x-afroditas-signature": signPayload(body, secret),
          "x-afroditas-event-id": envelope.id,
        },
        body,
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) error = `HTTP ${res.status}`;
    } catch (err) {
      error = err instanceof Error ? err.message.slice(0, 200) : "error de red";
    }
    const attempts = row.attempts + 1;
    if (!error) {
      await db.query(`UPDATE events_outbox SET status = 'delivered', attempts = $2::int, delivered_at = now(), last_error = NULL WHERE id = $1::uuid`, [row.id, attempts]);
      out.delivered++;
    } else if (attempts >= MAX_ATTEMPTS) {
      await db.query(`UPDATE events_outbox SET status = 'dead', attempts = $2::int, last_error = $3 WHERE id = $1::uuid`, [row.id, attempts, error]);
      out.dead++;
    } else {
      await db.query(
        `UPDATE events_outbox SET status = 'failed', attempts = $2::int, last_error = $3, next_attempt_at = now() + make_interval(secs => $4::int) WHERE id = $1::uuid`,
        [row.id, attempts, error, backoffSeconds(attempts)],
      );
      out.failed++;
    }
  }
  return out;
}

/** Estados de Higgsfield verificados en open.higgsfield.ai/quick-start (2026-12-05). */
export function mapProviderStatus(status) {
  switch (status) {
    case "completed":
      return "completed";
    case "failed":
      return "failed";
    case "nsfw":
      return "rejected";
    case "canceled":
      return "canceled";
    case "queued":
      return "queued";
    default:
      return "running";
  }
}

/**
 * Consulta en Higgsfield los trabajos en curso para que terminen aunque nadie tenga abierta
 * la pantalla del estudio. Cada consulta es corta; nada queda esperando abierto.
 */
export async function pollMediaJobs({ db, fetchImpl = fetch, apiKey, baseUrl = "https://api.higgsfield.ai", batch = 10, staleMinutes = 45 }) {
  const out = { completed: 0, rejected: 0, failed: 0, expired: 0 };

  const expired = await db.query(
    `UPDATE media_jobs SET status = 'failed', error = 'Tiempo de espera agotado', updated_at = now()
      WHERE provider = 'higgsfield' AND status IN ('queued','running') AND created_at < now() - make_interval(mins => $1::int)
      RETURNING id`,
    [staleMinutes],
  );
  out.expired = expired.length;
  if (!apiKey) return out;

  const jobs = await db.query(
    `SELECT id, owner_id, provider_request_id FROM media_jobs
      WHERE provider = 'higgsfield' AND status IN ('queued','running') AND provider_request_id IS NOT NULL
      ORDER BY updated_at LIMIT $1::int`,
    [batch],
  );
  for (const job of jobs) {
    let data;
    try {
      const res = await fetchImpl(`${baseUrl.replace(/\/$/, "")}/requests/${encodeURIComponent(job.provider_request_id)}/status`, {
        headers: { Authorization: `Key ${apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) continue; // se reintenta en la siguiente vuelta
      data = await res.json();
    } catch {
      continue;
    }
    const status = mapProviderStatus(data?.status);
    if (status === "running" || status === "queued") continue;
    const candidate = status === "completed" ? (data?.video?.url ?? data?.images?.[0]?.url ?? null) : null;
    const url = typeof candidate === "string" && candidate.startsWith("https://") ? candidate : null;
    const changed = await db.query(
      `UPDATE media_jobs SET status = $2, result_url = $3, updated_at = now() WHERE id = $1::uuid AND status IN ('queued','running') RETURNING id`,
      [job.id, status, url],
    );
    if (changed.length === 0) continue; // otra instancia o la app ya lo cerró
    if (status === "completed") {
      await db.query(`INSERT INTO events_outbox (type, version, owner_id, payload) VALUES ('MEDIA_GENERATION_COMPLETED', 1, $1::uuid, $2::jsonb)`, [
        job.owner_id,
        JSON.stringify({ jobId: job.id }),
      ]);
      out.completed++;
    } else if (status === "rejected") out.rejected++;
    else out.failed++;
  }
  return out;
}
