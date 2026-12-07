import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth/session";
import { can } from "@/lib/auth/rbac";
import { prettyIban } from "@/lib/billing/iban";
import { audit } from "@/lib/repos/admin";
import { exportMandates } from "@/lib/repos/payments";
import { rateLimit } from "@/lib/security/ratelimit";

const cell = (v: string) => `"${v.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;

/**
 * Las órdenes de domiciliación vivas con su IBAN completo, en CSV, para preparar la remesa en la banca en línea.
 * Solo dirección. Cada descarga queda apuntada en la auditoría, porque es el único sitio donde un IBAN sale entero.
 */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer || !can(viewer.role, "billing.manage")) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  if (!(await rateLimit(`mandatos:${viewer.id}`, 6, 600)).allowed) return NextResponse.json({ error: "Demasiadas descargas seguidas" }, { status: 429 });
  const rows = await exportMandates();
  await audit(viewer.id, "mandates.exported", "sepa_mandates", { count: rows.length });
  const csv = ["referencia;alias;titular;iban;firmada", ...rows.map((r) => [r.reference, r.alias, r.holder, prettyIban(r.iban), r.signedOn].map(cell).join(";"))].join("\r\n");
  return new NextResponse(`﻿${csv}\r\n`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="mandatos-sepa.csv"`, "Cache-Control": "no-store" } });
}
