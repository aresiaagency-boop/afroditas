"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { guard, safetyError } from "@/lib/auth/guard";
import { getPerson, getViewer } from "@/lib/auth/session";
import { q, q1 } from "@/lib/db";
import { emitEvent } from "@/lib/events";
import { detailFor, getExperience, type ExperienceDetail } from "@/lib/experiences/catalog";
import { sparksFor } from "@/lib/experiences/sparks";
import {
  addEncounter, answerFlame, createVaultItem, deleteVaultItem, grantVault, lightFlame, listEncounters, quenchFlame, revokeVault,
  setChoice, setEncounterNote, sharedInConversation,
} from "@/lib/repos/experiences";
import { canLightFlame } from "@/lib/repos/billing";
import { rateLimit } from "@/lib/security/ratelimit";

const uuid = z.uuid();
const alias = z.string().regex(/^[a-z0-9_.]{3,24}$/);

/* ── Bienvenida: Amante o Amado ─────────────────────────────── */
const welcomeSchema = z.object({
  kind: z.enum(["amante", "amado", "templo"], "Elige cómo entras: Amante, Amado o Templo."),
  alias: z.string().trim().toLowerCase().regex(/^[a-z0-9_.]{3,24}$/, "El alias usa de 3 a 24 letras minúsculas, números, punto o guion bajo."),
  displayName: z.string().trim().min(2, "Escribe el nombre que se verá en tu perfil.").max(40),
  city: z.string().trim().max(60),
  adult: z.literal("on", "Confirma que eres mayor de 18 años."),
  // Un club no elige experiencias: ese permiso no se le pide.
  intimate: z.string().nullish(),
}).refine((d) => d.kind === "templo" || d.intimate === "on", "Necesitamos tu permiso para guardar tus elecciones de las 33 experiencias.");

