import { NextResponse, type NextRequest } from "next/server";
import { createSession } from "@/lib/auth/session";
import { q1 } from "@/lib/db";
import { DEMO, DEMO_HOUSE, uid } from "@/lib/db/seed";
import { demoLoginEnabled } from "@/lib/env";

const TARGETS = {
  admin: { id: DEMO.admin, to: "/admin" },
  professional: { id: DEMO.pro, to: "/studio" },
  member: { id: DEMO.member, to: "/feed" },
  // Mateo, Amado con paquete Oro: para ver lo que ese paquete NO abre (la red de Templos, cerrada).
  "member-oro": { id: uid(52), to: "/feed" },
  // Iván, Amado sin paquete: el modo gratis, con la invitación de la casa y la publicidad.
  "member-free": { id: uid(58), to: "/feed" },
  // La cuenta de un club: lleva el Templo de Madrid.
  temple: { id: DEMO_HOUSE.owner, to: "/templo" },
} as const;

/** Acceso de DEMOSTRACIÓN: solo existe en simulación o con ALLOW_DEMO_LOGIN=true. */
export async function POST(req: NextRequest) {
  const origin = req.nextUrl.origin;
  if (!demoLoginEnabled) return NextResponse.json({ error: "No disponible" }, { status: 404 });
  // Formulario same-origin únicamente.
  const source = req.headers.get("origin");
  if (source && source !== origin) return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
  let role = "";
  try {
    role = String((await req.formData()).get("role") ?? "");
  } catch {
    // Petición sin formulario (un robot, una sonda): se trata como rol desconocido, no como error del servidor.
  }
  const target = TARGETS[role as keyof typeof TARGETS];
  if (!target) return NextResponse.redirect(new URL("/entrar", origin), 303);
  const exists = await q1(`SELECT 1 AS ok FROM users WHERE id = $1::uuid AND status = 'active'`, [target.id]);
  if (!exists) return NextResponse.redirect(new URL("/entrar?error=La cuenta de demostración no existe en esta base de datos.", origin), 303);
  await createSession(target.id);
  return NextResponse.redirect(new URL(target.to, origin), 303);
}
