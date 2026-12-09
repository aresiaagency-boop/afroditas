import "server-only";
import { q1 } from "@/lib/db";
import { demoLoginEnabled } from "@/lib/env";

/**
 * El Director General: la única persona que ve las ganancias totales del ecosistema y fija el reparto.
 * Es una cuenta de administración cuyo correo está en `DIRECTOR_EMAILS` (Vercel). Sin esa variable nadie lo es,
 * salvo en la demostración, donde la cuenta de administración de ejemplo hace de Director para poder enseñarlo.
 */
export async function isDirector(viewer: { id: string; role: string } | null | undefined): Promise<boolean> {
  if (!viewer || viewer.role !== "admin") return false;
  const allowed = (process.env.DIRECTOR_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (allowed.length === 0) return demoLoginEnabled;
  const row = await q1<{ email: string }>(`SELECT email FROM users WHERE id = $1::uuid AND status = 'active'`, [viewer.id]);
  return !!row && allowed.includes(row.email.toLowerCase());
}
