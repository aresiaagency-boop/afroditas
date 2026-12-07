import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { sessionSecret } from "@/lib/env";
import { FINANCE_COOKIE, PORTAL_COOKIE } from "./cookies";
import { requireRole, type Viewer } from "./session";

/**
 * Pases: hay dos sitios donde la sesión normal no basta y hay que volver a identificarse en su puerta.
 *  - `portal`: el palacio de El Portal Rojo. Dura dos horas.
 *  - `finanzas`: «Tus Finanzas», el panel de dinero de la Amante. Dura media hora.
 * Cada pase solo sirve para la cuenta que lo pidió y para su puerta. Al cerrar sesión se borran los dos.
 */
export type Gate = "portal" | "finanzas";

const GATES: Record<Gate, { cookie: string; maxAge: number; door: string; home: string }> = {
  portal: { cookie: PORTAL_COOKIE, maxAge: 60 * 60 * 2, door: "/portal-rojo/entrada", home: "/portal-rojo?llegada=1" },
  finanzas: { cookie: FINANCE_COOKIE, maxAge: 60 * 30, door: "/studio/finanzas/entrada", home: "/studio/finanzas" },
};

export const isGate = (v: unknown): v is Gate => v === "portal" || v === "finanzas";
/** La puerta donde se pide el pase y la página a la que se llega con él. */
export const gateDoor = (gate: Gate) => GATES[gate].door;
export const gateHome = (gate: Gate) => GATES[gate].home;

export async function issuePass(gate: Gate, userId: string): Promise<void> {
  const g = GATES[gate];
  const token = await new SignJWT({ use: gate }).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime(`${g.maxAge}s`).sign(sessionSecret());
  (await cookies()).set(g.cookie, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: g.maxAge });
}

export async function dropPass(gate: Gate): Promise<void> {
  (await cookies()).delete(GATES[gate].cookie);
}

export async function dropAllPasses(): Promise<void> {
  const jar = await cookies();
  for (const g of Object.values(GATES)) jar.delete(g.cookie);
}

export async function hasPass(gate: Gate, userId: string): Promise<boolean> {
  const token = (await cookies()).get(GATES[gate].cookie)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, sessionSecret(), { algorithms: ["HS256"] });
    return payload.sub === userId && payload.use === gate;
  } catch {
    return false;
  }
}

export const issuePortalPass = (userId: string) => issuePass("portal", userId);
export const dropPortalPass = () => dropPass("portal");
export const hasPortalPass = (userId: string) => hasPass("portal", userId);

/** Para las páginas del palacio: Amante o Amado con pase. Sin pase, a la puerta. */
export async function requirePalace(): Promise<Viewer> {
  const viewer = await requireRole("member", "professional");
  if (!(await hasPass("portal", viewer.id))) redirect(GATES.portal.door);
  return viewer;
}

/** Para «Tus Finanzas»: solo la Amante, y con su pase. */
export async function requireFinance(): Promise<Viewer> {
  const viewer = await requireRole("professional");
  if (!(await hasPass("finanzas", viewer.id))) redirect(GATES.finanzas.door);
  return viewer;
}
