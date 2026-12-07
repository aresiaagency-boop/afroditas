"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { guard, safetyError } from "@/lib/auth/guard";
import { dropPass, hasPass } from "@/lib/auth/portal-pass";
import type { PersonPermission } from "@/lib/auth/guard";
import type { Viewer } from "@/lib/auth/session";
import { formatEuros } from "@/lib/billing/plans";
import { inPersonError } from "@/lib/finance/inperson";
import { MAX_PRICE_CENTS, MIN_PRICE_CENTS, PLAN_KIND_IDS } from "@/lib/finance/services";
import { EXPENSE_CATEGORY_IDS } from "@/lib/finance/settlement";
import { audit } from "@/lib/repos/admin";
import {
  addExpense, adminCancelOrder, adminConfirmPayment, adminDeleteOffer, adminEditOrderAmount, adminRefundOrder, adminSetOfferStatus, adminUpdateOffer,
  cancelOrderByMember, cancelOrderByPro, confirmOrderByMember, decideOrder, deleteExpense, deleteSettlement, deliverOrder, notifyFinance, paySettlement,
  publishOffer, requestOrder, retireOffer, setGoal, setOfferStatus, updateOffer, voidSettlement,
} from "@/lib/repos/finance";

const uuid = z.uuid();
const HOME = "/studio/finanzas";
const ADMIN = "/admin/finanzas";
const PLANES = "/planes";

/** «149», «149,50» o «149.50» → céntimos. Nada de exponentes ni de símbolos. */
const euros = z
  .string()
  .trim()
  .regex(/^\d{1,5}([.,]\d{1,2})?$/, "Escribe el importe en euros, por ejemplo 120 o 120,50.")
  .transform((v) => Math.round(Number(v.replace(",", ".")) * 100));
const price = euros.refine((c) => c >= MIN_PRICE_CENTS && c <= MAX_PRICE_CENTS, `El precio va de ${formatEuros(MIN_PRICE_CENTS)} a ${formatEuros(MAX_PRICE_CENTS)}, sin IVA.`);
const offerSchema = z.object({
  title: z.string().trim().min(3, "Ponle un título de al menos 3 letras.").max(80, "El título no puede pasar de 80 caracteres."),
  description: z.string().trim().max(400, "La descripción no puede pasar de 400 caracteres."),
  price,
});
const reference = z.string().trim().min(3, "Escribe la referencia del pago.").max(120);
const first = (e: z.ZodError) => e.issues[0]?.message ?? "Revisa los datos.";

/** Un texto de ella o de él para un plan: ni lo que corta el filtro de la casa ni nada que hable de verse en persona. */
const textError = (text: string) => safetyError(text) ?? inPersonError(text);

/** Las acciones del panel de la Amante piden, además del permiso, el pase de «Tus Finanzas». */
async function finance(permission: PersonPermission, limit = 30, windowSeconds = 600): Promise<Viewer | { error: string }> {
  const v = await guard(permission, limit, windowSeconds);
  if ("error" in v) return v;
  if (!(await hasPass("finanzas", v.id))) return { error: "Vuelve a entrar en Tus Finanzas: tu pase ha caducado." };
  return v;
}

export async function leaveFinance(): Promise<void> {
  await dropPass("finanzas");
  redirect("/studio");
}

/* ── La Amante: sus planes ──────────────────────────────────── */
const PUBLISH_ERROR = {
  unverified: "Podrás ofrecer planes cuando administración haya verificado tu edad.",
  kind: "Ese tipo de plan no existe.",
  price: "El precio no es válido.",
  exists: "Ya ofreces ese tipo de plan. Edítalo o retíralo antes de crear otro igual.",
} as const;

export async function publishPlan(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await finance("plan.offer", 20);
  if ("error" in v) return { ok: false, error: v.error };
  const kind = z.enum(PLAN_KIND_IDS as [string, ...string[]]).safeParse(form.get("kind"));
  const parsed = offerSchema.safeParse({ title: form.get("title") ?? "", description: form.get("description") ?? "", price: form.get("price") ?? "" });
  if (!kind.success) return { ok: false, error: PUBLISH_ERROR.kind };
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const bad = textError(`${parsed.data.title} ${parsed.data.description}`);
  if (bad) return { ok: false, error: bad };
  const res = await publishOffer(v.id, kind.data, { title: parsed.data.title, description: parsed.data.description, priceCents: parsed.data.price });
  if (!res.ok) return { ok: false, error: PUBLISH_ERROR[res.reason] };
  revalidatePath(HOME);
  return { ok: true };
}

