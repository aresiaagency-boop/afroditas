import { createHash, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

/**
 * Autenticación de webhooks con JWT (HS256), pensada para n8n:
 * su nodo Webhook valida el token con una credencial «JWT Auth» y su nodo JWT lo firma,
 * así el secreto vive en n8n Credentials y nunca en el JSON del workflow.
 *
 * El token lleva `bsha` = SHA-256 del cuerpo exacto: quien lo recibe recalcula la huella
 * y rechaza cualquier cuerpo distinto. `iat` limita la ventana de repetición y `jti`
 * es el id del evento (idempotencia).
 */
export const WEBHOOK_JWT_TTL_SECONDS = 120;
export const WEBHOOK_JWT_MAX_AGE_SECONDS = 300;

export function bodyHash(body: string): string {
  return createHash("sha256").update(body).digest("hex");
}

export async function signWebhookJwt(body: string, secret: string, eventId: string, issuer = "afroditas"): Promise<string> {
  return new SignJWT({ bsha: bodyHash(body) })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(issuer)
    .setJti(eventId)
    .setIssuedAt()
    .setExpirationTime(`${WEBHOOK_JWT_TTL_SECONDS}s`)
    .sign(new TextEncoder().encode(secret));
}

export type JwtVerifyResult = { ok: true; jti: string | null } | { ok: false; reason: "malformed" | "expired" | "mismatch" };

export async function verifyWebhookJwt(token: string | null | undefined, body: string, secret: string, now?: Date): Promise<JwtVerifyResult> {
  if (!token) return { ok: false, reason: "malformed" };
  let claims;
  try {
    const res = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ["HS256"],
      maxTokenAge: `${WEBHOOK_JWT_MAX_AGE_SECONDS}s`,
      requiredClaims: ["iat", "bsha"],
      clockTolerance: 30,
      currentDate: now,
    });
    claims = res.payload;
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "ERR_JWT_EXPIRED") return { ok: false, reason: "expired" };
    if (code === "ERR_JWS_SIGNATURE_VERIFICATION_FAILED") return { ok: false, reason: "mismatch" };
    return { ok: false, reason: "malformed" };
  }
  const given = typeof claims.bsha === "string" && /^[0-9a-f]{64}$/.test(claims.bsha) ? Buffer.from(claims.bsha, "hex") : null;
  if (!given) return { ok: false, reason: "malformed" };
  if (!timingSafeEqual(given, Buffer.from(bodyHash(body), "hex"))) return { ok: false, reason: "mismatch" };
  return { ok: true, jti: typeof claims.jti === "string" ? claims.jti : null };
}
