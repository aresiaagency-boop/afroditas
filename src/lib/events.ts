import "server-only";
import { q, q1 } from "@/lib/db";
import { env } from "@/lib/env";
import { signPayload } from "@/lib/security/hmac";
import { signWebhookJwt } from "@/lib/security/webhook-jwt";

/** Catálogo versionado de eventos que orquesta n8n (ver n8n/README.md). */
export const EVENT_TYPES = [
  "ACCOUNT_CREATED",
  "ACCOUNT_VERIFIED",
  "SECURITY_ALERT",
  "MEDIA_GENERATION_REQUESTED",
  "MEDIA_GENERATION_COMPLETED",
  "CONTENT_REVIEW_REQUIRED",
  "CONTENT_APPROVED",
  "AUTHORIZED_SOCIAL_PUBLICATION",
  "SUBSCRIPTION_CHANGED",
  "MODERATION_CASE_CREATED",
  "DATA_EXPORT_REQUESTED",
  "DATA_DELETION_REQUESTED",
  "INTEGRATION_HEALTH_CHECK",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export type EventEnvelope = {
  id: string;
  type: EventType;
  version: number;
  owner: string | null;
  occurredAt: string;
  /** Payload mínimo: identificadores, nunca datos personales ni contenido. */
  payload: Record<string, string | number | boolean | null>;
};

export const N8N_EVENTS_PATH = "afroditas-events";

/**
 * Registra el evento en el outbox (PostgreSQL) y lo entrega firmado a n8n.
 * Sin N8N_WEBHOOK_BASE_URL o sin WEBHOOK_SIGNING_SECRET queda como `simulated`.
 * Una entrega fallida queda `failed` para que el worker de EasyPanel reintente.
 */
export async function emitEvent(type: EventType, owner: string | null, payload: EventEnvelope["payload"] = {}): Promise<EventEnvelope> {
  const row = await q1<{ id: string; created_at: Date }>(
    `INSERT INTO events_outbox (type, version, owner_id, payload) VALUES ($1, 1, $2::uuid, $3::jsonb) RETURNING id, created_at`,
    [type, owner, JSON.stringify(payload)],
  );
  const envelope: EventEnvelope = {
    id: row!.id,
    type,
    version: 1,
    owner,
    occurredAt: new Date(row!.created_at).toISOString(),
    payload,
  };

  if (!env.n8nWebhookBaseUrl || !env.webhookSigningSecret) {
    await q(`UPDATE events_outbox SET status = 'simulated' WHERE id = $1::uuid`, [envelope.id]);
    return envelope;
  }

  const body = JSON.stringify(envelope);
  try {
    const res = await fetch(`${env.n8nWebhookBaseUrl.replace(/\/$/, "")}/${N8N_EVENTS_PATH}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        // Dos pruebas del mismo secreto: JWT (lo valida el nodo Webhook de n8n con su credencial)
        // y firma HMAC con marca de tiempo (para cualquier otro receptor).
        authorization: `Bearer ${await signWebhookJwt(body, env.webhookSigningSecret, envelope.id)}`,
        "x-afroditas-signature": signPayload(body, env.webhookSigningSecret),
        "x-afroditas-event-id": envelope.id,
      },
      body,
      signal: AbortSignal.timeout(4000),
    });
    await q(`UPDATE events_outbox SET status = $2, attempts = attempts + 1 WHERE id = $1::uuid`, [envelope.id, res.ok ? "delivered" : "failed"]);
  } catch {
    await q(`UPDATE events_outbox SET status = 'failed', attempts = attempts + 1 WHERE id = $1::uuid`, [envelope.id]);
  }
  return envelope;
}
