import "server-only";
import { q, q1 } from "@/lib/db";
import { getPlan, PLANS, type Plan, type PlanId } from "@/lib/billing/plans";
import { convertReferral, voidUnpayable } from "./commissions";

/**
 * Membresías. Una cuenta tiene, como mucho, un paquete vigente.
 * El Portal Rojo se abre desde aquí: tener ese paquete es lo que hace ULTRAVIP (`users.ultravip_until`).
 */
export type Membership = {
  plan: Plan;
  status: "active" | "past_due" | "cancelled";
  periodEnd: string;
  provider: string;
  /** Vigente: activa y con el periodo sin terminar. */
  active: boolean;
};

export async function getMembership(userId: string): Promise<Membership | null> {
  const r = await q1<{ plan: string; status: Membership["status"]; current_period_end: Date; provider: string; alive: boolean }>(
    `SELECT plan, status, current_period_end, provider, (status = 'active' AND current_period_end > now()) AS alive
       FROM memberships WHERE user_id = $1::uuid`,
    [userId],
  );
  const plan = getPlan(r?.plan);
  if (!r || !plan) return null;
  return { plan, status: r.status, periodEnd: new Date(r.current_period_end).toISOString(), provider: r.provider, active: r.alive };
}

/**
 * Activa o renueva un paquete durante `days` días. Lo llama administración (proveedor «manual») y,
 * cuando exista, el aviso del procesador de pagos. El paquete tiene que ser del público de la cuenta.
 */
export async function setMembership(userId: string, planId: PlanId, days: number, provider = "manual", providerRef: string | null = null): Promise<boolean> {
  const plan = PLANS[planId];
  if (!plan || !Number.isFinite(days) || days < 1 || days > 366) return false;
  // Lo que tenía justo antes: decide si esto es una compra nueva, una subida o una simple renovación.
  const before = await getMembership(userId);
  const previousPlan = before?.active ? before.plan.id : null;
  const row = await q1<{ user_id: string }>(
    `INSERT INTO memberships (user_id, plan, status, current_period_end, provider, provider_ref)
     SELECT u.id, $2, 'active', now() + make_interval(days => $3::int), $4, $5
       FROM users u WHERE u.id = $1::uuid AND u.role = $6 AND u.status = 'active'
     ON CONFLICT (user_id) DO UPDATE
       SET plan = EXCLUDED.plan, status = 'active', current_period_end = EXCLUDED.current_period_end,
           provider = EXCLUDED.provider, provider_ref = EXCLUDED.provider_ref, updated_at = now()
     RETURNING user_id`,
    [userId, planId, Math.round(days), provider, providerRef, plan.audience],
  );
  if (!row) return false;
  await syncPortal(userId);
  await q(`UPDATE membership_requests SET status = 'done' WHERE user_id = $1::uuid AND status = 'open'`, [userId]);
  // Si tenía un cobro abierto por este paquete y se activa a mano, el cobro queda cerrado: nadie lo sigue esperando.
  await q(
    `UPDATE payments SET status = 'paid', paid_at = now(), settled_via = 'manual', settled_ref = $3
      WHERE user_id = $1::uuid AND purpose = 'paquete' AND plan_id = $2 AND status = 'pending'`,
    [userId, planId, providerRef ?? "Activado a mano en Administración"],
  );
  // Si una Amante se lo recomendó y él lo confirmó, aquí nace su comisión.
  await convertReferral(userId, planId, previousPlan);
  return true;
}

export async function cancelMembership(userId: string): Promise<boolean> {
  const row = await q1(`UPDATE memberships SET status = 'cancelled', updated_at = now() WHERE user_id = $1::uuid AND status <> 'cancelled' RETURNING user_id`, [userId]);
  await syncPortal(userId);
  if (row) await voidUnpayable(userId);
  return !!row;
}

/** El acceso a El Portal Rojo sigue siempre al paquete: se abre con él y se cierra sin él. */
async function syncPortal(userId: string): Promise<void> {
  await q(
    `UPDATE users u SET ultravip_until =
       (SELECT m.current_period_end FROM memberships m WHERE m.user_id = u.id AND m.plan = 'portal-rojo' AND m.status = 'active')
      WHERE u.id = $1::uuid`,
    [userId],
  );
}

