import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { PLANS, type PlanId } from "./plans.ts";

/**
 * Comisiones de las Amantes sobre los productos de la plataforma.
 *
 * Se paga por un producto de AFRODITAS que ella ha recomendado y que el Amado ha comprado: hoy, los paquetes.
 * La base es siempre el precio sin IVA: el impuesto no es ingreso de la casa y no genera comisión.
 * Nunca por un encuentro ni por una práctica. El tope es el 10 % y está fijado aquí y en la base de datos.
 */
export const MAX_COMMISSION_BPS = 1000; // 10 %, en puntos básicos
/** Días que una recomendación sigue viva sin que el paquete se active. */
export const REFERRAL_DAYS = 30;
/** Días de espera antes de poder pagar una comisión, por si el paquete se cancela. */
export const HOLD_DAYS = 14;

export type CommissionablePlan = Exclude<PlanId, "diosa-gestion">;
export const COMMISSIONABLE: readonly CommissionablePlan[] = ["oro", "ultra", "macho-alfa", "portal-rojo"];

/** Porcentaje por producto, en puntos básicos. La dirección puede bajarlo; subirlo por encima del tope, no. */
export const COMMISSION_BPS: Record<CommissionablePlan, number> = { oro: 1000, ultra: 1000, "macho-alfa": 1000, "portal-rojo": 1000 };

export type CommissionQuote = { kind: "new" | "upgrade"; baseCents: number; rateBps: number; amountCents: number };

/**
 * Cuánto corresponde. Cliente nuevo: sobre el precio del paquete. Subida de paquete: sobre la diferencia con el que tenía.
 * Renovar el mismo paquete o bajar no genera comisión.
 */
export function quoteCommission(plan: CommissionablePlan, previousPlan: PlanId | null): CommissionQuote | null {
  const price = PLANS[plan].monthlyCents;
  const before = previousPlan ? PLANS[previousPlan] : null;
  if (before && before.audience === "member" && before.rank >= PLANS[plan].rank) return null;
  const baseCents = before && before.audience === "member" ? price - before.monthlyCents : price;
  if (baseCents <= 0) return null;
  const rateBps = Math.min(MAX_COMMISSION_BPS, COMMISSION_BPS[plan]);
  return { kind: before ? "upgrade" : "new", baseCents, rateBps, amountCents: Math.floor((baseCents * rateBps) / 10000) };
}

export type CommissionFacts = {
  referralId: string;
  proId: string;
  memberId: string;
  plan: string;
  kind: string;
  baseCents: number;
  rateBps: number;
  amountCents: number;
  verifiedAt: string;
};

const canonical = (f: CommissionFacts) => [f.referralId, f.proId, f.memberId, f.plan, f.kind, f.baseCents, f.rateBps, f.amountCents, f.verifiedAt].join("|");

/** Huella SHA-256 de los datos de la comisión: si alguien cambia el importe o a quién va, deja de coincidir. */
export function commissionProof(f: CommissionFacts): string {
  return createHash("sha256").update(canonical(f), "utf8").digest("hex");
}

/** Sello del servidor sobre esa huella. */
export function commissionSeal(secret: Uint8Array, proof: string): string {
  return createHmac("sha256", secret).update(proof).digest("hex");
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Comprobación completa: los datos dan su huella, la huella lleva el sello y el importe sale de la base y el porcentaje. */
export function verifyCommission(f: CommissionFacts, proof: string, seal: string, secret: Uint8Array): boolean {
  return (
    f.rateBps >= 1 &&
    f.rateBps <= MAX_COMMISSION_BPS &&
    f.amountCents === Math.floor((f.baseCents * f.rateBps) / 10000) &&
    same(commissionProof(f), proof) &&
    same(commissionSeal(secret, proof), seal)
  );
}
