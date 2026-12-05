import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isSimulation } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    await db.query("SELECT 1");
    return NextResponse.json({ status: "ok", database: db.driver, simulation: isSimulation });
  } catch {
    return NextResponse.json({ status: "error", database: "unreachable" }, { status: 503 });
  }
}
