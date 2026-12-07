import "server-only";
import { can, type Permission } from "@/lib/auth/rbac";
import { getViewer, type PersonViewer } from "@/lib/auth/session";
import { rateLimit } from "@/lib/security/ratelimit";
import { SAFETY_MESSAGES, screenText } from "@/lib/security/safety";

/**
 * Sesión + permiso en servidor + límite de frecuencia. Solo para personas de la red: la cuenta de un club no tiene
 * ninguno de estos permisos y usa `guardTemple()`.
 */
export type PersonPermission = Exclude<Permission, "temple.own">;

export async function guard(permission: PersonPermission, limit = 30, windowSeconds = 60): Promise<PersonViewer | { error: string }> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Tu sesión caducó. Vuelve a entrar." };
  if (viewer.role === "temple" || !can(viewer.role, permission)) return { error: "Tu cuenta no tiene permiso para esto." };
  const rl = await rateLimit(`act:${viewer.id}:${permission}`, limit, windowSeconds);
  if (!rl.allowed) return { error: "Demasiadas acciones seguidas. Espera un momento." };
  return viewer as PersonViewer;
}

/** Lo mismo para la cuenta de un club: solo su propio panel. */
export async function guardTemple(limit = 30, windowSeconds = 60): Promise<{ id: string; alias: string; displayName: string } | { error: string }> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Tu sesión caducó. Vuelve a entrar." };
  if (!can(viewer.role, "temple.own")) return { error: "Tu cuenta no tiene permiso para esto." };
  const rl = await rateLimit(`act:${viewer.id}:temple.own`, limit, windowSeconds);
  if (!rl.allowed) return { error: "Demasiadas acciones seguidas. Espera un momento." };
  return { id: viewer.id, alias: viewer.alias, displayName: viewer.displayName };
}

export function safetyError(text: string): string | null {
  const v = screenText(text);
  return v.allowed ? null : SAFETY_MESSAGES[v.reason];
}
