import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getPerson } from "@/lib/auth/session";
import { clickAd, seesAds } from "@/lib/repos/ads";
import { rateLimit } from "@/lib/security/ratelimit";

/**
 * Alguien pulsa un anuncio. Se suma una pulsación a la campaña (nunca a la persona) y se le lleva a la web de la empresa.
 * El destino sale siempre de la base de datos: esta ruta no acepta una dirección por parámetro.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = new URL("/feed", req.nextUrl.origin);
  const viewer = await getPerson();
  if (!viewer) return NextResponse.redirect(new URL("/entrar", req.nextUrl.origin), 303);
  // Solo cuenta quien ve publicidad: una cuenta de pago, una Amante o Dirección no suman pulsaciones.
  if (!z.uuid().safeParse(id).success || !(await seesAds(viewer))) return NextResponse.redirect(back, 303);
  if (!(await rateLimit(`ads:go:${viewer.id}`, 30, 600)).allowed) return NextResponse.redirect(back, 303);
  const url = await clickAd(id);
  if (!url) return NextResponse.redirect(back, 303);
  // La empresa no recibe de qué pantalla viene la persona: el enlace de la tarjeta se abre con `noreferrer`.
  const res = NextResponse.redirect(url, 303);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
