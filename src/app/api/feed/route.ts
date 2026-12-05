import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth/session";
import { getFeed } from "@/lib/repos/social";

export async function GET(req: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const page = await getFeed(viewer, req.nextUrl.searchParams.get("cursor"));
  return NextResponse.json(page, { headers: { "cache-control": "private, no-store" } });
}