export async function completeWelcome(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Tu sesión caducó. Vuelve a entrar." };
  if (viewer.onboarded) redirect("/afinidades");
  const rl = await rateLimit(`welcome:${viewer.id}`, 10, 600);
  if (!rl.allowed) return { ok: false, error: "Demasiados intentos. Espera unos minutos." };
  const parsed = welcomeSchema.safeParse({
    kind: form.get("kind"), alias: form.get("alias"), displayName: form.get("displayName"), city: form.get("city") ?? "", adult: form.get("adult"), intimate: form.get("intimate"),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los campos." };
  const d = parsed.data;
  const bad = safetyError(`${d.alias} ${d.displayName} ${d.city}`);
  if (bad) return { ok: false, error: bad };
  const taken = await q1(`SELECT 1 AS x FROM profiles WHERE alias = $1 AND user_id <> $2::uuid`, [d.alias, viewer.id]);
  if (taken) return { ok: false, error: "Ese alias ya está en uso. Prueba con otro." };

  // El rol solo se elige aquí, una vez, y nunca toca a una cuenta de administración.
  // La cuenta de un club (Templo) no es una persona de la red: solo tendrá su panel.
  const role = viewer.role === "admin" ? "admin" : d.kind === "amante" ? "professional" : d.kind === "templo" ? "temple" : "member";
  const done = await q1(
    `UPDATE users SET role = $2, onboarded_at = now(), adult_declared_at = coalesce(adult_declared_at, now())
      WHERE id = $1::uuid AND onboarded_at IS NULL RETURNING id`,
    [viewer.id, role],
  );
  if (!done) redirect("/afinidades");
  await q(`UPDATE profiles SET alias = $2, display_name = $3, city = $4, is_private = $5::boolean WHERE user_id = $1::uuid`, [
    viewer.id, d.alias, d.displayName, d.city, role === "member" || role === "temple",
  ]);
  if (role === "temple") {
    await q(`INSERT INTO consents (user_id, kind) VALUES ($1::uuid, 'adult_content') ON CONFLICT DO NOTHING`, [viewer.id]);
    redirect("/templo");
  }
  await q(`INSERT INTO consents (user_id, kind) VALUES ($1::uuid, 'adult_content'), ($1::uuid, 'intimate_preferences') ON CONFLICT DO NOTHING`, [viewer.id]);
  redirect("/afinidades?bienvenida=1");
}

/* ── Las 33 experiencias ────────────────────────────────────── */
export async function toggleExperience(experienceId: string, on: boolean): Promise<ActionResult> {
  const v = await guard("experience.choose", 120);
  if ("error" in v) return { ok: false, error: v.error };
  if (!(await setChoice(v.id, String(experienceId), !!on))) return { ok: false, error: "Esa experiencia no existe." };
  revalidatePath("/afinidades");
  revalidatePath("/llamas");
  return { ok: true };
}

/** Dos versiones del mismo texto: el Amado recibe el relato; la Amante, la guía. Se decide en servidor. */
export async function loadExperienceDetail(experienceId: string): Promise<ActionResult<{ detail: ExperienceDetail }>> {
  const viewer = await getPerson();
  if (!viewer) return { ok: false, error: "Tu sesión caducó. Vuelve a entrar." };
  const rl = await rateLimit(`exp:${viewer.id}`, 200, 60);
  if (!rl.allowed) return { ok: false, error: "Demasiadas consultas seguidas. Espera un momento." };
  const detail = detailFor(viewer.role, String(experienceId));
  if (!detail) return { ok: false, error: "Esa experiencia no existe." };
  return { ok: true, detail };
}

/* ── Llamas y match ─────────────────────────────────────────── */
export async function lightFlameAction(proAlias: string): Promise<ActionResult> {
  const v = await guard("flame.light", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!alias.safeParse(proAlias).success) return { ok: false, error: "Perfil no válido." };
  // Las llamas van con el paquete: sin paquete no se enciende ninguna y cada uno tiene su cupo mensual.
  const room = await canLightFlame(v.id, proAlias);
  if (!room.ok) {
    return {
      ok: false,
      error: room.reason === "no-plan" ? "Para encender llamas necesitas un paquete. En Membresías los tienes de mayor a menor, con El Portal Rojo el primero." : `Has usado tus ${room.limit} llamas de este mes. Con El Portal Rojo o Macho Alfa no hay límite.`,
    };
  }
  const res = await lightFlame(v.id, proAlias);
  if (!res) return { ok: false, error: "No se pudo encender. Ese perfil no está disponible." };
  if (res.fresh) {
    await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'flame', 'Te han encendido una llama', $2, '/llamas')`, [
      res.proId, `${v.displayName} coincide contigo. Mira en qué.`,
    ]);
  }
  revalidatePath("/llamas");
  revalidatePath(`/perfil/${proAlias}`);
  return { ok: true };
}

export async function quenchFlameAction(proAlias: string): Promise<ActionResult> {
  const v = await guard("flame.light", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!alias.safeParse(proAlias).success) return { ok: false, error: "Perfil no válido." };
  await quenchFlame(v.id, proAlias);
  revalidatePath("/llamas");
  revalidatePath(`/perfil/${proAlias}`);
  return { ok: true };
}

export async function answerFlameAction(memberId: string): Promise<ActionResult<{ conversationId: string }>> {
  const v = await guard("flame.answer", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(memberId).success) return { ok: false, error: "Solicitud no válida." };
  const conversationId = await answerFlame(v.id, memberId);
  if (!conversationId) return { ok: false, error: "Esa llama ya no está disponible." };
  await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'flame', $2, 'Hay match. Ya podéis escribiros.', $3)`, [
    memberId, `${v.displayName} ha correspondido a tu llama`, `/mensajes/${conversationId}`,
  ]);
  revalidatePath("/llamas");
  return { ok: true, conversationId };
}

/** Chispas: frases para abrir o reavivar la conversación. Las propone Hermes; quien escribe decide si las usa. */
export async function suggestSparks(conversationId: string): Promise<ActionResult<{ sparks: string[] }>> {
  const v = await guard("message.send", 20);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(conversationId).success) return { ok: false, error: "Conversación no válida." };
  const ctx = await sharedInConversation(conversationId, v.id);
  if (!ctx) return { ok: false, error: "La conversación no está disponible." };
  const memories = await listEncounters(conversationId, v.id);
  return { ok: true, sparks: sparksFor({ shared: ctx.shared, asAmante: ctx.proId === v.id, lastMemory: memories[0] ?? null, seed: conversationId }) };
}

