"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { guard, safetyError } from "@/lib/auth/guard";
import { formatEuros, PLAN_IDS, type PlanId } from "@/lib/billing/plans";
import { matchTransfers, parseNorma43 } from "@/lib/billing/norma43";
import { q } from "@/lib/db";
import { audit } from "@/lib/repos/admin";
import { createDraft, deleteDraft, issueInvoice, rectifyInvoice, saveBillingProfile, type DraftInput } from "@/lib/repos/invoices";
import { acceptContract, cancelPayment, openPayment, pendingTransfers, revokeMandate, settlePayment, signMandate, type PayMethod, type PaymentIntent } from "@/lib/repos/payments";
import { redsysConfig } from "@/lib/integrations/redsys-config";
import { afterSettled } from "@/lib/billing/after-payment";

const uuid = z.uuid();
const ME = "/pagos";
const ADMIN = "/admin/facturacion";
const first = (e: z.ZodError) => e.issues[0]?.message ?? "Revisa los datos.";
const notify = (userId: string, title: string, body: string, href: string) =>
  q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'billing', $2, $3, $4)`, [userId, title, body, href]);

/* ── Cada persona: sus datos fiscales, su contrato, su domiciliación y sus pagos ── */
const profileSchema = z.object({
  legalName: z.string().trim().min(2, "Escribe tu nombre completo o la razón social.").max(120),
  taxId: z.string().trim().toUpperCase().regex(/^[0-9A-Z-]{0,20}$/, "El NIF solo lleva letras y números."),
  address: z.string().trim().max(200),
  postalCode: z.string().trim().max(12),
  city: z.string().trim().max(80),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "El país va con dos letras: ES, FR, PT…"),
});

export async function saveMyBillingProfile(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("billing.own", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = profileSchema.safeParse({ legalName: form.get("legalName") ?? "", taxId: form.get("taxId") ?? "", address: form.get("address") ?? "", postalCode: form.get("postalCode") ?? "", city: form.get("city") ?? "", country: form.get("country") || "ES" });
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const bad = safetyError(`${parsed.data.legalName} ${parsed.data.address} ${parsed.data.city}`);
  if (bad) return { ok: false, error: bad };
  await saveBillingProfile(v.id, parsed.data);
  revalidatePath(ME);
  return { ok: true };
}

export async function acceptMyContract(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("billing.own", 10, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (form.get("read") !== "on" || form.get("adult") !== "on") return { ok: false, error: "Marca las dos casillas antes de aceptar." };
  if (!(await acceptContract(v.id))) return { ok: false, error: "No se pudo aceptar el contrato con esta cuenta." };
  revalidatePath(ME);
  return { ok: true };
}

const MANDATE_ERROR = {
  iban: "Ese IBAN no es válido. Revisa que no falte ni sobre ningún número.",
  contract: "Antes de la domiciliación tienes que aceptar el contrato: la orden es su anexo.",
  exists: "Ya tienes una orden de domiciliación. Revócala antes de firmar otra.",
  account: "Esta cuenta no puede firmar una orden de domiciliación.",
} as const;

export async function signMyMandate(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("billing.own", 6, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z.object({ holder: z.string().trim().min(2, "Escribe el titular de la cuenta.").max(120), iban: z.string().trim().min(15, "Escribe el IBAN completo.").max(42) }).safeParse({ holder: form.get("holder") ?? "", iban: form.get("iban") ?? "" });
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  if (form.get("authorize") !== "on") return { ok: false, error: "Para firmar tienes que marcar que autorizas los adeudos." };
  const bad = safetyError(parsed.data.holder);
  if (bad) return { ok: false, error: bad };
  const res = await signMandate(v.id, parsed.data);
  if (!res.ok) return { ok: false, error: MANDATE_ERROR[res.reason] };
  revalidatePath(ME);
  return { ok: true };
}

export async function revokeMyMandate(): Promise<ActionResult> {
  const v = await guard("billing.own", 6, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!(await revokeMandate(v.id))) return { ok: false, error: "No tienes ninguna orden de domiciliación viva." };
  revalidatePath(ME);
  return { ok: true };
}

/** Abre el cobro de algo que la persona debe. El importe lo pone el servidor. */
export async function startPayment(target: { purpose: "paquete"; planId: string } | { purpose: "plan"; orderId: string }, method: PayMethod): Promise<ActionResult<{ payment: PaymentIntent }>> {
  const v = await guard("billing.own", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const ok = target.purpose === "paquete" ? PLAN_IDS.includes(target.planId as PlanId) : uuid.safeParse(target.orderId).success;
  if (!ok || !["transferencia", "bizum", "tarjeta"].includes(method)) return { ok: false, error: "Pago no válido." };
  if (method !== "transferencia" && !redsysConfig()) return { ok: false, error: "El pago con tarjeta y Bizum todavía no está activo. Usa la transferencia." };
  const payment = await openPayment(v.id, target, method);
  if (!payment) return { ok: false, error: "Eso ya no está pendiente de pago." };
  revalidatePath(ME);
  return { ok: true, payment };
}

export async function cancelMyPayment(code: string): Promise<ActionResult> {
  const v = await guard("billing.own", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!/^[0-9]{4}[0-9A-Z]{8}$/.test(code) || !(await cancelPayment(v.id, code))) return { ok: false, error: "Ese pago ya no está abierto." };
  revalidatePath(ME);
  return { ok: true };
}

/* ── Dirección ──────────────────────────────────────────────── */
const euros = z.string().trim().regex(/^\d{1,7}([.,]\d{1,2})?$/, "Escribe el importe en euros, por ejemplo 120 o 120,50.").transform((v) => Math.round(Number(v.replace(",", ".")) * 100));
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la fecha de la operación.");
const alias = z.string().trim().toLowerCase().regex(/^[a-z0-9_.]{3,24}$/, "Escribe el alias de la persona, sin @.");

const DRAFT_ERROR = {
  customer: "No existe ninguna cuenta con ese alias.",
  plan: "Ese paquete no corresponde a esa persona, o el mes no es válido.",
  order: "Ese pedido no está cobrado.",
  duplicate: "Eso ya tiene factura. Si hay que corregirla, emite una rectificativa.",
  amount: "El importe no es válido.",
} as const;

export async function prepareInvoice(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("billing.manage", 60, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const source = String(form.get("source") ?? "");
  const date = day.safeParse(form.get("operationDate"));
  if (!date.success) return { ok: false, error: first(date.error) };
  let input: DraftInput;
  if (source === "plan") {
    const id = uuid.safeParse(form.get("orderId"));
    if (!id.success) return { ok: false, error: "Elige el pedido." };
    input = { source: "plan", orderId: id.data };
  } else if (source === "paquete") {
    const p = z.object({ alias, planId: z.enum(PLAN_IDS as [PlanId, ...PlanId[]]), period: z.string().regex(/^\d{4}-\d{2}$/, "Elige el mes.") }).safeParse({ alias: form.get("alias") ?? "", planId: form.get("planId"), period: form.get("period") ?? "" });
    if (!p.success) return { ok: false, error: first(p.error) };
    input = { source: "paquete", ...p.data };
  } else {
    const p = z.object({ alias, concept: z.string().trim().min(4, "Escribe el concepto.").max(200), base: euros }).safeParse({ alias: form.get("alias") ?? "", concept: form.get("concept") ?? "", base: form.get("base") ?? "" });
    if (!p.success) return { ok: false, error: first(p.error) };
    const bad = safetyError(p.data.concept);
    if (bad) return { ok: false, error: bad };
    input = { source: "libre", alias: p.data.alias, concept: p.data.concept, baseCents: p.data.base };
  }
  const res = await createDraft(v.id, input, date.data, { method: String(form.get("paymentMethod") ?? "").slice(0, 40), ref: String(form.get("paymentRef") ?? "").slice(0, 120) });
  if (!res.ok) return { ok: false, error: DRAFT_ERROR[res.reason] };
  await audit(v.id, "invoice.draft", `invoice:${res.id}`, { source });
  revalidatePath(ADMIN);
  return { ok: true };
}

const ISSUE_ERROR = {
  missing: "Ese borrador ya no existe o ya está emitido.",
  issuer: "Faltan los datos fiscales de la sociedad. Se ponen en las variables del servidor.",
  customer: "Supera los 400 € y la persona no ha dado su nombre, NIF y domicilio: no puede ser simplificada. Pídele que complete sus datos de facturación.",
  already: "Esa factura ya tiene una rectificativa.",
} as const;

export async function issueDraft(invoiceId: string): Promise<ActionResult> {
  const v = await guard("billing.manage", 60, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(invoiceId).success) return { ok: false, error: ISSUE_ERROR.missing };
  const res = await issueInvoice(invoiceId);
  if (!res.ok) return { ok: false, error: ISSUE_ERROR[res.reason] };
  await audit(v.id, "invoice.issued", `invoice:${invoiceId}`, { code: res.code });
  const owner = (await q<{ user_id: string | null }>(`SELECT user_id FROM invoices WHERE id = $1::uuid`, [invoiceId]))[0]?.user_id;
  if (owner) await notify(owner, "Tienes una factura nueva", `Factura ${res.code}. Puedes verla e imprimirla en Pagos y facturas.`, `/facturas/${invoiceId}`);
  revalidatePath(ADMIN);
  return { ok: true };
}

export async function removeDraft(invoiceId: string): Promise<ActionResult> {
  const v = await guard("billing.manage", 60, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(invoiceId).success || !(await deleteDraft(invoiceId))) return { ok: false, error: "Solo se borra un borrador. Una factura emitida se corrige con una rectificativa." };
  await audit(v.id, "invoice.draft.deleted", `invoice:${invoiceId}`);
  revalidatePath(ADMIN);
  return { ok: true };
}

export async function rectify(invoiceId: string, reason: string): Promise<ActionResult> {
  const v = await guard("billing.manage", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const r = z.string().trim().min(6, "Escribe el motivo de la rectificación.").max(300).safeParse(reason);
  if (!uuid.safeParse(invoiceId).success || !r.success) return { ok: false, error: "Escribe el motivo de la rectificación." };
  const res = await rectifyInvoice(v.id, invoiceId, r.data);
  if (!res.ok) return { ok: false, error: ISSUE_ERROR[res.reason] };
  await audit(v.id, "invoice.rectified", `invoice:${invoiceId}`, { code: res.code, reason: r.data });
  revalidatePath(ADMIN);
  return { ok: true };
}

/** Dirección da un cobro por recibido, a mano, con la referencia del movimiento. */
export async function markPaymentReceived(code: string, reference: string): Promise<ActionResult> {
  const v = await guard("billing.manage", 60, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const ref = z.string().trim().min(3).max(120).safeParse(reference);
  if (!/^[0-9]{4}[0-9A-Z]{8}$/.test(code) || !ref.success) return { ok: false, error: "Escribe la referencia del movimiento en el banco." };
  const res = await settlePayment(code, "manual", ref.data);
  if (!res.ok) return { ok: false, error: res.reason === "stale" ? "El cobro se ha apuntado, pero el pedido ya no lo esperaba: hay que devolver el dinero." : "Ese cobro ya no está pendiente." };
  await audit(v.id, "payment.settled", `payment:${code}`, { via: "manual", reference: ref.data });
  await afterSettled(res, code, "manual", v.id);
  revalidatePath(ADMIN);
  return { ok: true };
}

/** Lee un extracto Q43 y da por cobradas las transferencias cuya referencia e importe cuadran. Lo demás no se toca. */
export async function reconcileStatement(_prev: ActionResult<{ summary: string }> | null, form: FormData): Promise<ActionResult<{ summary: string }>> {
  const v = await guard("billing.manage", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const file = form.get("statement");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Elige el fichero del extracto (Q43) que descargaste del banco." };
  if (file.size > 2_000_000) return { ok: false, error: "El fichero pesa demasiado para ser un extracto. Revisa que sea el Q43." };
  const parsed = parseNorma43(await file.text());
  if (parsed.entries.length === 0) return { ok: false, error: "No he encontrado ningún abono en ese fichero. ¿Es un extracto en formato Cuaderno 43?" };
  const { matched, wrongAmount } = matchTransfers(parsed.entries, await pendingTransfers());
  let done = 0;
  for (const m of matched) {
    const res = await settlePayment(m.code, "extracto", `Q43 ${m.entry.date}`, m.entry.amountCents);
    if (!res.ok) continue;
    done++;
    await afterSettled(res, m.code, "extracto", v.id);
  }
  await audit(v.id, "payment.reconciled", "statement:q43", { entries: parsed.entries.length, settled: done, wrongAmount: wrongAmount.map((w) => w.code) });
  revalidatePath(ADMIN);
  const wrong = wrongAmount.length ? ` ${wrongAmount.length} con la referencia correcta pero otro importe (${wrongAmount.map((w) => `${w.code}: ${formatEuros(w.entry.amountCents)}`).join("; ")}): revísalos a mano.` : "";
  return { ok: true, summary: `${parsed.entries.length} abonos leídos. ${done} cobros casados y aplicados.${wrong}` };
}
