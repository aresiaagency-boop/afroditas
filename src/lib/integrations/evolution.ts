import "server-only";
import { q1 } from "@/lib/db";
import { env, paidProvidersEnabled } from "@/lib/env";
import { rateLimit } from "@/lib/security/ratelimit";

/**
 * WhatsApp Center (Evolution API): SOLO avisos de soporte, seguridad y gestión de cuenta
 * a quien dio su consentimiento `whatsapp`. Nada de captación ni envíos masivos.
 *
 * Contrato usado: POST {base}/message/sendText/{instance} con cabecera `apikey`
 * (Evolution API v2). Pendiente de validar contra la instancia real del proyecto.
 */
export type WhatsAppResult = { sent: boolean; reason?: "no_consent" | "rate_limited" | "simulation" | "provider_error" };

export async function sendAccountNotice(userId: string, phoneE164: string, text: string): Promise<WhatsAppResult> {
  const consent = await q1<{ ok: boolean }>(
    `SELECT true AS ok FROM consents WHERE user_id = $1::uuid AND kind = 'whatsapp' AND revoked_at IS NULL`,
    [userId],
  );
  if (!consent) return { sent: false, reason: "no_consent" };
  const rl = await rateLimit(`wa:${userId}`, 3, 3600);
  if (!rl.allowed) return { sent: false, reason: "rate_limited" };
  if (!paidProvidersEnabled || !env.evolutionBaseUrl || !env.evolutionApiKey || !env.evolutionInstanceId) return { sent: false, reason: "simulation" };

  try {
    const res = await fetch(`${env.evolutionBaseUrl.replace(/\/$/, "")}/message/sendText/${encodeURIComponent(env.evolutionInstanceId)}`, {
      method: "POST",
      headers: { apikey: env.evolutionApiKey, "content-type": "application/json" },
      body: JSON.stringify({ number: phoneE164.replace(/[^\d]/g, ""), text }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok ? { sent: true } : { sent: false, reason: "provider_error" };
  } catch {
    return { sent: false, reason: "provider_error" };
  }
}