export type FlameAllowance = {
  /** Paquete vigente, o `null` si no tiene. */
  plan: Plan | null;
  /** Llamas que puede encender este mes. `null` = sin límite. Sin paquete, 0. */
  limit: number | null;
  used: number;
  /** `null` = sin límite. */
  left: number | null;
};

export async function flameAllowance(memberId: string): Promise<FlameAllowance> {
  const m = await getMembership(memberId);
  const plan = m?.active && m.plan.audience === "member" ? m.plan : null;
  const row = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM flames WHERE member_id = $1::uuid AND created_at >= date_trunc('month', now())`, [memberId]);
  const used = row?.n ?? 0;
  const limit = plan ? plan.flamesPerMonth : 0;
  return { plan, limit, used, left: limit === null ? null : Math.max(0, limit - used) };
}

/** ¿Puede encender una llama nueva a esta Amante? Si ya la tiene encendida, sí: no gasta nada. */
export async function canLightFlame(memberId: string, proAlias: string): Promise<{ ok: true } | { ok: false; reason: "no-plan" | "quota"; limit: number }> {
  const allowance = await flameAllowance(memberId);
  if (allowance.left === null || allowance.left > 0) return { ok: true };
  const already = await q1(
    `SELECT 1 AS x FROM flames f JOIN profiles pr ON pr.user_id = f.pro_id WHERE f.member_id = $1::uuid AND pr.alias = $2`,
    [memberId, proAlias],
  );
  if (already) return { ok: true };
  return { ok: false, reason: allowance.plan ? "quota" : "no-plan", limit: allowance.limit ?? 0 };
}

export type RequestResult = { ok: true } | { ok: false; reason: "audience" | "open" | "current" };

/** Pedir un paquete: queda una solicitud abierta para que la casa la atienda. Una a la vez. */
export async function requestMembership(userId: string, role: string, planId: PlanId): Promise<RequestResult> {
  const plan = PLANS[planId];
  if (!plan || plan.audience !== role) return { ok: false, reason: "audience" };
  const current = await getMembership(userId);
  if (current?.active && current.plan.id === planId) return { ok: false, reason: "current" };
  const row = await q1(
    `INSERT INTO membership_requests (user_id, plan) VALUES ($1::uuid, $2)
     ON CONFLICT (user_id) WHERE status = 'open' DO NOTHING RETURNING id`,
    [userId, planId],
  );
  return row ? { ok: true } : { ok: false, reason: "open" };
}

export async function openRequest(userId: string): Promise<Plan | null> {
  const r = await q1<{ plan: string }>(`SELECT plan FROM membership_requests WHERE user_id = $1::uuid AND status = 'open'`, [userId]);
  return getPlan(r?.plan) ?? null;
}

export type PendingRequest = { id: string; userId: string; alias: string; displayName: string; plan: Plan; createdAt: string };

export async function listOpenRequests(): Promise<PendingRequest[]> {
  const rows = await q<{ id: string; user_id: string; alias: string; display_name: string; plan: string; created_at: Date }>(
    `SELECT r.id, r.user_id, pr.alias, pr.display_name, r.plan, r.created_at
       FROM membership_requests r JOIN profiles pr ON pr.user_id = r.user_id
      WHERE r.status = 'open' ORDER BY r.created_at LIMIT 50`,
  );
  return rows.flatMap((r) => {
    const plan = getPlan(r.plan);
    return plan ? [{ id: r.id, userId: r.user_id, alias: r.alias, displayName: r.display_name, plan, createdAt: new Date(r.created_at).toISOString() }] : [];
  });
}

export async function dismissRequest(requestId: string): Promise<boolean> {
  return !!(await q1(`UPDATE membership_requests SET status = 'dismissed' WHERE id = $1::uuid AND status = 'open' RETURNING id`, [requestId]));
}

export async function adminIds(): Promise<string[]> {
  return (await q<{ id: string }>(`SELECT id FROM users WHERE role = 'admin' AND status = 'active'`)).map((r) => r.id);
}
