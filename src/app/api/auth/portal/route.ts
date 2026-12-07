import { NextResponse, type NextRequest } from "next/server";
import { googleConfigured } from "@/lib/auth/google";
import { issuePortalPass } from "@/lib/auth/portal-pass";
import { getViewer } from "@/lib/auth/session";
import { demoLoginEnabled } from "@/lib/env";
import { redoorAccess } from "@/lib/repos/redoor";
import { rateLimit } from "@/lib/security/ratelimit";

/**
 * La puerta de El Portal Rojo: volver a identificarse con la cuenta que tiene el paquete.
 *  - Con Google activo: otra vuelta por Google, que tiene que devolver la misma cuenta de la sesión.
 *  - En demostración: la cuenta de ejemplo no tiene contraseña, así que el pase se da a la sesión ya abierta.
 * Quien no tiene El Portal Rojo (o, si es Amante, la edad sin verificar) no recibe pase.
 */
export async function POST(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const source = req.headers.get("origin");
  if (source && source !== origin) return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
  const viewer = await getViewer();
  if (!viewer) return NextResponse.redirect(new URL("/entrar", origin), 303);
  const gate = (error?: string) => NextResponse.redirect(new URL(`/portal-rojo/entrada${error ? `?error=${encodeURIComponent(error)}` : ""}`, origin), 303);
  if (!(await rateLimit(`portal:${viewer.id}`, 12, 600)).allowed) return gate("Demasiados intentos seguidos. Espera unos minutos.");
  const access = await redoorAccess(viewer.id);
  const allowed = !!access && (access.role === "member" ? access.ultravip : access.role === "professional" ? access.ageVerified : false);
  if (!allowed) return gate();
  if (googleConfigured()) return NextResponse.redirect(new URL("/api/auth/google?puerta=portal", origin), 303);
  if (!demoLoginEnabled) return gate("El acceso con Google no está configurado.");
  await issuePortalPass(viewer.id);
  return NextResponse.redirect(new URL("/portal-rojo?llegada=1", origin), 303);
}
