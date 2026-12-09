import "server-only";
import { PLANS } from "@/lib/billing/plans";
import { q, q1 } from "@/lib/db";
import { TEMPLE_COMMISSION_BPS, TEMPLE_COMMISSION_HOLD_DAYS } from "@/lib/temples/commission";
import { morganSince } from "./morgan";

/**
 * Comisión de Templo. La paga AFRODITAS de su parte; a la Amante no se le descuenta nada.
 *
 * Reglas que este archivo hace cumplir:
 *  - Una comisión nace solo de una liquidación de plan de placer viva o de la cuota vigente de una Amante que
 *    figuraba en la casa en ese momento (había aceptado antes y no se había ido). Nunca de un encuentro.
 *  - No hay tarea programada: `syncTempleCommissions()` se llama al abrir las listas, apunta lo que falte y anula
 *    lo pendiente cuya liquidación ya no vale. Es idempotente: cada operación tiene una sola comisión.
 *  - Aquí no se toca ninguna liquidación ni ningún pago a una Amante: solo se leen.
 *  - La cuenta del Templo recibe totales por mes (`houseCommissions`). El detalle por persona es de Dirección.
 */
const HOUSE_AT = (when: string) =>
  `m.status IN ('active','ended') AND m.answered_at IS NOT NULL AND m.answered_at <= ${when} AND (m.ended_at IS NULL OR m.ended_at > ${when})`;
const TEMPLE_OK = `t.owner_id IS NOT NULL AND t.house_terms_at IS NOT NULL AND t.status <> 'suspended'`;

export async function syncTempleCommissions(): Promise<void> {
  // Desde que Morgan reparte, esta comisión no se apunta más: lo anterior a esa fecha se respeta y se paga.
  const until = await morganSince();
  // 1. Planes de placer liquidados: el porcentaje de la base, con el tope de la parte de la casa en ese pedido.
  await q(
    `INSERT INTO temple_commissions (temple_id, pro_id, source, source_ref, base_cents, house_cents, bps, amount_cents, earned_at)
     SELECT DISTINCT ON (s.id) t.id, s.pro_id, 'plan', s.id::text, s.base_cents, s.fee_cents, $1::int, LEAST(s.base_cents * $1::int / 10000, s.fee_cents), s.confirmed_at
       FROM pleasure_settlements s
       JOIN temple_members m ON m.pro_id = s.pro_id AND ${HOUSE_AT("s.confirmed_at")}
       JOIN temples t ON t.id = m.temple_id AND ${TEMPLE_OK}
      WHERE s.status IN ('verified','paid') AND s.fee_cents > 0 AND ($2::timestamptz IS NULL OR s.confirmed_at < $2::timestamptz)
      ORDER BY s.id, m.answered_at
     ON CONFLICT (source, source_ref) DO NOTHING`,
    [TEMPLE_COMMISSION_BPS, until],
  );
  // 2. Cuota mensual vigente de cada Amante de la casa. El periodo empieza 30 días antes de su vencimiento.
  await q(
    `INSERT INTO temple_commissions (temple_id, pro_id, source, source_ref, base_cents, house_cents, bps, amount_cents, earned_at)
     SELECT DISTINCT ON (ms.user_id) t.id, ms.user_id, 'cuota', ms.user_id::text || ':' || to_char(ms.current_period_end - interval '30 days', 'YYYY-MM'),
            $2::int, $2::int, $1::int, $2::int * $1::int / 10000, ms.current_period_end - interval '30 days'
       FROM memberships ms
       JOIN users u ON u.id = ms.user_id AND u.role = 'professional' AND u.status = 'active'
       JOIN temple_members m ON m.pro_id = ms.user_id AND ${HOUSE_AT("(ms.current_period_end - interval '30 days')")}
       JOIN temples t ON t.id = m.temple_id AND ${TEMPLE_OK}
      WHERE ms.plan = 'diosa-gestion' AND ms.status = 'active' AND ms.current_period_end > now()
        AND ($3::timestamptz IS NULL OR ms.current_period_end - interval '30 days' < $3::timestamptz)
      ORDER BY ms.user_id, m.answered_at
     ON CONFLICT (source, source_ref) DO NOTHING`,
    [TEMPLE_COMMISSION_BPS, PLANS["diosa-gestion"].monthlyCents, until],
  );
  // 3. Lo pendiente cuya liquidación se anuló, se borró o se reembolsó deja de deberse.
  await q(
    `UPDATE temple_commissions c SET status = 'void'
      WHERE c.status = 'pending' AND c.source = 'plan'
        AND NOT EXISTS (SELECT 1 FROM pleasure_settlements s WHERE s.id::text = c.source_ref AND s.status IN ('verified','paid'))`,
  );
}

