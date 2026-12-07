import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { withVat } from "../billing/plans.ts";

/**
 * El dinero de un plan de placer.
 *
 * El Amado paga el precio que puso ella más el IVA. Del precio sin IVA, la casa se queda el 20 % y ella el 80 %.
 * El IVA no es ingreso de nadie: va aparte y no entra en el reparto. La parte de la casa se redondea hacia abajo,
 * así que el céntimo que sobra es siempre de ella. El tope del 20 % está fijado aquí y en la base de datos.
 */
export const PLATFORM_FEE_BPS = 2000; // 20 %, en puntos básicos
export const MAX_PLATFORM_FEE_BPS = 2000;
/** Días de espera entre la confirmación de un pedido y su pago a la Amante, por si hay que devolver el dinero. */
export const SETTLEMENT_HOLD_DAYS = 14;
/** Días que tiene el Amado para confirmar una entrega. Pasados, el pedido se da por recibido. */
export const AUTO_CONFIRM_DAYS = 7;
/** Sin insistir: pedidos que un Amado puede hacer en 24 horas. */
export const DAILY_ORDER_LIMIT = 5;

export type OrderStatus = "requested" | "accepted" | "declined" | "paid" | "delivered" | "confirmed" | "cancelled" | "refunded";
/** Pedidos vivos: los que aún esperan algo de alguien. Solo cabe uno por pareja y tipo de plan. */
export const OPEN_STATUSES: readonly OrderStatus[] = ["requested", "accepted", "paid", "delivered"];

export type OrderSplit = {
  /** Precio que puso ella, sin IVA. */
  baseCents: number;
  feeBps: number;
  /** Parte de la casa. */
  feeCents: number;
  /** Lo que le queda a ella. */
  netCents: number;
  /** IVA sobre el precio. Va aparte. */
  vatCents: number;
  /** Lo que paga el Amado. */
  totalCents: number;
};

/** El reparto de un pedido. `feeBps` nunca pasa del tope, se pida lo que se pida. */
export function splitOrder(baseCents: number, feeBps: number = PLATFORM_FEE_BPS): OrderSplit {
  const base = Math.max(0, Math.round(baseCents));
  const bps = Math.max(0, Math.min(MAX_PLATFORM_FEE_BPS, Math.round(feeBps)));
  const feeCents = Math.floor((base * bps) / 10000);
  const totalCents = withVat(base);
  return { baseCents: base, feeBps: bps, feeCents, netCents: base - feeCents, vatCents: totalCents - base, totalCents };
}

export type SettlementFacts = {
  orderId: string;
  proId: string;
  memberId: string;
  kind: string;
  baseCents: number;
  feeBps: number;
  feeCents: number;
  netCents: number;
  confirmedAt: string;
};

const canonical = (f: SettlementFacts) => [f.orderId, f.proId, f.memberId, f.kind, f.baseCents, f.feeBps, f.feeCents, f.netCents, f.confirmedAt].join("|");

/** Huella SHA-256 de los datos de la liquidación: si alguien cambia un importe o a quién va, deja de coincidir. */
export function settlementProof(f: SettlementFacts): string {
  return createHash("sha256").update(`plan-de-placer|${canonical(f)}`, "utf8").digest("hex");
}

/** Sello del servidor sobre esa huella. */
export function settlementSeal(secret: Uint8Array, proof: string): string {
  return createHmac("sha256", secret).update(proof).digest("hex");
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Comprobación completa: el reparto sale del precio y del porcentaje, los datos dan su huella y la huella lleva el sello. */
export function verifySettlement(f: SettlementFacts, proof: string, seal: string, secret: Uint8Array): boolean {
  return (
    f.baseCents > 0 &&
    f.feeBps >= 0 &&
    f.feeBps <= MAX_PLATFORM_FEE_BPS &&
    f.feeCents === Math.floor((f.baseCents * f.feeBps) / 10000) &&
    f.netCents === f.baseCents - f.feeCents &&
    same(settlementProof(f), proof) &&
    same(settlementSeal(secret, proof), seal)
  );
}

/** Categorías de gasto que puede apuntar la Amante. Las mismas están en la base de datos. */
export const EXPENSE_CATEGORIES = [
  ["equipo", "Equipo: cámara, luz, sonido"],
  ["vestuario", "Vestuario"],
  ["atrezo", "Atrezo y decorado"],
  ["herramientas", "Aplicaciones y herramientas"],
  ["plataforma", "Cuota de la plataforma"],
  ["gestoria", "Gestoría"],
  ["formacion", "Formación"],
  ["otros", "Otros"],
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number][0];
export const EXPENSE_CATEGORY_IDS = EXPENSE_CATEGORIES.map((c) => c[0]) as [ExpenseCategory, ...ExpenseCategory[]];
export const expenseLabel = (id: string) => EXPENSE_CATEGORIES.find((c) => c[0] === id)?.[1] ?? "Otros";

/** Inicio del mes en curso en España, como instante: «este mes» es el de aquí, no el del reloj del servidor. */
export function madridMonthStart(now: Date = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Madrid", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(now)
      .map((p) => [p.type, Number(p.value)]),
  );
  // Lo que marca el reloj de España ahora, leído como si fuera UTC: la diferencia con `now` es el desfase.
  const wall = Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!, parts.second!);
  const offset = wall - Math.floor(now.getTime() / 1000) * 1000;
  return new Date(Date.UTC(parts.year!, parts.month! - 1, 1) - offset).toISOString();
}
