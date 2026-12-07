"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { guard, safetyError } from "@/lib/auth/guard";
import { dropPortalPass, hasPortalPass } from "@/lib/auth/portal-pass";
import type { PersonPermission } from "@/lib/auth/guard";
import type { Viewer } from "@/lib/auth/session";
import { q } from "@/lib/db";
import { audit } from "@/lib/repos/admin";
import { redoorAccess } from "@/lib/repos/redoor";
import {
  askAllMedia, decideMediaRequest, decidePermit, endPermit, giftMedia, grantMedia, moderateMedia, renameMedia, requestPermit, revokeConvention,
  revokeGrant, saveRecording, signConvention, withdrawMedia,
} from "@/lib/repos/redvault";

const uuid = z.uuid();
const alias = z.string().regex(/^[a-z0-9_.]{3,24}$/);
const HOME = "/portal-rojo";

const notify = (userId: string, title: string, body: string) =>
  q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'redoor', $2, $3, $4)`, [userId, title, body, HOME]);

/** Sesión, permiso y límite, como siempre; y además el pase del palacio y El Portal Rojo abierto para esa cuenta. */
async function palace(permission: PersonPermission, limit = 30, windowSeconds = 600): Promise<Viewer | { error: string }> {
  const v = await guard(permission, limit, windowSeconds);
  if ("error" in v) return v;
  if (!(await hasPortalPass(v.id))) return { error: "Vuelve a entrar por la puerta del palacio: tu pase ha caducado." };
  if (!(await redoorAccess(v.id))?.open) return { error: "El Portal Rojo no está abierto para tu cuenta." };
  return v;
}

export async function leavePalace(): Promise<void> {
  await dropPortalPass();
  redirect("/feed");
}

/* ── Convenio de La Bóveda Roja (la Amante) ─────────────────── */
export async function signVaultConvention(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await palace("redvault.manage", 10);
  if ("error" in v) return { ok: false, error: v.error };
  if (form.get("read") !== "on" || form.get("free") !== "on") return { ok: false, error: "Marca las dos casillas antes de firmar." };
  if (!(await signConvention(v.id))) return { ok: false, error: "Para firmar el convenio necesitas la edad verificada." };
  revalidatePath(HOME);
  return { ok: true };
}

export async function revokeVaultConvention(): Promise<ActionResult> {
  const v = await palace("redvault.manage", 10);
  if ("error" in v) return { ok: false, error: v.error };
  if (!(await revokeConvention(v.id))) return { ok: false, error: "No tienes un convenio firmado." };
  revalidatePath(HOME);
  return { ok: true };
}

/* ── La cámara: él pide, ella concede ───────────────────────── */
const PERMIT_ERROR = {
  partner: "Solo puedes pedir la cámara a una Amante con la que ya tengas match y que tenga su Portal Rojo abierto.",
  convention: "Ella aún no ha firmado su convenio de La Bóveda Roja. Hasta entonces no se puede grabar con ella.",
  open: "Ya hay un permiso de cámara abierto con ella.",
} as const;

export async function askCamera(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await palace("redvault.request", 6);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z.object({ to: alias, hours: z.coerce.number().int().min(1).max(24) }).safeParse({ to: form.get("to"), hours: form.get("hours") ?? 6 });
  if (!parsed.success) return { ok: false, error: "Elige con quién y para cuántas horas." };
  if (form.get("appear") !== "on") return { ok: false, error: "Para pedir la cámara tienes que aceptar aparecer en lo que se grabe." };
  const res = await requestPermit(v.id, parsed.data.to, parsed.data.hours);
  if (!res.ok) return { ok: false, error: PERMIT_ERROR[res.reason] };
  await notify(res.proId, "Te piden abrir la cámara", `${v.displayName} quiere grabar contigo. Tú decides si se enciende.`);
  revalidatePath(HOME);
  return { ok: true };
}

export async function answerCamera(permitId: string, accept: boolean): Promise<ActionResult> {
  const v = await palace("redvault.manage", 20);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(permitId).success) return { ok: false, error: "Permiso no válido." };
  const res = await decidePermit(v.id, permitId, !!accept);
  if (!res.ok) return { ok: false, error: accept ? "No se pudo conceder: necesitas tu convenio firmado y que él siga dentro de El Portal Rojo." : "Ese permiso ya no está abierto." };
  await notify(res.memberId, accept ? "La cámara está abierta" : "Hoy no hay cámara", accept ? `${v.displayName} ha concedido el permiso. Caduca solo.` : `${v.displayName} ha preferido no grabar.`);
  revalidatePath(HOME);
  return { ok: true };
}

export async function stopCamera(permitId: string): Promise<ActionResult> {
  const v = await palace("redvault.record", 20);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(permitId).success) return { ok: false, error: "Permiso no válido." };
  const res = await endPermit(v.id, permitId);
  if (!res.ok) return { ok: false, error: "Ese permiso ya estaba cerrado." };
  await notify(res.otherId, "Cámara apagada", `${v.displayName} ha cerrado el permiso de cámara.`);
  revalidatePath(HOME);
  return { ok: true };
}

/* ── Grabar ─────────────────────────────────────────────────── */
const recordingSchema = z.object({
  permitId: uuid.nullable(),
  title: z.string().trim().min(2, "Ponle un título a la pieza.").max(120, "El título no puede pasar de 120 caracteres."),
  persona: z.string().trim().max(80, "El personaje no puede pasar de 80 caracteres."),
  practiceId: z.string().regex(/^[a-z0-9-]{3,40}$/).nullable(),
  durationS: z.number().int().min(1, "La grabación está vacía.").max(3600),
  bytes: z.number().int().min(0).max(8_000_000_000),
  mime: z.string().regex(/^video\/[a-z0-9.+-]{2,40}$/),
  sha256: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
});
export type RecordingForm = z.input<typeof recordingSchema>;

const RECORD_ERROR = {
  convention: "Antes de guardar material, la Amante tiene que firmar su convenio de La Bóveda Roja.",
  permit: "No hay un permiso de cámara vivo para esta grabación. Pídelo, o que ella lo conceda otra vez.",
  practice: "Esa práctica no existe.",
} as const;

/** Guarda la ficha y la huella de lo grabado. El archivo no sale del dispositivo mientras la casa no tenga almacén privado. */
export async function saveRedRecording(input: RecordingForm): Promise<ActionResult> {
  const v = await palace("redvault.record", 12);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = recordingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos de la pieza." };
  const d = parsed.data;
  const bad = safetyError(`${d.title} ${d.persona}`);
  if (bad) return { ok: false, error: bad };
  const res = await saveRecording(v.id, d);
  if (!res.ok) return { ok: false, error: RECORD_ERROR[res.reason] };
  const other = res.proId === v.id ? res.memberId : res.proId;
  if (other) await notify(other, "Hay una pieza nueva en La Bóveda Roja", `«${d.title}». ${res.proId === v.id ? "Ella decide si te la abre." : "Decide a quién se la abres."}`);
  revalidatePath(HOME);
  return { ok: true };
}

/* ── La Bóveda Roja: quién ve qué y cuánto tiempo (la Amante) ─ */
export async function openPiece(mediaId: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await palace("redvault.manage", 60);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z.object({ mediaId: uuid, to: alias, days: z.coerce.number().int().min(1).max(90) }).safeParse({ mediaId, to: form.get("to"), days: form.get("days") ?? 7 });
  if (!parsed.success) return { ok: false, error: "Elige a quién se la abres y cuántos días." };
  const res = await grantMedia(v.id, parsed.data.mediaId, parsed.data.to, parsed.data.days);
  if (!res.ok) return { ok: false, error: "No se pudo abrir: la pieza tiene que estar viva y él, dentro de El Portal Rojo y con match contigo." };
  await notify(res.viewerId, "Te han abierto una pieza", `${v.displayName} te ha abierto algo en La Bóveda Roja. Tiene fecha de cierre.`);
  revalidatePath(HOME);
  return { ok: true };
}

export async function closePiece(mediaId: string, viewerAlias: string): Promise<ActionResult> {
  const v = await palace("redvault.manage", 60);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(mediaId).success || !alias.safeParse(viewerAlias).success || !(await revokeGrant(v.id, mediaId, viewerAlias))) return { ok: false, error: "Ese acceso ya estaba cerrado." };
  revalidatePath(HOME);
  return { ok: true };
}

export async function giftPiece(mediaId: string, viewerAlias: string): Promise<ActionResult> {
  const v = await palace("redvault.manage", 30);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(mediaId).success || !alias.safeParse(viewerAlias).success) return { ok: false, error: "Pieza no válida." };
  const res = await giftMedia(v.id, mediaId, viewerAlias);
  if (!res.ok) return { ok: false, error: "Solo puedes regalar una pieza a quien ya se la tienes abierta." };
  await notify(res.viewerId, "Te han regalado una pieza", `${v.displayName} te regala una pieza de La Bóveda Roja.`);
  revalidatePath(HOME);
  return { ok: true };
}

/** Retira la pieza quien aparece en ella: la Amante siempre; el Amado, si sale. */
export async function withdrawPiece(mediaId: string): Promise<ActionResult> {
  const v = await palace("redvault.record", 30);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(mediaId).success) return { ok: false, error: "Pieza no válida." };
  const res = await withdrawMedia(v.id, mediaId);
  if (!res.ok) return { ok: false, error: "Esa pieza no es tuya o ya estaba retirada." };
  if (res.otherId) await notify(res.otherId, "Una pieza se ha retirado", `${v.displayName} ha retirado una pieza de La Bóveda Roja. Ya no se puede ver.`);
  revalidatePath(HOME);
  return { ok: true };
}

/* ── «Regálame todo lo nuestro» ─────────────────────────────── */
export async function askEverything(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await palace("redvault.request", 6);
  if ("error" in v) return { ok: false, error: v.error };
  const to = alias.safeParse(form.get("to"));
  if (!to.success) return { ok: false, error: "Elige a quién se lo pides." };
  const res = await askAllMedia(v.id, to.data);
  if (!res.ok) return { ok: false, error: res.reason === "open" ? "Ya se lo has pedido. Espera a que responda." : "Solo puedes pedírselo a una Amante con la que tengas match dentro de El Portal Rojo." };
  await notify(res.proId, "Te piden una copia", `${v.displayName} te pide lo que habéis creado juntos. Solo tú puedes regalarlo.`);
  revalidatePath(HOME);
  return { ok: true };
}

export async function answerEverything(requestId: string, accept: boolean): Promise<ActionResult> {
  const v = await palace("redvault.manage", 20);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(requestId).success) return { ok: false, error: "Petición no válida." };
  const res = await decideMediaRequest(v.id, requestId, !!accept);
  if (!res.ok) return { ok: false, error: "Esa petición ya no está abierta." };
  await notify(res.memberId, accept ? "Te lo ha regalado" : "Esta vez no", accept ? `${v.displayName} te regala ${res.pieces === 1 ? "la pieza que habéis creado" : `las ${res.pieces} piezas que habéis creado`}.` : `${v.displayName} prefiere guardarlo.`);
  revalidatePath(HOME);
  return { ok: true };
}

/* ── Dirección ──────────────────────────────────────────────── */
export async function moderateRedMedia(mediaId: string, action: "hide" | "restore" | "delete", reason: string): Promise<ActionResult> {
  const v = await guard("redvault.moderate", 60, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z.object({ mediaId: uuid, action: z.enum(["hide", "restore", "delete"]), reason: z.string().trim().max(300) }).safeParse({ mediaId, action, reason: reason ?? "" });
  if (!parsed.success) return { ok: false, error: "Acción no válida." };
  if (parsed.data.action === "hide" && parsed.data.reason.length < 4) return { ok: false, error: "Escribe el motivo: ella lo va a leer." };
  const res = await moderateMedia(parsed.data.mediaId, parsed.data.action, parsed.data.reason);
  if (!res.ok) return { ok: false, error: "Esa pieza ya no está en ese estado." };
  await audit(v.id, `redvault.${parsed.data.action}`, `red_media:${parsed.data.mediaId}`, { reason: parsed.data.reason });
  if (parsed.data.action !== "restore") await notify(res.proId, parsed.data.action === "hide" ? "Dirección ha ocultado una pieza" : "Dirección ha borrado una pieza", parsed.data.reason || "Incumplía las reglas de la casa.");
  revalidatePath("/admin");
  return { ok: true };
}

export async function renameRedMedia(mediaId: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("redvault.moderate", 60, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z.object({ mediaId: uuid, title: z.string().trim().min(2).max(120) }).safeParse({ mediaId, title: form.get("title") });
  if (!parsed.success) return { ok: false, error: "El título tiene entre 2 y 120 caracteres." };
  const bad = safetyError(parsed.data.title);
  if (bad) return { ok: false, error: bad };
  if (!(await renameMedia(parsed.data.mediaId, parsed.data.title))) return { ok: false, error: "Esa pieza ya no existe." };
  await audit(v.id, "redvault.rename", `red_media:${parsed.data.mediaId}`);
  revalidatePath("/admin");
  return { ok: true };
}
