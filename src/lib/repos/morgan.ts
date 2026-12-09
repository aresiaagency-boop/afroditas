import "server-only";
import { q, q1 } from "@/lib/db";
import { EXPERIENCES } from "@/lib/experiences/catalog";
import { splitOperation, ZERO_SETTINGS, type DemandStat, type HouseIncome, type MorganSettings, type ProductStat } from "@/lib/finance/morgan";
import { PLAN_KINDS } from "@/lib/finance/services";
import { REDSIDE } from "@/lib/redside/catalog";

/**
 * Morgan: el reparto del beneficio neto de la casa.
 *
 * Reglas que este archivo hace cumplir:
 *  - Los porcentajes se leen de `morgan_settings`. Aquí no hay ninguno escrito.
 *  - Un apunte nace solo de un plan de placer liquidado (la parte de la casa) o de un paquete recomendado por la
 *    Amante y confirmado por el Amado. Nunca de un encuentro, y nunca antes de `active_since`.
 *  - Aquí no se toca ninguna liquidación ni lo que cobra una Amante por sus planes: solo se leen.
 *  - Sin tarea programada: `syncMorgan()` se llama al abrir las pantallas. Es idempotente.
 *  - El colaborador recibe totales por mes. El detalle por persona es del Director General.
 */
const HOUSE_AT = (when: string) =>
  `m.status IN ('active','ended') AND m.answered_at IS NOT NULL AND m.answered_at <= ${when} AND (m.ended_at IS NULL OR m.ended_at > ${when})`;
const TEMPLE_OK = `t.owner_id IS NOT NULL AND t.house_terms_at IS NOT NULL AND t.status <> 'suspended'`;

type Row = { ceo_bps: number; solo_bps: number; team_bps: number; collab_bps: number; partner_bps: number; company_bps: number; cost_bps: number; partner_label: string; active_since: Date | null };

export async function getSettings(): Promise<MorganSettings> {
  const r = await q1<Row>(`SELECT ceo_bps, solo_bps, team_bps, collab_bps, partner_bps, company_bps, cost_bps, partner_label, active_since FROM morgan_settings WHERE one`);
  if (!r) return ZERO_SETTINGS;
  return {
    ceoBps: r.ceo_bps, soloBps: r.solo_bps, teamBps: r.team_bps, collabBps: r.collab_bps, partnerBps: r.partner_bps, companyBps: r.company_bps,
    costBps: r.cost_bps, partnerLabel: r.partner_label, activeSince: r.active_since ? new Date(r.active_since).toISOString() : null,
  };
}

/** ¿Reparte Morgan ya? Cuando reparte, las comisiones antiguas (recomendación y Templo) dejan de generarse. */
export async function morganSince(): Promise<string | null> {
  return (await getSettings()).activeSince;
}

export async function saveSettings(adminId: string, s: Omit<MorganSettings, "activeSince">): Promise<void> {
  await q(
    `UPDATE morgan_settings SET ceo_bps = $2::int, solo_bps = $3::int, team_bps = $4::int, collab_bps = $5::int, partner_bps = $6::int, company_bps = $7::int,
            cost_bps = $8::int, partner_label = $9, updated_by = $1::uuid, updated_at = now() WHERE one`,
    [adminId, s.ceoBps, s.soloBps, s.teamBps, s.collabBps, s.partnerBps, s.companyBps, s.costBps, s.partnerLabel.trim()],
  );
}

/** Encender: reparte desde ahora (lo anterior no se toca). Apagar: deja de apuntar; lo ya apuntado se respeta. */
export async function setActive(adminId: string, on: boolean): Promise<void> {
  await q(`UPDATE morgan_settings SET active_since = CASE WHEN $2::boolean THEN coalesce(active_since, now()) ELSE NULL END, updated_by = $1::uuid, updated_at = now() WHERE one`, [adminId, on]);
}

