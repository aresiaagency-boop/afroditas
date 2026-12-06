"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { guard } from "@/lib/auth/guard";
import { PLAN_IDS, PLANS, type PlanId } from "@/lib/billing/plans";
import { q } from "@/lib/db";
import { audit } from "@/lib/repos/admin";
import { adminIds, cancelMembership, dismissRequest, requestMembership, setMembership } from "@/lib/repos/billing";

const uuid = z.uuid();
const planId = z.enum(PLAN_IDS as [PlanId, ...PlanId[]]);

const REQUEST_ERROR = {
  audience: "Ese paquete no es para tu tipo de cuenta.",
  open: "Ya tienes una solicitud abierta. La casa te avisará cuando esté activa.",
  current: "Ese es el paquete que ya tienes.",
} as const;

/** Pedir un paquete. No cobra nada: deja la solicitud para que la casa la active cuando confirme el pago. */
export async function requestPlan(plan: string): Promise<ActionResult> {
  const v = await guard("membership.request", 6, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = planId.safeParse(plan);
  if (!parsed.success) return { ok: false, error: "Ese paquete no existe." };
  const res = await requestMembership(v.id, v.role, parsed.data);
  if (!res.ok) return { ok: false, error: REQUEST_ERROR[res.reason] };
  for (const admin of await adminIds()) {
    await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'membership', 'Solicitud de paquete', $2, '/admin')`, [
      admin, `@${v.alias} pide ${PLANS[parsed.data].name}.`,
    ]);
  }
  await audit(v.id, "membership.request", v.id, { plan: parsed.data });
  revalidatePath("/membresias");
  return { ok: true };
}

/** Administración activa un paquete durante 30 días, o lo retira. Es el único camino mientras no haya procesador de pagos. */
export async function grantPlan(userId: string, plan: string | null): Promise<ActionResult> {
  const v = await guard("membership.manage", 60);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(userId).success) return { ok: false, error: "Usuario no válido." };
  if (plan === null) {
    if (!(await cancelMembership(userId))) return { ok: false, error: "Esa cuenta no tiene ningún paquete activo." };
    await audit(v.id, "membership.cancel", userId);
  } else {
    const parsed = planId.safeParse(plan);
    if (!parsed.success) return { ok: false, error: "Ese paquete no existe." };
    if (!(await setMembership(userId, parsed.data, 30))) return { ok: false, error: "Ese paquete no corresponde a ese tipo de cuenta." };
    await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'membership', 'Tu paquete está activo', $2, '/membresias')`, [
      userId, `${PLANS[parsed.data].name}, durante 30 días.`,
    ]);
    await audit(v.id, "membership.grant", userId, { plan: parsed.data, days: 30 });
  }
  revalidatePath("/admin");
  return { ok: true };
}

export async function dismissPlanRequest(requestId: string): Promise<ActionResult> {
  const v = await guard("membership.manage", 60);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(requestId).success || !(await dismissRequest(requestId))) return { ok: false, error: "Esa solicitud ya no está abierta." };
  await audit(v.id, "membership.request.dismiss", requestId);
  revalidatePath("/admin");
  return { ok: true };
}
