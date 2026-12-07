"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { guard, safetyError } from "@/lib/auth/guard";
import { q } from "@/lib/db";
import { emitEvent } from "@/lib/events";
import { audit } from "@/lib/repos/admin";
import { adminIds } from "@/lib/repos/billing";
import {
  affiliateTemple, announcePresence, createHelpRequest, createTemple, createTempleEvent, deleteTempleEvent, handleHelpRequest, removePresence,
  reviewTemple, setReceptionCode, stampPassport, suspendTemple, templeAccess, updateTemple, type TempleFields,
} from "@/lib/repos/temples";
import { giveConformity } from "@/lib/repos/trust";
import { screenText } from "@/lib/security/safety";
import { EVENT_RANKS, madridLocalToIso, MAX_LIVE_PRESENCES, MAX_PRESENCE_AHEAD_DAYS, MAX_PRESENCE_DAYS, type EventRank } from "@/lib/temples/network";

const uuid = z.uuid();
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).min(3).max(48);
const CLOSED = "La red de Templos se abre con el paquete Ultra o superior.";

/* ── «Estoy en…»: la presencia la anuncia y la quita la propia Amante ── */
const PRESENCE_ERROR = {
  format: "Indica desde qué día y hasta qué día.",
  order: "La fecha de salida no puede ser anterior a la de llegada.",
  past: "Esas fechas ya han pasado.",
  long: `Una presencia dura como mucho ${MAX_PRESENCE_DAYS} días. Si sigues allí, anúnciala de nuevo.`,
  far: `Se puede anunciar con ${MAX_PRESENCE_AHEAD_DAYS} días de antelación como mucho.`,
  unverified: "Podrás anunciar dónde estás cuando administración haya verificado tu edad.",
  temple: "Ese Templo no está en la red.",
  overlap: "Ya has anunciado que estás en otro sitio esos días. Quita esa presencia o cambia las fechas.",
  limit: `Puedes tener anunciadas ${MAX_LIVE_PRESENCES} presencias a la vez.`,
} as const;

/**
 * La presencia se crea siempre para quien tiene la sesión (`v.id`). El formulario no lleva, ni esta acción lee,
 * el identificador de ninguna otra persona: nadie anuncia la presencia de otra.
 */
export async function announcePresenceAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("temple.presence", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z.object({ temple: slug, startsOn: z.iso.date(), endsOn: z.iso.date() }).safeParse({ temple: form.get("temple"), startsOn: form.get("startsOn"), endsOn: form.get("endsOn") });
  if (!parsed.success) return { ok: false, error: PRESENCE_ERROR.format };
  const res = await announcePresence(v.id, parsed.data.temple, parsed.data.startsOn, parsed.data.endsOn);
  if (!res.ok) return { ok: false, error: PRESENCE_ERROR[res.reason] };
  revalidatePath("/studio/templos");
  revalidatePath("/templos");
  return { ok: true };
}

export async function removePresenceAction(presenceId: string): Promise<ActionResult> {
  const v = await guard("temple.presence", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(presenceId).success || !(await removePresence(v.id, presenceId))) return { ok: false, error: "Esa presencia no es tuya o ya no existe." };
  revalidatePath("/studio/templos");
  revalidatePath("/templos");
  return { ok: true };
}

/* ── Pasaporte del Amado ────────────────────────────────────── */
const STAMP_ERROR = {
  closed: CLOSED,
  temple: "Ese Templo no está en la red.",
  code: "Ese código no es el de la recepción de este Templo. Pídelo allí.",
  already: "Ya tienes el sello de hoy en este Templo. Mañana podrás sellar otra vez.",
} as const;