/** Apunta lo que falte de los planes liquidados desde que Morgan reparte, y anula lo pendiente que ya no vale. */
export async function syncMorgan(): Promise<void> {
  const s = await getSettings();
  if (!s.activeSince) return;
  // El resto repartible de una operación, en SQL: ingreso de la casa, menos costes, menos la reserva.
  const NET = `(s.fee_cents - s.fee_cents * $2::int / 10000)`;
  const REST = `(${NET} - ${NET} * $3::int / 10000)`;
  const IN_HOUSE = `EXISTS (SELECT 1 FROM temple_members m JOIN temples t ON t.id = m.temple_id AND ${TEMPLE_OK} WHERE m.pro_id = s.pro_id AND ${HOUSE_AT("s.confirmed_at")})`;
  const LIVE = `s.status IN ('verified','paid') AND s.fee_cents > 0 AND s.confirmed_at >= $1::timestamptz`;
  await q(
    `INSERT INTO morgan_shares (role, pro_id, source, source_ref, house_cents, net_cents, bps, amount_cents, earned_at)
     SELECT 'amante', s.pro_id, 'plan', s.id::text, s.fee_cents, ${REST},
            CASE WHEN ${IN_HOUSE} THEN $5::int ELSE $4::int END,
            ${REST} * (CASE WHEN ${IN_HOUSE} THEN $5::int ELSE $4::int END) / 10000, s.confirmed_at
       FROM pleasure_settlements s WHERE ${LIVE}
     ON CONFLICT (role, source, source_ref) DO NOTHING`,
    [s.activeSince, s.costBps, s.ceoBps, s.soloBps, s.teamBps],
  );
  await q(
    `INSERT INTO morgan_shares (role, pro_id, temple_id, source, source_ref, house_cents, net_cents, bps, amount_cents, earned_at)
     SELECT DISTINCT ON (s.id) 'colaborador', s.pro_id, t.id, 'plan', s.id::text, s.fee_cents, ${REST}, $4::int, ${REST} * $4::int / 10000, s.confirmed_at
       FROM pleasure_settlements s
       JOIN temple_members m ON m.pro_id = s.pro_id AND ${HOUSE_AT("s.confirmed_at")}
       JOIN temples t ON t.id = m.temple_id AND ${TEMPLE_OK}
      WHERE ${LIVE}
      ORDER BY s.id, m.answered_at
     ON CONFLICT (role, source, source_ref) DO NOTHING`,
    [s.activeSince, s.costBps, s.ceoBps, s.collabBps],
  );
  await q(
    `UPDATE morgan_shares c SET status = 'void'
      WHERE c.status = 'pending' AND c.source = 'plan'
        AND NOT EXISTS (SELECT 1 FROM pleasure_settlements s WHERE s.id::text = c.source_ref AND s.status IN ('verified','paid'))`,
  );
}

/**
 * Un paquete que ella recomendó se ha activado: se apunta su parte y, si figura en una casa, la de su colaborador.
 * Lo llama `convertReferral` cuando Morgan reparte, en lugar de la comisión antigua.
 */
export async function recordPackage(referralId: string, proId: string, baseCents: number): Promise<void> {
  const s = await getSettings();
  if (!s.activeSince) return;
  const house = await q1<{ temple_id: string }>(
    `SELECT t.id AS temple_id FROM temple_members m JOIN temples t ON t.id = m.temple_id AND ${TEMPLE_OK}
      WHERE m.pro_id = $1::uuid AND ${HOUSE_AT("now()")} ORDER BY m.answered_at LIMIT 1`,
    [proId],
  );
  const split = splitOperation(baseCents, s, !!house);
  await q(
    `INSERT INTO morgan_shares (role, pro_id, source, source_ref, house_cents, net_cents, bps, amount_cents, earned_at)
     VALUES ('amante', $1::uuid, 'paquete', $2, $3::int, $4::int, $5::int, $6::int, now()) ON CONFLICT (role, source, source_ref) DO NOTHING`,
    [proId, referralId, split.houseCents, split.restCents, house ? s.teamBps : s.soloBps, split.amanteCents],
  );
  if (house) {
    await q(
      `INSERT INTO morgan_shares (role, pro_id, temple_id, source, source_ref, house_cents, net_cents, bps, amount_cents, earned_at)
       VALUES ('colaborador', $1::uuid, $2::uuid, 'paquete', $3, $4::int, $5::int, $6::int, $7::int, now()) ON CONFLICT (role, source, source_ref) DO NOTHING`,
      [proId, house.temple_id, referralId, split.houseCents, split.restCents, s.collabBps, split.collabCents],
    );
  }
}

// ───────── Lo que ve cada persona ─────────

export type OwnShares = { pendingCents: number; paidCents: number; weekCents: number; operations: number; bps: number | null };