export async function updatePlan(offerId: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await finance("plan.offer", 30);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = offerSchema.safeParse({ title: form.get("title") ?? "", description: form.get("description") ?? "", price: form.get("price") ?? "" });
  if (!uuid.safeParse(offerId).success) return { ok: false, error: "Plan no válido." };
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const bad = textError(`${parsed.data.title} ${parsed.data.description}`);
  if (bad) return { ok: false, error: bad };
  if (!(await updateOffer(v.id, offerId, { title: parsed.data.title, description: parsed.data.description, priceCents: parsed.data.price }))) return { ok: false, error: "Ese plan ya no es tuyo o está retirado." };
  revalidatePath(HOME);
  return { ok: true };
}

export async function togglePlan(offerId: string, status: "active" | "paused"): Promise<ActionResult> {
  const v = await finance("plan.offer", 30);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(offerId).success || (status !== "active" && status !== "paused")) return { ok: false, error: "Plan no válido." };
  if (!(await setOfferStatus(v.id, offerId, status))) return { ok: false, error: "No se pudo cambiar. Para reanudar un plan necesitas la edad verificada." };
  revalidatePath(HOME);
  return { ok: true };
}

export async function retirePlan(offerId: string): Promise<ActionResult> {
  const v = await finance("plan.offer", 20);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(offerId).success) return { ok: false, error: "Plan no válido." };
  const res = await retireOffer(v.id, offerId);
  if (!res.ok) return { ok: false, error: "Ese plan ya estaba retirado." };
  for (const c of res.cancelled) await notifyFinance(c.memberId, "Un plan que pediste ya no se ofrece", `«${c.title}». Tu pedido se ha cerrado sin coste.`, PLANES);
  revalidatePath(HOME);
  return { ok: true };
}

/* ── La Amante: sus pedidos ─────────────────────────────────── */
export async function answerOrder(orderId: string, accept: boolean): Promise<ActionResult> {
  const v = await finance("plan.offer", 40);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(orderId).success) return { ok: false, error: "Pedido no válido." };
  const res = await decideOrder(v.id, orderId, !!accept);
  if (!res.ok) return { ok: false, error: "Ese pedido ya no espera tu respuesta." };
  await notifyFinance(res.memberId, accept ? "Ha aceptado tu pedido" : "Esta vez no", accept ? `«${res.title}». La casa te dirá cómo pagarlo; hasta entonces no se entrega.` : `${v.displayName} ha preferido no hacer «${res.title}».`, PLANES);
  revalidatePath(HOME);
  return { ok: true };
}

export async function deliverPlan(orderId: string): Promise<ActionResult> {
  const v = await finance("plan.offer", 40);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(orderId).success) return { ok: false, error: "Pedido no válido." };
  const res = await deliverOrder(v.id, orderId);
  if (!res.ok) return { ok: false, error: "Solo se entrega un pedido cuyo cobro ya ha confirmado la casa." };
  await notifyFinance(res.memberId, "Tu pedido está entregado", `«${res.title}». Confirma que lo has recibido.`, PLANES);
  revalidatePath(HOME);
  return { ok: true };
}

export async function cancelOrderAsPro(orderId: string): Promise<ActionResult> {
  const v = await finance("plan.offer", 20);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(orderId).success) return { ok: false, error: "Pedido no válido." };
  const res = await cancelOrderByPro(v.id, orderId);
  if (!res.ok) return { ok: false, error: "Ese pedido ya no se puede cancelar." };
  await notifyFinance(res.memberId, "Pedido cancelado", `${v.displayName} ha cancelado «${res.title}».${res.wasPaid ? " La casa te devolverá lo pagado." : ""}`, PLANES);
  revalidatePath(HOME);
  return { ok: true };
}

