import "server-only";
import { can, type Permission } from "@/lib/auth/rbac";
import { getViewer, type Viewer } from "@/lib/auth/session";
import { rateLimit } from "@/lib/security/ratelimit";
import { SAFETY_MESSAGES, screenText } from "@/lib/security/safety";

/** Sesión + permiso + límite de frecuencia. Toda acción de servidor empieza aquí. */
export async function guard(permission: Permission, limit = 30, windowSeconds = 60): Promise<Viewer | { error: string }> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Tu sesión caducó. Vuelve a entrar." };
  if (!can(viewer.role, permission)) return { error: "Tu cuenta no tiene permiso para esto." };
  const rl = await rateLimit(`act:${viewer.id}:${permission}`, limit, windowSeconds);
  if (!rl.allowed) return { error: "Demasiadas acciones seguidas. Espera un momento." };
  return viewer;
}

export function safetyError(text: string): string | null {
  const v = screenText(text);
  return v.allowed ? null : SAFETY_MESSAGES[v.reason];
}
