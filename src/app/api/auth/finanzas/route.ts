import { NextResponse, type NextRequest } from "next/server";
import { googleConfigured } from "@/lib/auth/google";
import { gateDoor, gateHome, issuePass } from "@/lib/auth/portal-pass";
import { getViewer } from "@/lib/auth/session";
import { demoLoginEnabled } from "@/lib/env";
import { rateLimit } from "@/lib/security/ratelimit";

/**
 * La puerta de «Tus Finanzas»: la Amante vuelve a identificarse antes de ver su dinero.
 *  - Con Google activo: otra vuelta por Google, que tiene que devolver la misma cuenta de la sesión.
 *  - En demostración: la cuenta de ejemplo no tiene contraseña, así que el pase se da a la sesión ya abierta.
 * Solo una Amante recibe este pase.
 */
export async function POST(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const source = req.headers.get("origin");
  if (source && source !== origin) return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
  const viewer = await getViewer();
  if (!viewer) return NextResponse.redirect(new URL("/entrar", origin), 303);
  if (viewer.role !== "professional") return NextResponse.redirect(new URL("/feed?denegado=1", origin), 303);
  const door = (error: string) => NextResponse.redirect(new URL(`${gateDoor("finanzas")}?error=${encodeURIComponent(error)}`, origin), 303);
  if (!(await rateLimit(`finanzas:${viewer.id}`, 12, 600)).allowed) return door("Demasiados intentos seguidos. Espera unos minutos.");
  if (googleConfigured()) return NextResponse.redirect(new URL("/api/auth/google?puerta=finanzas", origin), 303);
  if (!demoLoginEnabled) return door("El acceso con Google no está configurado.");
  await issuePass("finanzas", viewer.id);
  return NextResponse.redirect(new URL(gateHome("finanzas"), origin), 303);
}