export type CommissionMonth = { month: string; pendingCents: number; paidCents: number; operations: number };

/** Lo que ve la cuenta del Templo: totales por mes. Ni nombres, ni operaciones sueltas. */
export async function houseCommissions(ownerId: string): Promise<CommissionMonth[]> {
  await syncTempleCommissions();
  const rows = await q<{ month: string; pending: number; paid: number; n: number }>(
    `SELECT to_char(c.earned_at AT TIME ZONE 'Europe/Madrid', 'YYYY-MM') AS month,
            coalesce(sum(c.amount_cents) FILTER (WHERE c.status = 'pending'), 0)::int AS pending,
            coalesce(sum(c.amount_cents) FILTER (WHERE c.status = 'paid'), 0)::int AS paid, count(*)::int AS n
       FROM temple_commissions c JOIN temples t ON t.id = c.temple_id AND t.owner_id = $1::uuid
      WHERE c.status <> 'void' GROUP BY 1 ORDER BY 1 DESC LIMIT 24`,
    [ownerId],
  );
  return rows.map((r) => ({ month: r.month, pendingCents: r.pending, paidCents: r.paid, operations: r.n }));
}

export type TempleDue = { templeId: string; slug: string; name: string; ownerAlias: string | null; payableCents: number; holdCents: number; paidCents: number; operations: number };

/** Para Dirección: lo que se debe a cada Templo, lo que aún espera el plazo y lo ya pagado. */
export async function listTempleDues(): Promise<TempleDue[]> {
  await syncTempleCommissions();
  const rows = await q<{ temple_id: string; slug: string; name: string; owner_alias: string | null; payable: number; hold: number; paid: number; n: number }>(
    `SELECT t.id AS temple_id, t.slug, t.name, (SELECT p.alias FROM profiles p WHERE p.user_id = t.owner_id) AS owner_alias,
            coalesce(sum(c.amount_cents) FILTER (WHERE c.status = 'pending' AND c.earned_at <= now() - make_interval(days => $1::int)), 0)::int AS payable,
            coalesce(sum(c.amount_cents) FILTER (WHERE c.status = 'pending' AND c.earned_at > now() - make_interval(days => $1::int)), 0)::int AS hold,
            coalesce(sum(c.amount_cents) FILTER (WHERE c.status = 'paid'), 0)::int AS paid, count(*)::int AS n
       FROM temple_commissions c JOIN temples t ON t.id = c.temple_id
      WHERE c.status <> 'void' GROUP BY t.id, t.slug, t.name, t.owner_id ORDER BY 5 DESC, t.name`,
    [TEMPLE_COMMISSION_HOLD_DAYS],
  );
  return rows.map((r) => ({ templeId: r.temple_id, slug: r.slug, name: r.name, ownerAlias: r.owner_alias, payableCents: r.payable, holdCents: r.hold, paidCents: r.paid, operations: r.n }));
}

/** Dirección paga a un Templo todo lo que ya ha cumplido el plazo, con la referencia del pago. */
export async function payTempleCommissions(templeId: string, reference: string): Promise<{ ok: true; cents: number; operations: number; ownerId: string | null; name: string } | { ok: false }> {
  await syncTempleCommissions();
  const rows = await q<{ amount_cents: number }>(
    `UPDATE temple_commissions SET status = 'paid', paid_at = now(), paid_ref = $2
      WHERE temple_id = $1::uuid AND status = 'pending' AND earned_at <= now() - make_interval(days => $3::int) RETURNING amount_cents`,
    [templeId, reference, TEMPLE_COMMISSION_HOLD_DAYS],
  );
  if (rows.length === 0) return { ok: false };
  const t = await q1<{ owner_id: string | null; name: string }>(`SELECT owner_id, name FROM temples WHERE id = $1::uuid`, [templeId]);
  return { ok: true, cents: rows.reduce((s, r) => s + r.amount_cents, 0), operations: rows.length, ownerId: t?.owner_id ?? null, name: t?.name ?? "" };
}
