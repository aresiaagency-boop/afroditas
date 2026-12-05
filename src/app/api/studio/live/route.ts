import { NextResponse } from "next/server";
import { can } from "@/lib/auth/rbac";
import { getViewer } from "@/lib/auth/session";
import { getLiveSnapshot } from "@/lib/repos/studio";

/** Instantánea del Panel de control de Diosas. El cliente la sondea cada pocos segundos. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!can(viewer.role, "studio.view")) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  return NextResponse.json(await getLiveSnapshot(viewer.id), { headers: { "cache-control": "private, no-store" } });
}