/* ── Memoria de encuentros ──────────────────────────────────── */
export async function addEncounterAction(conversationId: string, _prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("encounter.create", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z
    .object({
      conversationId: uuid,
      title: z.string().trim().min(2, "Ponle un título al recuerdo.").max(120),
      happenedOn: z.iso.date("Indica la fecha."),
      experienceId: z.string().max(40),
      note: z.string().trim().max(1200),
    })
    .safeParse({ conversationId, title: form.get("title"), happenedOn: form.get("happenedOn"), experienceId: form.get("experienceId") ?? "", note: form.get("note") ?? "" });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los campos." };
  const d = parsed.data;
  if (Date.parse(d.happenedOn) > Date.now() + 86_400_000) return { ok: false, error: "La memoria guarda lo ya vivido: la fecha no puede ser futura." };
  const bad = safetyError(`${d.title} ${d.note}`);
  if (bad) return { ok: false, error: bad };
  const experienceId = d.experienceId && getExperience(d.experienceId) ? d.experienceId : null;
  if (!(await addEncounter(d.conversationId, v.id, { title: d.title, happenedOn: d.happenedOn, experienceId, note: d.note }))) {
    return { ok: false, error: "No se pudo guardar. La conversación no es tuya." };
  }
  revalidatePath(`/mensajes/${d.conversationId}`);
  return { ok: true };
}

export async function saveEncounterNote(encounterId: string, conversationId: string, note: string): Promise<ActionResult> {
  const v = await guard("encounter.note", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const text = z.string().trim().max(1200).safeParse(note);
  if (!uuid.safeParse(encounterId).success || !uuid.safeParse(conversationId).success || !text.success) return { ok: false, error: "La nota admite hasta 1200 caracteres." };
  const bad = safetyError(text.data);
  if (bad) return { ok: false, error: bad };
  if (!(await setEncounterNote(encounterId, v.id, text.data))) return { ok: false, error: "Ese recuerdo no es tuyo." };
  revalidatePath(`/mensajes/${conversationId}`);
  return { ok: true };
}

/* ── Reservado ──────────────────────────────────────────────── */
export async function createVaultItemAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("vault.manage", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z
    .object({ kind: z.enum(["photo", "video"]), title: z.string().trim().min(2, "Ponle un título a la pieza.").max(120) })
    .safeParse({ kind: form.get("kind"), title: form.get("title") });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los campos." };
  const bad = safetyError(parsed.data.title);
  if (bad) return { ok: false, error: bad };
  if (form.get("rights") !== "on") return { ok: false, error: "Confirma que la pieza es tuya y que sales solo tú o adultos que han dado permiso." };
  await createVaultItem(v.id, parsed.data.kind, parsed.data.title);
  await q(`INSERT INTO consents (user_id, kind) VALUES ($1::uuid, 'image_rights') ON CONFLICT (user_id, kind) DO UPDATE SET granted_at = now(), revoked_at = NULL`, [v.id]);
  await emitEvent("CONTENT_REVIEW_REQUIRED", v.id, { area: "vault" });
  revalidatePath("/studio/reservado");
  return { ok: true };
}

export async function deleteVaultItemAction(itemId: string): Promise<ActionResult> {
  const v = await guard("vault.manage", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(itemId).success) return { ok: false, error: "Pieza no válida." };
  await deleteVaultItem(v.id, itemId);
  revalidatePath("/studio/reservado");
  return { ok: true };
}

const GRANT_HOURS: Record<string, number | null> = { "24h": 24, "7d": 168, "30d": 720, siempre: null };

export async function grantVaultAction(itemId: string, viewerId: string, span: string): Promise<ActionResult> {
  const v = await guard("vault.manage", 60, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(itemId).success || !uuid.safeParse(viewerId).success || !(span in GRANT_HOURS)) return { ok: false, error: "Permiso no válido." };
  if (!(await grantVault(v.id, itemId, viewerId, GRANT_HOURS[span] ?? null))) return { ok: false, error: "Solo puedes dar permiso a alguien con quien tengas match." };
  await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'vault', $2, 'Tienes una pieza reservada para ti.', $3)`, [
    viewerId, `${v.displayName} te ha abierto su reservado`, `/perfil/${v.alias}`,
  ]);
  revalidatePath("/studio/reservado");
  return { ok: true };
}

export async function revokeVaultAction(itemId: string, viewerId: string): Promise<ActionResult> {
  const v = await guard("vault.manage", 60, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(itemId).success || !uuid.safeParse(viewerId).success) return { ok: false, error: "Permiso no válido." };
  await revokeVault(v.id, itemId, viewerId);
  revalidatePath("/studio/reservado");
  return { ok: true };
}