/* ── La Amante: gastos y objetivo (solo suyos) ──────────────── */
export async function addMyExpense(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await finance("finance.own", 60);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z
    .object({
      concept: z.string().trim().min(2, "Escribe en qué lo gastaste.").max(120),
      category: z.enum(EXPENSE_CATEGORY_IDS),
      amount: euros.refine((c) => c >= 1, "El importe tiene que ser mayor que cero."),
      spentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la fecha del gasto."),
    })
    .safeParse({ concept: form.get("concept") ?? "", category: form.get("category"), amount: form.get("amount") ?? "", spentOn: form.get("spentOn") ?? "" });
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const bad = safetyError(parsed.data.concept);
  if (bad) return { ok: false, error: bad };
  if (!(await addExpense(v.id, { concept: parsed.data.concept, category: parsed.data.category, amountCents: parsed.data.amount, spentOn: parsed.data.spentOn }))) return { ok: false, error: "No se pudo apuntar: revisa la fecha." };
  revalidatePath(HOME);
  return { ok: true };
}

export async function removeMyExpense(expenseId: string): Promise<ActionResult> {
  const v = await finance("finance.own", 60);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(expenseId).success || !(await deleteExpense(v.id, expenseId))) return { ok: false, error: "Ese gasto ya no existe." };
  revalidatePath(HOME);
  return { ok: true };
}

export async function saveMyGoal(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await finance("finance.own", 20);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = euros.refine((c) => c >= 100, "El objetivo tiene que ser de al menos 1 €.").safeParse(String(form.get("goal") ?? ""));
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  if (!(await setGoal(v.id, parsed.data))) return { ok: false, error: "No se pudo guardar el objetivo." };
  revalidatePath(HOME);
  return { ok: true };
}

/* ── El Amado: pide, cancela y confirma ─────────────────────── */
const REQUEST_ERROR = {
  offer: "Ese plan ya no se ofrece.",
  match: "Para pedir un plan hace falta match con ella: así tenéis la conversación donde se entrega.",
  open: "Ya tienes un pedido abierto de este tipo con ella.",
  limit: "Has llegado al máximo de pedidos por hoy.",
  recent: "Ella dijo que no hace poco. Deja pasar unos días antes de volver a pedirlo.",
} as const;

