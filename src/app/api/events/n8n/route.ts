import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { q, q1 } from "@/lib/db";
import { env } from "@/lib/env";
import { verifySignature } from "@/lib/security/hmac";
import { verifyWebhookJwt } from "@/lib/security/webhook-jwt";

/**
 * Webhook ENTRANTE desde n8n (resultados de workflows).
 * Protección: JWT HS256 con huella del cuerpo (lo firma el nodo JWT de n8n) o firma
 * HMAC-SHA256 con marca de tiempo; en ambos casos ventana anti-repetición + idempotencia por id.
 */
const inbound = z.object({
  id: z.string().min(8).max(100),
  type: z.enum(["MEDIA_GENERATION_COMPLETED", "CONTENT_APPROVED", "INTEGRATION_HEALTH_CHECK"]),
  version: z.number().int().positive(),
  payload: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
});

export async function POST(req: NextRequest) {
  if (!env.webhookSigningSecret) return NextResponse.json({ error: "Webhook no configurado" }, { status: 503 });
  const raw = await req.text();
  if (raw.length > 64_000) return NextResponse.json({ error: "Cuerpo demasiado grande" }, { status: 413 });
  const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  const sig = bearer
    ? await verifyWebhookJwt(bearer, raw, env.webhookSigningSecret)
    : verifySignature(raw, req.headers.get("x-afroditas-signature"), env.webhookSigningSecret);
  if (!sig.ok) return NextResponse.json({ error: `Firma no válida (${sig.reason})` }, { status: 401 });

  let parsed;
  try {
    parsed = inbound.safeParse(JSON.parse(raw));
  } catch {
    return NextResponse.json({ error: "JSON no válido" }, { status: 400 });
  }
  if (!parsed.success) return NextResponse.json({ error: "Evento no reconocido" }, { status: 422 });
  const event = parsed.data;
  // El token solo vale para el evento que nombra.
  if (sig.ok && "jti" in sig && sig.jti !== event.id) return NextResponse.json({ error: "Firma no válida (mismatch)" }, { status: 401 });

  const fresh = await q1(`INSERT INTO webhook_receipts (event_id, source) VALUES ($1, 'n8n') ON CONFLICT DO NOTHING RETURNING event_id`, [event.id]);
  if (!fresh) return NextResponse.json({ ok: true, duplicate: true });

  if (event.type === "MEDIA_GENERATION_COMPLETED") {
    const jobId = z.uuid().safeParse(event.payload.jobId);
    const url = z.url({ protocol: /^https$/ }).safeParse(event.payload.url);
    const status = event.payload.status === "rejected" ? "rejected" : event.payload.status === "failed" ? "failed" : "completed";
    if (jobId.success) {
      await q(
        `UPDATE media_jobs SET status = $2, result_url = $3, updated_at = now() WHERE id = $1::uuid AND status IN ('queued','running')`,
        [jobId.data, status, status === "completed" && url.success ? url.data : null],
      );
    }
  }
  if (event.type === "CONTENT_APPROVED") {
    const postId = z.uuid().safeParse(event.payload.postId);
    if (postId.success) await q(`UPDATE posts SET status = 'published' WHERE id = $1::uuid AND status = 'pending_review'`, [postId.data]);
  }
  return NextResponse.json({ ok: true });
}
