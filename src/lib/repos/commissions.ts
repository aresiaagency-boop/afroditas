import "server-only";
import { commissionProof, commissionSeal, COMMISSIONABLE, HOLD_DAYS, quoteCommission, REFERRAL_DAYS, verifyCommission, type CommissionablePlan } from "@/lib/billing/commissions";
import { getPlan, type Plan, type PlanId } from "@/lib/billing/plans";
import { q, q1 } from "@/lib/db";
import { sessionSecret } from "@/lib/env";
import { morganSince, recordPackage } from "./morgan";

/**
 * Recomendaciones y comisiones.
 *
 * La cadena de comprobación, de principio a fin:
 *  1. La recomienda ella, a un Amado con el que ya tiene match (no a desconocidos).
 *  2. La confirma él: «sí, me lo recomendó ella». Sin eso no hay nada.
 *  3. El paquete se activa (lo confirma la casa o, cuando lo haya, el procesador de pagos).
 *  4. Solo entonces nace la comisión, con su huella y su sello, y espera 14 días antes de poder pagarse.
 */
const iso = (d: Date | string | null): string | null => (d == null ? null : new Date(d).toISOString());
const isCommissionable = (plan: string): plan is CommissionablePlan => (COMMISSIONABLE as readonly string[]).includes(plan);

export type ReferralStatus = "proposed" | "confirmed" | "converted" | "declined" | "expired";
export type Referral = { id: string; otherAlias: string; otherName: string; plan: Plan; status: ReferralStatus; createdAt: string; expiresAt: string };

export type ReferError = "plan" | "match" | "open" | "has" | "limit" | "recent";

/** Amados a los que puede recomendar: aquellos con los que ya tiene match y que no la han bloqueado. */
export async function referable(proId: string): Promise<Array<{ userId: string; alias: string; displayName: string }>> {
  const rows = await q<{ user_id: string; alias: string; display_name: string }>(
    `SELECT u.id AS user_id, pr.alias, pr.display_name
       FROM flames f JOIN users u ON u.id = f.member_id JOIN profiles pr ON pr.user_id = u.id
      WHERE f.pro_id = $1::uuid AND f.matched_at IS NOT NULL AND u.status = 'active' AND u.role = 'member'
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = u.id AND b.blocked_id = $1::uuid) OR (b.blocker_id = $1::uuid AND b.blocked_id = u.id))
      ORDER BY pr.display_name`,
    [proId],
  );
  return rows.map((r) => ({ userId: r.user_id, alias: r.alias, displayName: r.display_name }));
}