export async function orderPlan(offerId: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("plan.order", 12, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const note = z.string().trim().max(500, "La nota no puede pasar de 500 caracteres.").safeParse(form.get("note") ?? "");
  if (!uuid.safeParse(offerId).success) return { ok: false, error: REQUEST_ERROR.offer };
  if (!note.success) return { ok: false, error: first(note.error) };
  const bad = note.data ? textError(note.data) : null;
  if (bad) return { ok: false, error: bad };
  const res = await requestOrder(v.id, offerId, note.data);
  if (!res.ok) return { ok: false, error: REQUEST_ERROR[res.reason] };
  await notifyFinance(res.proId, "Te han pedido un plan", `${v.displayName} pide «${res.title}». Tú decides si lo aceptas.`, HOME);
  revalidatePath(PLANES);
  return { ok: true };
}

export async function cancelMyOrder(orderId: string): Promise<ActionResult> {
  const v = await guard("plan.order", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(orderId).success) return { ok: false, error: "Pedido no válido." };
  const res = await cancelOrderByMember(v.id, orderId);
  if (!res.ok) return { ok: false, error: "Solo puedes cancelar un pedido que aún no has pagado." };
  await notifyFinance(res.proId, "Pedido cancelado", `${v.displayName} ha cancelado «${res.title}».`, HOME);
  revalidatePath(PLANES);
  return { ok: true };
}

export async function confirmReceived(orderId: string): Promise<ActionResult> {
  const v = await guard("plan.order", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(orderId).success) return { ok: false, error: "Pedido no válido." };
  const res = await confirmOrderByMember(v.id, orderId);
  if (!res.ok) return { ok: false, error: "Ese pedido no está pendiente de tu confirmación." };
  await notifyFinance(res.proId, "Entrega confirmada", `${v.displayName} confirma que recibió «${res.title}». Tu parte entra en plazo de espera.`, HOME);
  revalidatePath(PLANES);
  return { ok: true };
}

/* ── Dirección: control completo e inmediato, con apunte en auditoría ── */
type AdminJob = (admin: Viewer) => Promise<ActionResult>;
async function director(job: AdminJob): Promise<ActionResult> {
  const v = await guard("finance.manage", 120, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const res = await job(v);
  if (res.ok) revalidatePath(ADMIN);
  return res;
}

export async function confirmOrderPayment(orderId: string, ref: string): Promise<ActionResult> {
  return director(async (v) => {
    const r = reference.safeParse(ref);
    if (!uuid.safeParse(orderId).success || !r.success) return { ok: false, error: "Escribe la referencia del cobro." };
    const res = await adminConfirmPayment(orderId, r.data);
    if (!res.ok) return { ok: false, error: "Solo se confirma el cobro de un pedido que ella ya aceptó." };
    await audit(v.id, "finance.order.paid", `pleasure_order:${orderId}`, { reference: r.data });
    await notifyFinance(res.proId, "Cobro confirmado", `La casa ha cobrado «${res.title}». Ya puedes entregarlo.`, HOME);
    await notifyFinance(res.memberId, "Pago recibido", `«${res.title}» está pagado. Ella lo prepara.`, PLANES);
    return { ok: true };
  });
}

export async function cancelOrderAsAdmin(orderId: string, note: string): Promise<ActionResult> {
  return director(async (v) => {
    const n = z.string().trim().min(4, "Escribe el motivo: lo van a leer los dos.").max(200).safeParse(note);
    if (!uuid.safeParse(orderId).success || !n.success) return { ok: false, error: "Escribe el motivo: lo van a leer los dos." };
    const res = await adminCancelOrder(orderId, n.data);
    if (!res.ok) return { ok: false, error: "Ese pedido ya estaba cerrado." };
    await audit(v.id, "finance.order.cancelled", `pleasure_order:${orderId}`, { note: n.data, wasPaid: res.wasPaid });
    await notifyFinance(res.proId, "Dirección ha cancelado un pedido", `«${res.title}»: ${n.data}`, HOME);
    await notifyFinance(res.memberId, "Dirección ha cancelado tu pedido", `«${res.title}»: ${n.data}${res.wasPaid ? " Se te devolverá lo pagado." : ""}`, PLANES);
    return { ok: true };
  });
}

export async function refundOrder(orderId: string, ref: string): Promise<ActionResult> {
  return director(async (v) => {
    const r = reference.safeParse(ref);
    if (!uuid.safeParse(orderId).success || !r.success) return { ok: false, error: "Escribe la referencia de la devolución." };
    const res = await adminRefundOrder(orderId, r.data);
    if (!res.ok) return { ok: false, error: res.reason === "settled" ? "Ese pedido ya se pagó a la Amante: no se puede reembolsar desde aquí." : "Ese pedido no está cobrado." };
    await audit(v.id, "finance.order.refunded", `pleasure_order:${orderId}`, { reference: r.data });
    await notifyFinance(res.proId, "Pedido reembolsado", `«${res.title}» se ha devuelto al Amado.`, HOME);
    await notifyFinance(res.memberId, "Te hemos devuelto el dinero", `«${res.title}». Referencia: ${r.data}.`, PLANES);
    return { ok: true };
  });
}

export async function editOrderAmount(orderId: string, amount: string): Promise<ActionResult> {
  return director(async (v) => {
    const p = price.safeParse(amount);
    if (!uuid.safeParse(orderId).success || !p.success) return { ok: false, error: p.success ? "Pedido no válido." : first(p.error) };
    const res = await adminEditOrderAmount(orderId, p.data);
    if (!res.ok) return { ok: false, error: "Solo se cambia el importe de un pedido que aún no se ha cobrado." };
    await audit(v.id, "finance.order.amount", `pleasure_order:${orderId}`, { baseCents: p.data });
    await notifyFinance(res.proId, "Dirección ha cambiado un importe", `«${res.title}» pasa a ${formatEuros(p.data)} sin IVA.`, HOME);
    await notifyFinance(res.memberId, "Ha cambiado el importe de tu pedido", `«${res.title}» pasa a ${formatEuros(p.data)} más IVA.`, PLANES);
    return { ok: true };
  });
}

export async function setPlanStatusAsAdmin(offerId: string, status: "active" | "paused"): Promise<ActionResult> {
  return director(async (v) => {
    if (!uuid.safeParse(offerId).success || (status !== "active" && status !== "paused")) return { ok: false, error: "Plan no válido." };
    const res = await adminSetOfferStatus(offerId, status);
    if (!res.ok) return { ok: false, error: "Ese plan ya estaba así, o ella ya no puede ofrecerlo." };
    await audit(v.id, `finance.offer.${status}`, `pleasure_plan:${offerId}`);
    await notifyFinance(res.proId, status === "paused" ? "Dirección ha pausado un plan tuyo" : "Dirección ha reanudado un plan tuyo", `«${res.title}».`, HOME);
    return { ok: true };
  });
}

export async function editPlanAsAdmin(offerId: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  return director(async (v) => {
    const parsed = offerSchema.safeParse({ title: form.get("title") ?? "", description: form.get("description") ?? "", price: form.get("price") ?? "" });
    if (!uuid.safeParse(offerId).success) return { ok: false, error: "Plan no válido." };
    if (!parsed.success) return { ok: false, error: first(parsed.error) };
    const bad = textError(`${parsed.data.title} ${parsed.data.description}`);
    if (bad) return { ok: false, error: bad };
    const res = await adminUpdateOffer(offerId, { title: parsed.data.title, description: parsed.data.description, priceCents: parsed.data.price });
    if (!res.ok) return { ok: false, error: "Ese plan ya no existe." };
    await audit(v.id, "finance.offer.edited", `pleasure_plan:${offerId}`, { priceCents: parsed.data.price });
    await notifyFinance(res.proId, "Dirección ha editado un plan tuyo", `«${res.title}». Revísalo en Tus Finanzas.`, HOME);
    return { ok: true };
  });
}

export async function deletePlanAsAdmin(offerId: string): Promise<ActionResult> {
  return director(async (v) => {
    if (!uuid.safeParse(offerId).success) return { ok: false, error: "Plan no válido." };
    const res = await adminDeleteOffer(offerId);
    if (!res.ok) return { ok: false, error: res.reason === "busy" ? "Ese plan tiene pedidos cobrados sin entregar. Ciérralos antes de borrarlo." : "Ese plan ya no existe." };
    await audit(v.id, "finance.offer.deleted", `pleasure_plan:${offerId}`, { title: res.title });
    await notifyFinance(res.proId, "Dirección ha borrado un plan tuyo", `«${res.title}».`, HOME);
    for (const c of res.cancelled) await notifyFinance(c.memberId, "Un plan que pediste ya no se ofrece", `«${c.title}». Tu pedido se ha cerrado sin coste.`, PLANES);
    return { ok: true };
  });
}

export async function paySettlementAsAdmin(settlementId: string, ref: string): Promise<ActionResult> {
  return director(async (v) => {
    const r = reference.safeParse(ref);
    if (!uuid.safeParse(settlementId).success || !r.success) return { ok: false, error: "Escribe la referencia del pago." };
    const res = await paySettlement(settlementId, r.data);
    if (!res.ok) return { ok: false, error: res.reason === "early" ? "Todavía está en plazo de espera." : res.reason === "tampered" ? "El registro no coincide con su huella: no se paga hasta revisarlo." : "Esa liquidación ya no está pendiente." };
    await audit(v.id, "finance.settlement.paid", `pleasure_settlement:${settlementId}`, { reference: r.data, netCents: res.netCents });
    await notifyFinance(res.proId, "Te han pagado", `${formatEuros(res.netCents)}. Referencia: ${r.data}.`, HOME);
    return { ok: true };
  });
}

export async function voidSettlementAsAdmin(settlementId: string, reason: string): Promise<ActionResult> {
  return director(async (v) => {
    const n = z.string().trim().min(4, "Escribe el motivo: ella lo va a leer.").max(200).safeParse(reason);
    if (!uuid.safeParse(settlementId).success || !n.success) return { ok: false, error: "Escribe el motivo: ella lo va a leer." };
    const res = await voidSettlement(settlementId, n.data);
    if (!res.ok) return { ok: false, error: "Solo se anula una liquidación que aún no se ha pagado." };
    await audit(v.id, "finance.settlement.void", `pleasure_settlement:${settlementId}`, { reason: n.data, netCents: res.netCents });
    await notifyFinance(res.proId, "Dirección ha anulado una liquidación", `${formatEuros(res.netCents)}: ${n.data}`, HOME);
    return { ok: true };
  });
}

export async function deleteSettlementAsAdmin(settlementId: string): Promise<ActionResult> {
  return director(async (v) => {
    if (!uuid.safeParse(settlementId).success) return { ok: false, error: "Liquidación no válida." };
    const res = await deleteSettlement(settlementId);
    if (!res.ok) return { ok: false, error: "Una liquidación pagada no se borra: es el justificante de un pago ya hecho." };
    await audit(v.id, "finance.settlement.deleted", `pleasure_settlement:${settlementId}`, res.facts);
    await notifyFinance(res.proId, "Dirección ha borrado una liquidación", `${formatEuros(res.netCents)} salen de tu libro.`, HOME);
    return { ok: true };
  });
}
