import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { SignJWT, createRemoteJWKSet, jwtVerify } from "jose";
import { q, q1 } from "@/lib/db";
import { env, isSimulation, sessionSecret } from "@/lib/env";
import { emitEvent } from "@/lib/events";
import { isGate, type Gate } from "./portal-pass";

/**
 * Google OAuth 2.0 + OpenID Connect (flujo de código con PKCE, state y nonce).
 * Endpoints del documento de descubrimiento oficial:
 * https://accounts.google.com/.well-known/openid-configuration
 */
const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

export const OAUTH_COOKIE = "afr_oauth";
const b64url = (b: Buffer) => b.toString("base64url");

/**
 * En simulación el acceso con Google queda apagado aunque existan las claves: las sesiones de la demo se firman con
 * un valor público y cualquiera entra como administración de ejemplo, así que ahí no debe entrar la identidad de nadie real.
 */
export function googleConfigured(): boolean {
  return !isSimulation && !!env.googleClientId && !!env.googleClientSecret;
}

export function redirectUri(origin: string): string {
  return `${env.appUrl ?? origin}/api/auth/google/callback`;
}

/**
 * `gate`: no es un acceso nuevo, es volver a identificarse en una puerta (El Portal Rojo o «Tus Finanzas»). Se vuelve
 * a pasar por Google con la misma cuenta; si Google pide o no la contraseña lo decide Google según su propia sesión.
 */
export async function beginGoogleLogin(origin: string, opts: { gate?: Gate } = {}): Promise<{ url: string; cookie: string }> {
  const state = b64url(randomBytes(24));
  const nonce = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const cookie = await new SignJWT({ state, nonce, verifier, gate: opts.gate ?? null })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("10m")
    .sign(sessionSecret());
  const params = new URLSearchParams({
    client_id: env.googleClientId!,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: "openid email",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return { url: `${AUTH_ENDPOINT}?${params}`, cookie };
}

export async function completeGoogleLogin(opts: { origin: string; code: string; state: string; cookie: string | undefined }): Promise<{ userId: string; gate: Gate | null } | { error: string; gate: Gate | null }> {
  if (!opts.cookie) return { error: "La sesión de acceso caducó. Inténtalo de nuevo.", gate: null };
  let saved: { state?: string; nonce?: string; verifier?: string; gate?: unknown };
  try {
    saved = (await jwtVerify(opts.cookie, sessionSecret(), { algorithms: ["HS256"] })).payload as typeof saved;
  } catch {
    return { error: "La sesión de acceso caducó. Inténtalo de nuevo.", gate: null };
  }
  const gate = isGate(saved.gate) ? saved.gate : null;
  if (!saved.state || !saved.nonce || !saved.verifier || saved.state !== opts.state) return { error: "La respuesta de Google no coincide con tu petición.", gate };

  const tokenRes = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: opts.code,
      client_id: env.googleClientId!,
      client_secret: env.googleClientSecret!,
      redirect_uri: redirectUri(opts.origin),
      grant_type: "authorization_code",
      code_verifier: saved.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!tokenRes.ok) return { error: "Google rechazó el intercambio del código.", gate };
  const tokens = (await tokenRes.json()) as { id_token?: string };
  if (!tokens.id_token) return { error: "Google no devolvió un token de identidad.", gate };

  let claims: { sub?: string; email?: string; email_verified?: boolean; nonce?: string };
  try {
    claims = (await jwtVerify(tokens.id_token, JWKS, { issuer: ISSUERS, audience: env.googleClientId! })).payload as typeof claims;
  } catch {
    return { error: "El token de identidad no es válido.", gate };
  }
  if (!claims.sub || claims.nonce !== saved.nonce) return { error: "El token de identidad no es válido.", gate };

  // `sub` es la identidad estable. El correo es dato privado y nunca aparece en el perfil público.
  const existing = await q1<{ id: string; status: string }>(`SELECT id, status FROM users WHERE google_sub = $1`, [claims.sub]);
  if (existing) {
    if (existing.status !== "active") return { error: "Esta cuenta no está activa. Escribe a soporte.", gate };
    return { userId: existing.id, gate };
  }
  // En una puerta no se crean cuentas: solo vale la que ya tiene la sesión abierta.
  if (gate) return { error: "Esa cuenta de Google no es la tuya de AFRODITAS.", gate };

  const email = claims.email_verified ? (claims.email ?? null) : null;
  const role = email && env.adminEmails.includes(email.toLowerCase()) ? "admin" : "member";
  const user = await q1<{ id: string }>(`INSERT INTO users (google_sub, email, role) VALUES ($1, $2, $3) RETURNING id`, [claims.sub, email, role]);
  const aliasBase = `afro_${b64url(randomBytes(5)).toLowerCase().replace(/[^a-z0-9]/g, "x")}`;
  await q(`INSERT INTO profiles (user_id, alias, display_name, is_private) VALUES ($1::uuid, $2, $3, true)`, [user!.id, aliasBase, "Nueva cuenta"]);
  await q(`INSERT INTO consents (user_id, kind) VALUES ($1::uuid, 'terms')`, [user!.id]);
  await emitEvent("ACCOUNT_CREATED", user!.id, { role });
  return { userId: user!.id, gate: null };
}
