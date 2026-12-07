import { createHash } from "node:crypto";
import { VAT_BPS } from "./plans.ts";

/**
 * Facturas: líneas, totales, tipo, numeración y huella encadenada.
 *
 * Qué tiene que llevar una factura lo fija el Reglamento de facturación (RD 1619/2012, arts. 6 y 7). Aquí se calcula
 * y se comprueba; el texto legal y los plazos son cosa de la gestoría.
 *
 * La huella encadenada (cada factura lleva la de la anterior de su serie) sirve para detectar que alguien toque o
 * borre un registro. NO es el formato oficial de VERI*FACTU (RD 1007/2023): este módulo prepara las facturas, no es
 * un sistema de facturación certificado.
 */
export type InvoiceLine = { concept: string; baseCents: number; vatBps: number };
export type InvoiceParty = { name: string; taxId: string; address: string; postalCode: string; city: string; country: string };
export type InvoiceKind = "completa" | "simplificada" | "rectificativa";

/** Tope de una factura simplificada, IVA incluido (art. 4.1 RD 1619/2012). */
export const SIMPLIFIED_MAX_CENTS = 40_000;
export const DEFAULT_SERIES = "A";
export const RECTIFY_SERIES = "R";

export function lineVat(line: InvoiceLine): number {
  return Math.round((line.baseCents * line.vatBps) / 10000);
}

export function invoiceTotals(lines: readonly InvoiceLine[]): { baseCents: number; vatCents: number; totalCents: number } {
  const baseCents = lines.reduce((s, l) => s + l.baseCents, 0);
  const vatCents = lines.reduce((s, l) => s + lineVat(l), 0);
  return { baseCents, vatCents, totalCents: baseCents + vatCents };
}

/** Desglose por tipo de IVA, como pide la factura. */
export function vatBreakdown(lines: readonly InvoiceLine[]): Array<{ vatBps: number; baseCents: number; vatCents: number }> {
  const by = new Map<number, { baseCents: number; vatCents: number }>();
  for (const l of lines) {
    const row = by.get(l.vatBps) ?? { baseCents: 0, vatCents: 0 };
    row.baseCents += l.baseCents;
    row.vatCents += lineVat(l);
    by.set(l.vatBps, row);
  }
  return [...by.entries()].sort((a, b) => b[0] - a[0]).map(([vatBps, v]) => ({ vatBps, ...v }));
}

/** Tiene lo mínimo de un destinatario identificado: nombre, NIF y domicilio. */
export function partyComplete(p: InvoiceParty): boolean {
  return p.name.trim().length >= 2 && p.taxId.trim().length >= 5 && p.address.trim().length >= 5;
}

/**
 * Qué tipo de factura cabe. Con el destinatario identificado, completa. Sin él, simplificada solo hasta el tope;
 * por encima no se puede emitir hasta que la persona dé sus datos fiscales.
 */
export function kindFor(customer: InvoiceParty, totalCents: number): "completa" | "simplificada" | null {
  if (partyComplete(customer)) return "completa";
  return Math.abs(totalCents) <= SIMPLIFIED_MAX_CENTS ? "simplificada" : null;
}

export function invoiceCode(series: string, year: number, number: number): string {
  return `${series}-${year}-${String(number).padStart(6, "0")}`;
}

export type InvoiceFacts = {
  code: string;
  issuedAt: string;
  issuerTaxId: string;
  customerTaxId: string;
  baseCents: number;
  vatCents: number;
  totalCents: number;
  prevHash: string | null;
};

export function invoiceHash(f: InvoiceFacts): string {
  return createHash("sha256")
    .update(["factura", f.code, f.issuedAt, f.issuerTaxId, f.customerTaxId, f.baseCents, f.vatCents, f.totalCents, f.prevHash ?? "inicio"].join("|"), "utf8")
    .digest("hex");
}

export const DEFAULT_VAT_BPS = VAT_BPS;

/** Trimestre natural de una fecha AAAA-MM-DD: «2026-T4». */
export function quarterOf(isoDate: string): string {
  const month = Number(isoDate.slice(5, 7));
  return `${isoDate.slice(0, 4)}-T${Math.floor((month - 1) / 3) + 1}`;
}