/** Pocas pruebas por cuenta: el código de recepción no se adivina a base de intentos. */
export async function stampPassportAction(templeSlug: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("temple.stamp", 8, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const code = z.string().trim().min(4).max(40).safeParse(form.get("code"));
  if (!slug.safeParse(templeSlug).success || !code.success) return { ok: false, error: "Escribe el código que te dan en la recepción." };
  const res = await stampPassport(v.id, templeSlug, code.data);
  if (!res.ok) return { ok: false, error: STAMP_ERROR[res.reason] };
  revalidatePath(`/templos/${templeSlug}`);
  revalidatePath("/templos");
  return { ok: true };
}

/* ── Reseña de un Templo ────────────────────────────────────── */
const star = z.coerce.number().int().min(1).max(5);

export async function reviewTempleAction(templeSlug: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("temple.review", 10, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z.object({ hygiene: star, discretion: star, treatment: star }).safeParse({ hygiene: form.get("hygiene"), discretion: form.get("discretion"), treatment: form.get("treatment") });
  if (!slug.safeParse(templeSlug).success || !parsed.success) return { ok: false, error: "Puntúa higiene, discreción y trato, de 1 a 5." };
  if (!(await templeAccess(v)).open) return { ok: false, error: CLOSED };
  if (!(await reviewTemple(v.id, templeSlug, parsed.data))) {
    return { ok: false, error: v.role === "professional" ? "Solo puedes reseñar un Templo en el que hayas anunciado que estás." : "Solo puedes reseñar un Templo en el que tengas un sello." };
  }
  revalidatePath(`/templos/${templeSlug}`);
  revalidatePath("/templos");
  revalidatePath("/studio/templos");
  return { ok: true };
}

/* ── Conformidad tras un encuentro de la Memoria ────────────── */
export async function giveConformityAction(encounterId: string, conversationId: string, answers: { asAgreed: boolean; respectful: boolean; punctual: boolean }): Promise<ActionResult> {
  const v = await guard("conformity.give", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z.object({ asAgreed: z.boolean(), respectful: z.boolean(), punctual: z.boolean() }).safeParse(answers);
  if (!uuid.safeParse(encounterId).success || !uuid.safeParse(conversationId).success || !parsed.success) return { ok: false, error: "Conformidad no válida." };
  if (!(await giveConformity(encounterId, v.id, parsed.data))) return { ok: false, error: "Ese encuentro no es tuyo o ya lo confirmaste." };
  revalidatePath(`/mensajes/${conversationId}`);
  return { ok: true };
}

/* ── Ayuda confidencial ─────────────────────────────────────── */
/**
 * La Amante escribe a moderación. Este texto NO se rechaza con el filtro de seguridad: quien pide ayuda
 * usa justo las palabras que el filtro corta. Pasa por él y lo que detecta marca la petición como urgente.
 * No se le crea aviso ni historial: en su pantalla no queda nada.
 */
export async function askHelpAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("help.request", 6, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const message = z.string().trim().min(1, "Escribe aunque sea una palabra.").max(2000, "Como mucho 2000 caracteres.").safeParse(form.get("message"));
  if (!message.success) return { ok: false, error: message.error.issues[0]?.message ?? "Escribe tu mensaje." };
  const temple = slug.safeParse(form.get("temple"));
  const urgent = !screenText(message.data).allowed || form.get("urgent") === "on";
  const id = await createHelpRequest(v.id, temple.success ? temple.data : null, message.data, urgent);
  if (!id) return { ok: false, error: "No se pudo enviar. Llama al 900 10 50 90." };
  for (const admin of await adminIds()) {
    await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'help', $2, 'Una Amante ha escrito por el canal confidencial.', '/admin/templos')`, [
      admin, urgent ? "Petición de ayuda urgente" : "Petición de ayuda",
    ]);
  }
  await audit(v.id, "help.request", id, { urgent });
  // El aviso a la orquestación no dice quién es ni qué ha escrito: solo que hay una petición.
  await emitEvent("SECURITY_ALERT", null, { kind: "help_request", urgent });
  return { ok: true };
}

/** Moderación cierra una petición: atendida (cuenta contra el Templo ligado) o descartada. */
export async function handleHelpAction(requestId: string, outcome: "attended" | "dismissed"): Promise<ActionResult> {
  const v = await guard("moderation.act", 60);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(requestId).success || !["attended", "dismissed"].includes(outcome)) return { ok: false, error: "Petición no válida." };
  if (!(await handleHelpRequest(requestId, v.id, outcome))) return { ok: false, error: "Esa petición ya estaba cerrada." };
  await audit(v.id, `help.${outcome}`, requestId);
  revalidatePath("/admin/templos");
  revalidatePath("/admin/direccion");
  return { ok: true };
}

/* ── Dirección: alta y gestión de Templos ───────────────────── */
const templeSchema = z.object({
  name: z.string().trim().min(2, "Ponle nombre al Templo.").max(80),
  city: z.string().trim().min(2, "Indica la ciudad.").max(60),
  zone: z.string().trim().max(80),
  description: z.string().trim().max(1200),
  hours: z.string().trim().max(200),
  spaces: z.string().trim().max(400),
  houseRules: z.string().trim().max(1200),
  contact: z.string().trim().max(200),
});

function templeFields(form: FormData): { ok: true; data: TempleFields } | { ok: false; error: string } {
  const text = (k: string) => String(form.get(k) ?? "");
  const parsed = templeSchema.safeParse({
    name: text("name"), city: text("city"), zone: text("zone"), description: text("description"), hours: text("hours"), spaces: text("spaces"), houseRules: text("houseRules"), contact: text("contact"),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los campos." };
  const d = parsed.data;
  const spaces = [...new Set(d.spaces.split(",").map((s) => s.trim()).filter(Boolean))];
  if (spaces.length > 12 || spaces.some((s) => s.length > 40)) return { ok: false, error: "Como mucho doce espacios, separados por comas, de hasta 40 letras cada uno." };
  // Lo que se va a ver en la red pasa el mismo filtro que cualquier otro texto.
  const bad = safetyError(`${d.name} ${d.city} ${d.zone} ${d.description} ${d.hours} ${spaces.join(" ")} ${d.houseRules}`);
  if (bad) return { ok: false, error: bad };
  return { ok: true, data: { name: d.name, city: d.city, zone: d.zone, description: d.description, hours: d.hours, spaces, houseRules: d.houseRules, contact: d.contact } };
}

export async function createTempleAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("temple.manage", 30);
  if ("error" in v) return { ok: false, error: v.error };
  const f = templeFields(form);
  if (!f.ok) return f;
  const row = await createTemple(f.data);
  if (!row) return { ok: false, error: "Ya hay un Templo con ese nombre en esa ciudad." };
  await audit(v.id, "temple.create", row.slug);
  revalidatePath("/admin/templos");
  return { ok: true };
}

export async function updateTempleAction(templeId: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("temple.manage", 60);
  if ("error" in v) return { ok: false, error: v.error };
  const f = templeFields(form);
  if (!uuid.safeParse(templeId).success) return { ok: false, error: "Templo no válido." };
  if (!f.ok) return f;
  if (!(await updateTemple(templeId, f.data))) return { ok: false, error: "Ese Templo ya no existe." };
  await audit(v.id, "temple.update", templeId);
  revalidatePath("/admin/templos");
  revalidatePath("/templos");
  return { ok: true };
}

/** Afiliar es un acto humano: Dirección declara que el responsable ha aceptado el código y que ha comprobado titular y licencia. */
export async function affiliateTempleAction(templeId: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("temple.manage", 30);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(templeId).success) return { ok: false, error: "Templo no válido." };
  if (form.get("accepted") !== "on" || form.get("checked") !== "on") return { ok: false, error: "Marca las dos casillas: el responsable ha aceptado el código y has comprobado titular y licencia." };
  const res = await affiliateTemple(templeId);
  if (!res) return { ok: false, error: "No se pudo afiliar: falta quién es el responsable, el Templo ya está afiliado o, si tiene cuenta propia, todavía no ha aceptado el compromiso de la casa desde su panel." };
  await audit(v.id, "temple.affiliate", templeId, { sha256: res.sha256 });
  revalidatePath("/admin/templos");
  revalidatePath("/templos");
  return { ok: true };
}

export async function suspendTempleAction(templeId: string): Promise<ActionResult> {
  const v = await guard("temple.manage", 30);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(templeId).success || !(await suspendTemple(templeId))) return { ok: false, error: "Ese Templo no está afiliado." };
  await audit(v.id, "temple.suspend", templeId);
  revalidatePath("/admin/templos");
  revalidatePath("/templos");
  return { ok: true };
}

/** Cambia el código de recepción. Vacío: se genera uno nuevo. */
export async function setReceptionCodeAction(templeId: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("temple.manage", 30);
  if ("error" in v) return { ok: false, error: v.error };
  const code = z.string().trim().max(40).regex(/^[A-Za-z0-9 -]*$/, "El código solo lleva letras y números.").safeParse(form.get("code") ?? "");
  if (!uuid.safeParse(templeId).success) return { ok: false, error: "Templo no válido." };
  if (!code.success) return { ok: false, error: code.error.issues[0]?.message ?? "Código no válido." };
  if (!(await setReceptionCode(templeId, code.data.replace(/-/g, "")))) return { ok: false, error: "El código necesita entre 6 y 40 letras o números." };
  // El código no se apunta en la auditoría: solo que cambió.
  await audit(v.id, "temple.reception-code", templeId);
  revalidatePath("/admin/templos");
  return { ok: true };
}

const eventSchema = z.object({
  title: z.string().trim().min(2, "Ponle título al evento.").max(120),
  description: z.string().trim().max(800),
  startsAt: z.string().min(1, "Indica cuándo es."),
  minRank: z.coerce.number().int().refine((n) => (EVENT_RANKS as readonly number[]).includes(n), "Elige quién lo ve."),
});

export async function createEventAction(templeId: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("temple.manage", 60);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = eventSchema.safeParse({ title: form.get("title"), description: form.get("description") ?? "", startsAt: form.get("startsAt"), minRank: form.get("minRank") });
  if (!uuid.safeParse(templeId).success) return { ok: false, error: "Templo no válido." };
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los campos." };
  // La hora del formulario es la de España, esté donde esté el servidor.
  const startsAt = madridLocalToIso(parsed.data.startsAt);
  if (!startsAt || Date.parse(startsAt) < Date.now() - 3_600_000) return { ok: false, error: "La fecha del evento tiene que ser futura." };
  const bad = safetyError(`${parsed.data.title} ${parsed.data.description}`);
  if (bad) return { ok: false, error: bad };
  // Un evento es un anuncio de la casa. Aquí no se pone precio ni se reserva nada.
  if (/€|\beuros?\b|\bprecio\b|\btarifa\b/i.test(`${parsed.data.title} ${parsed.data.description}`)) return { ok: false, error: "Un evento no lleva precio: la plataforma no cobra ni reserva. Quita el importe." };
  const id = await createTempleEvent(templeId, { title: parsed.data.title, description: parsed.data.description, startsAt, minRank: parsed.data.minRank as EventRank });
  if (!id) return { ok: false, error: "Ese Templo ya no existe." };
  await audit(v.id, "temple.event.create", templeId, { minRank: parsed.data.minRank });
  revalidatePath("/admin/templos");
  revalidatePath("/templos");
  return { ok: true };
}

export async function deleteEventAction(eventId: string): Promise<ActionResult> {
  const v = await guard("temple.manage", 60);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(eventId).success || !(await deleteTempleEvent(eventId))) return { ok: false, error: "Ese evento ya no existe." };
  await audit(v.id, "temple.event.delete", eventId);
  revalidatePath("/admin/templos");
  revalidatePath("/templos");
  return { ok: true };
}
