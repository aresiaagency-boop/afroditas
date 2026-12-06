"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { guard, safetyError } from "@/lib/auth/guard";
import { q } from "@/lib/db";
import { audit } from "@/lib/repos/admin";
import {
  acceptRedoor, createProposal, decideProposal, leaveRedoor, redoorAccess, revokeAgreement, setRedsideChoice, setUltravip, signAgreement, withdrawProposal,
} from "@/lib/repos/redoor";
import { cupidAdvise, type CupidAdvice } from "@/lib/redside/cupid";

const uuid = z.uuid();
const alias = z.string().regex(/^[a-z0-9_.]{3,24}$/);
const practiceIds = z.array(z.string().regex(/^[a-z0-9-]{3,40}$/)).min(1, "Elige al menos una práctica.").max(6, "Como mucho seis prácticas por propuesta.");

const notify = (userId: string, title: string, body: string, href: string) =>
  q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'redoor', $2, $3, $4)`, [userId, title, body, href]);

const CLOSED = "El Portal Rojo no está abierto para tu cuenta.";

/* ── Cupido ─────────────────────────────────────────────────── */
const cupidSchema = z.object({
  idea: z.string().trim().min(8, "Cuéntale a Cupido tu idea con una frase, al menos.").max(600, "Resume la idea en 600 caracteres."),
  level: z.coerce.number().int().min(1).max(5),
});

/** Cupido propone; el Amado decide qué usa. No se guarda la idea ni se envía a nadie. */
export async function askCupid(idea: string, level: number): Promise<ActionResult<{ advice: CupidAdvice }>> {
  const v = await guard("cupid.ask", 20);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = cupidSchema.safeParse({ idea, level });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa la idea." };
  const bad = safetyError(parsed.data.idea);
  if (bad) return { ok: false, error: bad };
  const access = await redoorAccess(v.id);
  return { ok: true, advice: cupidAdvise({ idea: parsed.data.idea, level: parsed.data.level, ultravip: !!access?.open }) };
}

/* ── Entrar y salir de El Portal Rojo ───────────────────────────────── */
export async function enterRedoor(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("redoor.enter", 10, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (form.get("adult") !== "on" || form.get("intimate") !== "on" || form.get("rules") !== "on") return { ok: false, error: "Para entrar hay que marcar las tres casillas." };
  const access = await redoorAccess(v.id);
  if (!access) return { ok: false, error: CLOSED };
  if (access.role === "member" && !access.ultravip) return { ok: false, error: "El Portal Rojo es solo para Amados ULTRAVIP." };
  if (access.role === "professional" && !access.ageVerified) return { ok: false, error: "Podrás abrir tu Portal Rojo cuando administración haya verificado tu edad." };
  await acceptRedoor(v.id);
  revalidatePath("/portal-rojo");
  return { ok: true };
}

export async function exitRedoor(): Promise<ActionResult> {
  const v = await guard("redoor.enter", 10, 600);
  if ("error" in v) return { ok: false, error: v.error };
  await leaveRedoor(v.id);
  revalidatePath("/portal-rojo");
  return { ok: true };
}

/* ── Las 33 Redside ─────────────────────────────────────────── */
export async function toggleRedside(practiceId: string, on: boolean): Promise<ActionResult> {
  const v = await guard("redoor.enter", 120);
  if ("error" in v) return { ok: false, error: v.error };
  const access = await redoorAccess(v.id);
  if (!access?.open) return { ok: false, error: CLOSED };
  if (!(await setRedsideChoice(v.id, String(practiceId), !!on))) return { ok: false, error: "Esa práctica no existe." };
  revalidatePath("/portal-rojo");
  return { ok: true };
}

/* ── El Amado propone ───────────────────────────────────────── */
const proposeSchema = z.object({
  to: alias,
  idea: z.string().trim().max(800, "La idea no puede pasar de 800 caracteres."),
  intensity: z.coerce.number().int().min(1).max(5),
  practices: practiceIds,
});

const PROPOSE_ERROR = {
  closed: CLOSED,
  partner: "Solo puedes proponer a una Amante con la que ya tengas match y que tenga su Portal Rojo abierto.",
  practices: "Solo puedes proponer prácticas en las que coincidís los dos.",
  open: "Ya tienes una propuesta abierta con ella. Espera a que responda o retírala.",
  limit: "Has llegado al máximo de propuestas por hoy. Mañana podrás enviar más.",
} as const;

export async function proposeRedoor(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("redoor.propose", 10, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = proposeSchema.safeParse({ to: form.get("to"), idea: form.get("idea") ?? "", intensity: form.get("intensity") ?? 3, practices: form.getAll("practice").map(String) });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa la propuesta." };
  const d = parsed.data;
  const bad = d.idea ? safetyError(d.idea) : null;
  if (bad) return { ok: false, error: bad };
  const res = await createProposal(v.id, d.to, { idea: d.idea, intensity: d.intensity, practiceIds: d.practices });
  if (!res.ok) return { ok: false, error: PROPOSE_ERROR[res.reason] };
  await notify(res.proId, "Tienes una propuesta en El Portal Rojo", `${v.displayName} te propone algo. Tú decides.`, "/portal-rojo");
  revalidatePath("/portal-rojo");
  return { ok: true };
}

export async function withdrawRedoor(proposalId: string): Promise<ActionResult> {
  const v = await guard("redoor.propose", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(proposalId).success || !(await withdrawProposal(v.id, proposalId))) return { ok: false, error: "Esa propuesta ya no está abierta." };
  revalidatePath("/portal-rojo");
  return { ok: true };
}

/* ── La Amante dispone ──────────────────────────────────────── */
const acceptSchema = z.object({
  practices: practiceIds,
  limits: z.string().trim().max(400, "Tus límites no pueden pasar de 400 caracteres."),
  safeWord: z.string().trim().min(2, "Escribe la palabra de seguridad.").max(30, "La palabra de seguridad es corta: 30 caracteres como mucho."),
});

export async function decideRedoor(proposalId: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("redoor.decide", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(proposalId).success) return { ok: false, error: "Propuesta no válida." };
  if (form.get("decision") === "decline") {
    const res = await decideProposal(v.id, proposalId, { accept: false });
    if (!res.ok) return { ok: false, error: "Esa propuesta ya no está abierta." };
    await notify(res.memberId, "Respuesta en El Portal Rojo", `${v.displayName} ha preferido no seguir con tu propuesta.`, "/portal-rojo");
    revalidatePath("/portal-rojo");
    return { ok: true };
  }
  const parsed = acceptSchema.safeParse({ practices: form.getAll("practice").map(String), limits: form.get("limits") ?? "", safeWord: form.get("safeWord") ?? "" });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa tu respuesta." };
  const d = parsed.data;
  const bad = safetyError(`${d.limits} ${d.safeWord}`);
  if (bad) return { ok: false, error: bad };
  const res = await decideProposal(v.id, proposalId, { accept: true, acceptedIds: d.practices, limits: d.limits, safeWord: d.safeWord });
  if (!res.ok || !res.agreementId) return { ok: false, error: "No se pudo aceptar: la propuesta ya no está abierta o él ya no tiene acceso." };
  await notify(res.memberId, "Hay acuerdo en El Portal Rojo", `${v.displayName} ha aceptado. Léelo y fírmalo: sin las dos firmas no vale.`, `/portal-rojo/acuerdo/${res.agreementId}`);
  revalidatePath("/portal-rojo");
  // Aceptada, la propuesta deja de mostrar su formulario: se la lleva directamente al acuerdo que acaba de nacer.
  redirect(`/portal-rojo/acuerdo/${res.agreementId}`);
}

/* ── Acuerdo: firmar y retirar ──────────────────────────────── */
export async function signRedoor(agreementId: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("redoor.enter", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(agreementId).success) return { ok: false, error: "Acuerdo no válido." };
  if (form.get("read") !== "on" || form.get("free") !== "on") return { ok: false, error: "Marca las dos casillas antes de firmar." };
  const access = await redoorAccess(v.id);
  if (!access?.open) return { ok: false, error: CLOSED };
  const res = await signAgreement(agreementId, v.id);
  if (!res.ok) return { ok: false, error: "Este acuerdo ya no se puede firmar." };
  await notify(res.otherId, res.complete ? "Acuerdo firmado por los dos" : "Han firmado el acuerdo", res.complete ? "Ya tiene las dos firmas y su sello." : `${v.displayName} ya ha firmado. Falta tu firma.`, `/portal-rojo/acuerdo/${agreementId}`);
  revalidatePath(`/portal-rojo/acuerdo/${agreementId}`);
  revalidatePath("/portal-rojo");
  return { ok: true };
}

export async function revokeRedoor(agreementId: string): Promise<ActionResult> {
  const v = await guard("redoor.enter", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(agreementId).success) return { ok: false, error: "Acuerdo no válido." };
  const res = await revokeAgreement(agreementId, v.id);
  if (!res.ok) return { ok: false, error: "Este acuerdo ya estaba retirado." };
  await notify(res.otherId, "Acuerdo retirado", `${v.displayName} ha retirado el acuerdo. Desde ahora no vale.`, `/portal-rojo/acuerdo/${agreementId}`);
  revalidatePath(`/portal-rojo/acuerdo/${agreementId}`);
  revalidatePath("/portal-rojo");
  return { ok: true };
}

/* ── Administración: acceso ULTRAVIP ────────────────────────── */
export async function grantUltravip(userId: string, days: number | null): Promise<ActionResult> {
  const v = await guard("ultravip.grant", 60);
  if ("error" in v) return { ok: false, error: v.error };
  const span = days === null ? null : Math.round(Number(days));
  if (!uuid.safeParse(userId).success || (span !== null && (!Number.isFinite(span) || span < 1 || span > 366))) return { ok: false, error: "Datos no válidos." };
  if (!(await setUltravip(userId, span))) return { ok: false, error: "Solo un Amado puede ser ULTRAVIP." };
  await audit(v.id, span === null ? "ultravip.revoke" : "ultravip.grant", userId, span === null ? {} : { days: span });
  revalidatePath("/admin");
  return { ok: true };
}
