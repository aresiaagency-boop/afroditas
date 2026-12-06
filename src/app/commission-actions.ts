"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { guard, safetyError } from "@/lib/auth/guard";
import { formatEuros, PLANS, type PlanId } from "@/lib/billing/plans";
import { q } from "@/lib/db";
import { audit } from "@/lib/repos/admin";
import { answerReferral, createReferral, payCommission } from "@/lib/repos/commissions";

const uuid = z.uuid();
const alias = z.string().regex(/^[a-z0-9_.]{3,24}$/);

const notify = (userId: string, title: string, body: string, href: string) =>
  q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'commission', $2, $3, $4)`, [userId, title, body, href]);

const REFER_ERROR = {
  plan: "Ese paquete no se puede recomendar.",
  match: "Solo puedes recomendar a un Amado con el que ya tengas match.",
  open: "Ya le has recomendado ese paquete. Espera a que responda.",
  has: "Ya tiene ese paquete o uno superior.",
  limit: "Has llegado al máximo de recomendaciones por hoy.",
  recent: "Te dijo que no hace poco. Podrás volver a recomendárselo dentro de un mes.",
} as const;

/** La Amante recomienda un paquete a un Amado con match. Él decide si confirma que fue ella. */
export async function recommendPlan(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("referral.create", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const to = alias.safeParse(form.get("to"));
  const plan = String(form.get("plan") ?? "");
  if (!to.success) return { ok: false, error: "Elige a quién se lo recomiendas." };
  const res = await createReferral(v.id, to.data, plan);
  if (!res.ok) return { ok: false, error: REFER_ERROR[res.reason] };
  await notify(res.memberId, "Te recomiendan un paquete", `${v.displayName} te recomienda ${PLANS[plan as PlanId].name}. Si fue ella, confírmalo en Membresías.`, "/membresias");
  revalidatePath("/studio/comisiones");
  return { ok: true };
}

/** El Amado confirma o niega que se lo recomendó ella. Sin su «sí» no hay comisión. */
export async function answerRecommendation(referralId: string, confirm: boolean): Promise<ActionResult> {
  const v = await guard("referral.answer", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(referralId).success) return { ok: false, error: "Recomendación no válida." };
  const res = await answerReferral(v.id, referralId, !!confirm);
  if (!res.ok) return { ok: false, error: "Esa recomendación ya no está abierta, o ya confirmaste otra para ese paquete." };
  if (confirm) await notify(res.proId, "Han confirmado tu recomendación", `${v.displayName} confirma que se lo recomendaste tú. Si activa el paquete, tendrás tu comisión.`, "/studio/comisiones");
  revalidatePath("/membresias");
  return { ok: true };
}

/** Administración paga una comisión comprobada y con el plazo cumplido, y apunta la referencia del pago. */
export async function markCommissionPaid(commissionId: string, reference: string): Promise<ActionResult> {
  const v = await guard("commission.pay", 60);
  if ("error" in v) return { ok: false, error: v.error };
  const ref = String(reference ?? "").trim().slice(0, 120);
  if (!uuid.safeParse(commissionId).success || ref.length < 3) return { ok: false, error: "Escribe la referencia del pago (por ejemplo, la de la transferencia)." };
  const bad = safetyError(ref);
  if (bad) return { ok: false, error: bad };
  const res = await payCommission(commissionId, ref);
  if (!res.ok) {
    const why = { missing: "Esa comisión ya no está pendiente.", early: "Todavía no ha pasado el plazo de espera.", tampered: "El registro no coincide con su huella: no se paga hasta revisarlo." } as const;
    return { ok: false, error: why[res.reason] };
  }
  await notify(res.proId, "Comisión pagada", `${formatEuros(res.amountCents)} · referencia ${ref}.`, "/studio/comisiones");
  await audit(v.id, "commission.pay", commissionId, { amountCents: res.amountCents });
  revalidatePath("/admin");
  return { ok: true };
}