/** La parte del reparto de una Amante: solo la suya. */
export async function amanteShares(proId: string): Promise<OwnShares> {
  await syncMorgan();
  const r = await q1<{ pending: number; paid: number; week: number; n: number; bps: number | null }>(
    `SELECT coalesce(sum(amount_cents) FILTER (WHERE status = 'pending'), 0)::int AS pending,
            coalesce(sum(amount_cents) FILTER (WHERE status = 'paid'), 0)::int AS paid,
            coalesce(sum(amount_cents) FILTER (WHERE status <> 'void' AND earned_at > now() - interval '7 days'), 0)::int AS week,
            count(*) FILTER (WHERE status <> 'void')::int AS n,
            (SELECT c.bps FROM morgan_shares c WHERE c.pro_id = $1::uuid AND c.role = 'amante' AND c.status <> 'void' ORDER BY c.earned_at DESC LIMIT 1) AS bps
       FROM morgan_shares WHERE pro_id = $1::uuid AND role = 'amante'`,
    [proId],
  );
  return { pendingCents: r?.pending ?? 0, paidCents: r?.paid ?? 0, weekCents: r?.week ?? 0, operations: r?.n ?? 0, bps: r?.bps ?? null };
}

/** Neto de sus planes confirmados en los últimos siete días. */
export async function plansWeekNet(proId: string): Promise<number> {
  const r = await q1<{ n: number }>(`SELECT coalesce(sum(net_cents), 0)::int AS n FROM pleasure_settlements WHERE pro_id = $1::uuid AND status <> 'void' AND confirmed_at > now() - interval '7 days'`, [proId]);
  return r?.n ?? 0;
}

export type ShareMonth = { month: string; pendingCents: number; paidCents: number; operations: number };

/** Lo que ve el colaborador: totales de su grupo por mes. Ni nombres ni operaciones sueltas. */
export async function collaboratorMonths(ownerId: string): Promise<ShareMonth[]> {
  await syncMorgan();
  const rows = await q<{ month: string; pending: number; paid: number; n: number }>(
    `SELECT to_char(c.earned_at AT TIME ZONE 'Europe/Madrid', 'YYYY-MM') AS month,
            coalesce(sum(c.amount_cents) FILTER (WHERE c.status = 'pending'), 0)::int AS pending,
            coalesce(sum(c.amount_cents) FILTER (WHERE c.status = 'paid'), 0)::int AS paid, count(*)::int AS n
       FROM morgan_shares c JOIN temples t ON t.id = c.temple_id AND t.owner_id = $1::uuid
      WHERE c.role = 'colaborador' AND c.status <> 'void' GROUP BY 1 ORDER BY 1 DESC LIMIT 12`,
    [ownerId],
  );
  return rows.map((r) => ({ month: r.month, pendingCents: r.pending, paidCents: r.paid, operations: r.n }));
}

// ───────── Solo el Director General ─────────

/** Lo que ha ingresado la casa, sin IVA, desde `since` (o desde siempre): planes, paquetes cobrados y publicidad activada. */
export async function houseIncome(since: string | null): Promise<HouseIncome> {
  const r = await q1<{ plans: number; packages: number; ads: number }>(
    `SELECT
       (SELECT coalesce(sum(fee_cents), 0) FROM pleasure_settlements WHERE status IN ('verified','paid') AND ($1::timestamptz IS NULL OR confirmed_at >= $1::timestamptz))::int AS plans,
       (SELECT coalesce(sum(round(amount_cents * 10000.0 / 12100)), 0) FROM payments WHERE purpose = 'paquete' AND status = 'paid' AND ($1::timestamptz IS NULL OR paid_at >= $1::timestamptz))::int AS packages,
       (SELECT coalesce(sum(price_cents), 0) FROM ad_campaigns WHERE status IN ('active','paused','ended') AND ($1::timestamptz IS NULL OR reviewed_at >= $1::timestamptz))::int AS ads`,
    [since],
  );
  return { plansCents: r?.plans ?? 0, packagesCents: r?.packages ?? 0, adsCents: r?.ads ?? 0 };
}

export async function peopleTotals(): Promise<{ amantesCents: number; collabsCents: number }> {
  await syncMorgan();
  const r = await q1<{ a: number; c: number }>(
    `SELECT coalesce(sum(amount_cents) FILTER (WHERE role = 'amante'), 0)::int AS a, coalesce(sum(amount_cents) FILTER (WHERE role = 'colaborador'), 0)::int AS c
       FROM morgan_shares WHERE status <> 'void'`,
  );
  return { amantesCents: r?.a ?? 0, collabsCents: r?.c ?? 0 };
}