export async function createReferral(proId: string, memberAlias: string, planId: string): Promise<{ ok: true; id: string; memberId: string } | { ok: false; reason: ReferError }> {
  if (!isCommissionable(planId)) return { ok: false, reason: "plan" };
  const member = (await referable(proId)).find((m) => m.alias === memberAlias);
  if (!member) return { ok: false, reason: "match" };
  // Si ya tiene ese paquete o uno superior, no hay nada que recomendar.
  const current = await q1<{ plan: string }>(`SELECT plan FROM memberships WHERE user_id = $1::uuid AND status = 'active' AND current_period_end > now()`, [member.userId]);
  if (current && (getPlan(current.plan)?.rank ?? 0) >= (getPlan(planId)?.rank ?? 0)) return { ok: false, reason: "has" };
  // Sin insistir: veinte recomendaciones al día como mucho, y si él dijo que no, no se repite ese paquete en un mes.
  const today = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM referrals WHERE pro_id = $1::uuid AND created_at > now() - interval '24 hours'`, [proId]);
  if ((today?.n ?? 0) >= 20) return { ok: false, reason: "limit" };
  const declined = await q1(
    `SELECT 1 AS x FROM referrals WHERE pro_id = $1::uuid AND member_id = $2::uuid AND plan = $3 AND status = 'declined' AND created_at > now() - interval '30 days'`,
    [proId, member.userId, planId],
  );
  if (declined) return { ok: false, reason: "recent" };
  const row = await q1<{ id: string }>(
    `INSERT INTO referrals (pro_id, member_id, plan, expires_at) VALUES ($1::uuid, $2::uuid, $3, now() + make_interval(days => $4::int))
     ON CONFLICT (pro_id, member_id, plan) WHERE status IN ('proposed','confirmed') DO NOTHING RETURNING id`,
    [proId, member.userId, planId, REFERRAL_DAYS],
  );
  return row ? { ok: true, id: row.id, memberId: member.userId } : { ok: false, reason: "open" };
}

/** El Amado responde. Confirmar una cierra las demás del mismo paquete: la comisión es para una sola persona. */
export async function answerReferral(memberId: string, referralId: string, confirm: boolean): Promise<{ ok: true; proId: string } | { ok: false }> {
  const r = await q1<{ pro_id: string; plan: string }>(
    `SELECT pro_id, plan FROM referrals WHERE id = $1::uuid AND member_id = $2::uuid AND status = 'proposed' AND expires_at > now()`,
    [referralId, memberId],
  );
  if (!r) return { ok: false };
  if (!confirm) {
    await q(`UPDATE referrals SET status = 'declined' WHERE id = $1::uuid AND member_id = $2::uuid AND status = 'proposed'`, [referralId, memberId]);
    return { ok: true, proId: r.pro_id };
  }
  const taken = await q1(`SELECT 1 AS x FROM referrals WHERE member_id = $1::uuid AND plan = $2 AND status = 'confirmed'`, [memberId, r.plan]);
  if (taken) return { ok: false };
  await q(`UPDATE referrals SET status = 'confirmed', confirmed_at = now() WHERE id = $1::uuid AND member_id = $2::uuid AND status = 'proposed'`, [referralId, memberId]);
  await q(`UPDATE referrals SET status = 'declined' WHERE member_id = $1::uuid AND plan = $2 AND status = 'proposed' AND id <> $3::uuid`, [memberId, r.plan, referralId]);
  return { ok: true, proId: r.pro_id };
}

export async function listReferrals(userId: string): Promise<Referral[]> {
  await q(`UPDATE referrals SET status = 'expired' WHERE (pro_id = $1::uuid OR member_id = $1::uuid) AND status IN ('proposed','confirmed') AND expires_at <= now()`, [userId]);
  const rows = await q<{ id: string; pro_id: string; plan: string; status: ReferralStatus; created_at: Date; expires_at: Date; pro_alias: string; pro_name: string; member_alias: string; member_name: string }>(
    `SELECT r.id, r.pro_id, r.plan, r.status, r.created_at, r.expires_at, pp.alias AS pro_alias, pp.display_name AS pro_name, pm.alias AS member_alias, pm.display_name AS member_name
       FROM referrals r JOIN profiles pp ON pp.user_id = r.pro_id JOIN profiles pm ON pm.user_id = r.member_id
      WHERE r.pro_id = $1::uuid OR (r.member_id = $1::uuid AND r.status IN ('proposed','confirmed'))
      ORDER BY r.created_at DESC LIMIT 40`,
    [userId],
  );
  return rows.flatMap((r) => {
    const plan = getPlan(r.plan);
    if (!plan) return [];
    const mine = r.pro_id === userId;
    return [{ id: r.id, otherAlias: mine ? r.member_alias : r.pro_alias, otherName: mine ? r.member_name : r.pro_name, plan, status: r.status, createdAt: iso(r.created_at)!, expiresAt: iso(r.expires_at)! }];
  });
}

/**
 * Conversión: se llama al activar un paquete. Si hay una recomendación confirmada y vigente de ese paquete,
 * y de verdad es una compra nueva o una subida, nace la comisión. Una por recomendación, pase lo que pase.
 */
export async function convertReferral(memberId: string, planId: PlanId, previousPlan: PlanId | null): Promise<string | null> {
  if (!isCommissionable(planId)) return null;
  const quote = quoteCommission(planId, previousPlan);
  if (!quote) return null;
  const r = await q1<{ id: string; pro_id: string }>(
    `UPDATE referrals SET status = 'converted'
      WHERE id = (SELECT id FROM referrals WHERE member_id = $1::uuid AND plan = $2 AND status = 'confirmed' AND expires_at > now() LIMIT 1)
      RETURNING id, pro_id`,
    [memberId, planId],
  );
  if (!r) return null;
  // Cuando Morgan reparte, la comisión antigua deja de generarse: la gestión de ella se apunta en el reparto nuevo.
  if (await morganSince()) {
    await recordPackage(r.id, r.pro_id, quote.baseCents);
    return null;
  }
  const verifiedAt = new Date().toISOString();
  const facts = { referralId: r.id, proId: r.pro_id, memberId, plan: planId, kind: quote.kind, baseCents: quote.baseCents, rateBps: quote.rateBps, amountCents: quote.amountCents, verifiedAt };
  const proof = commissionProof(facts);
  const row = await q1<{ id: string }>(
    `INSERT INTO commissions (referral_id, pro_id, member_id, plan, kind, base_cents, rate_bps, amount_cents, proof_sha256, seal, verified_at, payable_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::int, $7::int, $8::int, $9, $10, $11::timestamptz, $11::timestamptz + make_interval(days => $12::int))
     ON CONFLICT (referral_id) DO NOTHING RETURNING id`,
    [r.id, r.pro_id, memberId, planId, quote.kind, quote.baseCents, quote.rateBps, quote.amountCents, proof, commissionSeal(sessionSecret(), proof), verifiedAt, HOLD_DAYS],
  );
  return row?.id ?? null;
}

/** Si el paquete se cancela antes de que la comisión se pueda pagar, la comisión se anula. */
export async function voidUnpayable(memberId: string): Promise<void> {
  await q(`UPDATE commissions SET status = 'void', void_reason = 'paquete cancelado antes del plazo' WHERE member_id = $1::uuid AND status = 'verified' AND payable_at > now()`, [memberId]);
}

export type Commission = {
  id: string;
  proAlias: string;
  proName: string;
  memberAlias: string;
  plan: Plan;
  kind: "new" | "upgrade";
  baseCents: number;
  rateBps: number;
  amountCents: number;
  /** `verified` y ya pasado el plazo se enseña como «pagable». */
  status: "verified" | "payable" | "paid" | "void";
  verifiedAt: string;
  payableAt: string;
  paidAt: string | null;
  paidRef: string | null;
  proof: string;
  /** Los datos siguen dando su huella y la huella lleva el sello del servidor. */
  intact: boolean;
};

type CommissionRow = {
  id: string; referral_id: string; pro_id: string; member_id: string; plan: string; kind: "new" | "upgrade"; base_cents: number; rate_bps: number; amount_cents: number;
  status: "verified" | "paid" | "void"; proof_sha256: string; seal: string; verified_at: Date; payable_at: Date; paid_at: Date | null; paid_ref: string | null; due: boolean;
  pro_alias: string; pro_name: string; member_alias: string;
};

const COMMISSION_SELECT = `c.id, c.referral_id, c.pro_id, c.member_id, c.plan, c.kind, c.base_cents, c.rate_bps, c.amount_cents, c.status, c.proof_sha256, c.seal,
  c.verified_at, c.payable_at, c.paid_at, c.paid_ref, (c.payable_at <= now()) AS due, pp.alias AS pro_alias, pp.display_name AS pro_name, pm.alias AS member_alias
  FROM commissions c JOIN profiles pp ON pp.user_id = c.pro_id JOIN profiles pm ON pm.user_id = c.member_id`;

function toCommission(r: CommissionRow): Commission[] {
  const plan = getPlan(r.plan);
  if (!plan) return [];
  const verifiedAt = iso(r.verified_at)!;
  const facts = { referralId: r.referral_id, proId: r.pro_id, memberId: r.member_id, plan: r.plan, kind: r.kind, baseCents: r.base_cents, rateBps: r.rate_bps, amountCents: r.amount_cents, verifiedAt };
  return [{
    id: r.id, proAlias: r.pro_alias, proName: r.pro_name, memberAlias: r.member_alias, plan, kind: r.kind, baseCents: r.base_cents, rateBps: r.rate_bps, amountCents: r.amount_cents,
    status: r.status === "verified" && r.due ? "payable" : r.status, verifiedAt, payableAt: iso(r.payable_at)!, paidAt: iso(r.paid_at), paidRef: r.paid_ref,
    proof: r.proof_sha256, intact: verifyCommission(facts, r.proof_sha256, r.seal, sessionSecret()),
  }];
}

/** Las comisiones de una Amante: solo las suyas. */
export async function listCommissions(proId: string): Promise<Commission[]> {
  return (await q<CommissionRow>(`SELECT ${COMMISSION_SELECT} WHERE c.pro_id = $1::uuid ORDER BY c.verified_at DESC LIMIT 60`, [proId])).flatMap(toCommission);
}

/** Para administración: todas, las pagables primero. */
export async function listAllCommissions(): Promise<Commission[]> {
  return (await q<CommissionRow>(`SELECT ${COMMISSION_SELECT} ORDER BY (c.status = 'verified' AND c.payable_at <= now()) DESC, c.verified_at DESC LIMIT 80`)).flatMap(toCommission);
}

/** Solo se paga lo que está comprobado, íntegro y con el plazo cumplido. */
export async function payCommission(commissionId: string, reference: string): Promise<{ ok: true; proId: string; amountCents: number } | { ok: false; reason: "missing" | "early" | "tampered" }> {
  const [c] = (await q<CommissionRow>(`SELECT ${COMMISSION_SELECT} WHERE c.id = $1::uuid AND c.status = 'verified'`, [commissionId])).flatMap(toCommission);
  if (!c) return { ok: false, reason: "missing" };
  if (!c.intact) return { ok: false, reason: "tampered" };
  if (c.status !== "payable") return { ok: false, reason: "early" };
  const row = await q1<{ pro_id: string; amount_cents: number }>(
    `UPDATE commissions SET status = 'paid', paid_at = now(), paid_ref = $2 WHERE id = $1::uuid AND status = 'verified' AND payable_at <= now() RETURNING pro_id, amount_cents`,
    [commissionId, reference],
  );
  return row ? { ok: true, proId: row.pro_id, amountCents: row.amount_cents } : { ok: false, reason: "missing" };
}
