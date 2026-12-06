import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { cache } from "react";
import { q1 } from "@/lib/db";
import { sessionSecret } from "@/lib/env";
import { ADULT_COOKIE, SESSION_COOKIE, SESSION_HINT_COOKIE } from "./cookies";
import type { Role } from "./rbac";

export { ADULT_COOKIE, SESSION_COOKIE };
const MAX_AGE = 60 * 60 * 24 * 7;

export type Viewer = {
  id: string;
  role: Role;
  alias: string;
  displayName: string;
  ageVerified: boolean;
  /** Falso hasta que elige ser Amante o Amado en la bienvenida. */
  onboarded: boolean;
};

export async function createSession(userId: string): Promise<void> {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(sessionSecret());
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
  // Pista sin datos para la interfaz (ver `cookies.ts`). La sesión sigue siendo la cookie httpOnly de arriba.
  jar.set(SESSION_HINT_COOKIE, "1", { httpOnly: false, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_AGE });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(SESSION_HINT_COOKIE);
}

/**
 * La cookie solo transporta el identificador. Rol y estado se leen SIEMPRE
 * de la base de datos en cada petición: un rol nunca se confía al cliente.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  let sub: string | undefined;
  try {
    const { payload } = await jwtVerify(token, sessionSecret(), { algorithms: ["HS256"] });
    sub = payload.sub;
  } catch {
    return null;
  }
  if (!sub) return null;
  const row = await q1<{ id: string; role: Role; alias: string; display_name: string; age_verified_at: Date | null; onboarded_at: Date | null }>(
    `SELECT u.id, u.role, p.alias, p.display_name, u.age_verified_at, u.onboarded_at
       FROM users u JOIN profiles p ON p.user_id = u.id
      WHERE u.id = $1 AND u.status = 'active'`,
    [sub],
  );
  if (!row) return null;
  return { id: row.id, role: row.role, alias: row.alias, displayName: row.display_name, ageVerified: !!row.age_verified_at, onboarded: !!row.onboarded_at };
});

export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect("/entrar");
  return v;
}

export async function requireRole(...roles: Role[]): Promise<Viewer> {
  const v = await requireViewer();
  if (!roles.includes(v.role)) redirect("/feed?denegado=1");
  return v;
}