export type ShareDue = { role: "amante" | "colaborador"; key: string; name: string; pendingCents: number; paidCents: number; operations: number };

/** A quién se le debe su parte, persona por persona. */
export async function listShareDues(): Promise<ShareDue[]> {
  await syncMorgan();
  const rows = await q<{ role: ShareDue["role"]; key: string; name: string; pending: number; paid: number; n: number }>(
    `SELECT c.role, coalesce(c.temple_id, c.pro_id)::text AS key, coalesce(t.name, pr.display_name) AS name,
            coalesce(sum(c.amount_cents) FILTER (WHERE c.status = 'pending'), 0)::int AS pending,
            coalesce(sum(c.amount_cents) FILTER (WHERE c.status = 'paid'), 0)::int AS paid, count(*)::int AS n
       FROM morgan_shares c
       LEFT JOIN temples t ON t.id = c.temple_id
       LEFT JOIN profiles pr ON pr.user_id = c.pro_id AND c.role = 'amante'
      WHERE c.status <> 'void' GROUP BY c.role, coalesce(c.temple_id, c.pro_id), coalesce(t.name, pr.display_name)
      ORDER BY pending DESC, name LIMIT 200`,
  );
  return rows.map((r) => ({ role: r.role, key: r.key, name: r.name, pendingCents: r.pending, paidCents: r.paid, operations: r.n }));
}

/** Marca como pagado todo lo pendiente de una persona. Devuelve a quién avisar y cuánto. */
export async function payShares(role: ShareDue["role"], key: string, reference: string): Promise<{ userId: string; cents: number } | null> {
  const rows = await q<{ amount_cents: number }>(
    `UPDATE morgan_shares SET status = 'paid', paid_at = now(), paid_ref = $3
      WHERE status = 'pending' AND role = $1 AND (CASE WHEN $1 = 'colaborador' THEN temple_id ELSE pro_id END) = $2::uuid RETURNING amount_cents`,
    [role, key, reference],
  );
  if (rows.length === 0) return null;
  const who = role === "amante" ? key : (await q1<{ owner_id: string }>(`SELECT owner_id FROM temples WHERE id = $1::uuid`, [key]))?.owner_id;
  return who ? { userId: who, cents: rows.reduce((s, r) => s + r.amount_cents, 0) } : null;
}

/** Qué se vende: pedidos confirmados y vendido por tipo de plan, y cuántas Amantes lo ofrecen. Sumas, sin personas. */
export async function productStats(): Promise<ProductStat[]> {
  const rows = await q<{ kind: string; orders: number; gross: number; live: number }>(
    `SELECT k.kind, coalesce(o.orders, 0)::int AS orders, coalesce(o.gross, 0)::int AS gross, coalesce(p.live, 0)::int AS live
       FROM unnest($1::text[]) AS k(kind)
       LEFT JOIN (SELECT kind, count(*) AS orders, sum(base_cents) AS gross FROM pleasure_orders WHERE status = 'confirmed' GROUP BY kind) o ON o.kind = k.kind
       LEFT JOIN (SELECT kind, count(*) AS live FROM pleasure_plans WHERE status = 'active' GROUP BY kind) p ON p.kind = k.kind`,
    [PLAN_KINDS.map((k) => k.id)],
  );
  return rows.map((r) => ({ id: r.kind, name: PLAN_KINDS.find((k) => k.id === r.kind)?.name ?? r.kind, orders: r.orders, grossCents: r.gross, live: r.live }));
}

/** Cuántas cuentas tienen marcada cada experiencia o cada Redside. Para decidir qué rotar; nunca para publicidad. */
export async function demandStats(catalog: "experiencias" | "redside"): Promise<DemandStat[]> {
  const items = catalog === "experiencias" ? EXPERIENCES.map((e) => ({ id: e.id, name: e.name })) : REDSIDE.map((r) => ({ id: r.id, name: r.name }));
  const rows = await q<{ id: string; n: number }>(
    catalog === "experiencias"
      ? `SELECT experience_id AS id, count(*)::int AS n FROM experience_choices GROUP BY 1`
      : `SELECT practice_id AS id, count(*)::int AS n FROM redside_choices GROUP BY 1`,
  );
  const counts = new Map(rows.map((r) => [r.id, r.n]));
  return items.map((i) => ({ id: i.id, name: i.name, chosen: counts.get(i.id) ?? 0 }));
}
