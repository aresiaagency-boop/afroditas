"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { guard, guardTemple, safetyError } from "@/lib/auth/guard";
import { q } from "@/lib/db";
import { audit } from "@/lib/repos/admin";
import { acceptHouseTerms, answerInvite, endByTemple, inviteToHouse, leaveHouse, removeMyLogo, saveMyTemple, setHouseOnProfile, setMyLogo } from "@/lib/repos/house";
import { payTempleCommissions } from "@/lib/repos/temple-commissions";
import { LOGO_MAX_BYTES, MAX_OPEN_INVITES, REINVITE_AFTER_DAYS, validPhone, validWebsite } from "@/lib/temples/house";

/**
 * Lo que hace la cuenta de un Templo con su casa, y lo que hace cada Amante con las casas que la invitan.
 * La cuenta del Templo solo toca su propio Templo (`guardTemple`); la Amante, solo lo suyo (`temple.join`).
 */
const uuid = z.uuid();
const PANEL = "/templo";
const first = (e: z.ZodError) => e.issues[0]?.message ?? "Revisa los datos.";
const notify = (userId: string, title: string, body: string, href: string) =>
  q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'temple', $2, $3, $4)`, [userId, title, body, href]);

/* ── La cuenta del Templo ───────────────────────────────────── */
const houseSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del club.").max(80),
  legalName: z.string().trim().min(3, "Escribe quién responde del local: la razón social o la persona titular.").max(120),
  city: z.string().trim().min(2, "Escribe la ciudad.").max(60),
  zone: z.string().trim().max(80),
  address: z.string().trim().max(200),
  phone: z.string().trim().refine(validPhone, "El teléfono solo lleva cifras, espacios y el signo +."),
  website: z.string().trim().refine(validWebsite, "La web tiene que empezar por https:// y no llevar espacios."),
  hours: z.string().trim().max(200),
  description: z.string().trim().max(1200),
  spaces: z.string().trim().max(400),
  houseRules: z.string().trim().max(1200),
});

export async function saveHouseAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guardTemple(20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const text = (k: string) => String(form.get(k) ?? "");
  const parsed = houseSchema.safeParse(Object.fromEntries(["name", "legalName", "city", "zone", "address", "phone", "website", "hours", "description", "spaces", "houseRules"].map((k) => [k, text(k)])));
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const d = parsed.data;
  const bad = safetyError([d.name, d.legalName, d.city, d.zone, d.address, d.hours, d.description, d.spaces, d.houseRules].join(" "));
  if (bad) return { ok: false, error: bad };
  const spaces = d.spaces.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 12);
  const res = await saveMyTemple(v.id, { ...d, spaces });
  if (!res.ok) return { ok: false, error: res.reason === "slug" ? "Ya hay un Templo con ese nombre en esa ciudad. Cambia el nombre o escribe a Dirección." : "Esta cuenta no puede llevar un Templo." };
  if (res.created) await audit(v.id, "temple.self.created", `temple:${res.slug}`);
  revalidatePath(PANEL);
  revalidatePath("/templos");
  return { ok: true };
}

export async function acceptHouseTermsAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guardTemple(10, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const signer = z.string().trim().min(3, "Escribe el nombre de quien acepta por el Templo.").max(120).safeParse(form.get("signer") ?? "");
  if (!signer.success) return { ok: false, error: first(signer.error) };
  if (form.get("accept") !== "on" || form.get("responsible") !== "on") return { ok: false, error: "Marca las dos casillas antes de aceptar." };
  const bad = safetyError(signer.data);
  if (bad) return { ok: false, error: bad };
  const res = await acceptHouseTerms(v.id, signer.data);
  if (!res) return { ok: false, error: "Guarda primero la ficha del club." };
  await audit(v.id, "temple.terms.accepted", `temple-owner:${v.id}`, { sha256: res.sha256 });
  revalidatePath(PANEL);
  return { ok: true };
}

const LOGO_ERROR = {
  empty: "Elige una imagen.",
  big: `El logotipo pesa demasiado. Como mucho ${Math.round(LOGO_MAX_BYTES / 1024)} KB.`,
  type: "El logotipo tiene que ser una imagen PNG, JPEG o WebP.",
  temple: "Guarda primero la ficha del club.",
} as const;

export async function uploadLogoAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guardTemple(10, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const file = form.get("logo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: LOGO_ERROR.empty };
  if (file.size > LOGO_MAX_BYTES) return { ok: false, error: LOGO_ERROR.big };
  const res = await setMyLogo(v.id, new Uint8Array(await file.arrayBuffer()));
  if (!res.ok) return { ok: false, error: LOGO_ERROR[res.reason] };
  revalidatePath(PANEL);
  revalidatePath("/templos");
  return { ok: true };
}

export async function removeLogoAction(): Promise<ActionResult> {
  const v = await guardTemple(10, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!(await removeMyLogo(v.id))) return { ok: false, error: "No hay logotipo que quitar." };
  revalidatePath(PANEL);
  revalidatePath("/templos");
  return { ok: true };
}

const INVITE_ERROR = {
  temple: "Guarda primero la ficha del club.",
  terms: "Antes de invitar a nadie tienes que aceptar el compromiso de la casa.",
  pro: "No hay ninguna Amante con ese alias.",
  exists: "Esa Amante ya está invitada o ya figura en tu casa.",
  wait: `Esa Amante dijo que no o dejó la casa. No puedes volver a invitarla hasta pasados ${REINVITE_AFTER_DAYS} días.`,
  limit: `Tienes ${MAX_OPEN_INVITES} invitaciones sin contestar. Espera a que respondan o retira alguna.`,
} as const;

/** Invita a una Amante por su alias. Ella lo ve en su panel y decide. */
export async function inviteAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guardTemple(15, 3600);
  if ("error" in v) return { ok: false, error: v.error };
  const alias = z.string().regex(/^[a-z0-9_.]{3,24}$/, "Escribe el alias de la Amante, tal como sale en su perfil.").safeParse(String(form.get("alias") ?? "").trim().toLowerCase().replace(/^@/, ""));
  if (!alias.success) return { ok: false, error: first(alias.error) };
  const res = await inviteToHouse(v.id, alias.data);
  if (!res.ok) return { ok: false, error: INVITE_ERROR[res.reason] };
  await notify(res.proId, "Un Templo te invita a su casa", `${res.templeName} te propone figurar en su casa. Tú decides: acepta o di que no en Templos.`, "/studio/templos");
  revalidatePath(PANEL);
  return { ok: true };
}

export async function endMemberAction(memberId: string): Promise<ActionResult> {
  const v = await guardTemple(30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const res = uuid.safeParse(memberId).success ? await endByTemple(v.id, memberId) : null;
  if (!res) return { ok: false, error: "Esa Amante ya no está en tu lista." };
  await notify(res.proId, "Ya no figuras en una casa", `${res.templeName} ha retirado tu nombre de su casa. Tu cuenta y tu perfil siguen igual.`, "/studio/templos");
  revalidatePath(PANEL);
  revalidatePath("/templos");
  return { ok: true };
}

/* ── La Amante ──────────────────────────────────────────────── */
export async function answerInviteAction(memberId: string, accept: boolean): Promise<ActionResult> {
  const v = await guard("temple.join", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const res = uuid.safeParse(memberId).success ? await answerInvite(v.id, memberId, !!accept) : null;
  if (!res) return { ok: false, error: "Esa invitación ya no está abierta." };
  revalidatePath("/studio/templos");
  revalidatePath("/templos");
  revalidatePath(`/perfil/${v.alias}`);
  return { ok: true };
}

export async function leaveHouseAction(memberId: string): Promise<ActionResult> {
  const v = await guard("temple.join", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const res = uuid.safeParse(memberId).success ? await leaveHouse(v.id, memberId) : null;
  if (!res) return { ok: false, error: "Ya no figuras en esa casa." };
  revalidatePath("/studio/templos");
  revalidatePath("/templos");
  revalidatePath(`/perfil/${v.alias}`);
  return { ok: true };
}

export async function showHouseOnProfileAction(memberId: string, show: boolean): Promise<ActionResult> {
  const v = await guard("temple.join", 60, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(memberId).success || !(await setHouseOnProfile(v.id, memberId, !!show))) return { ok: false, error: "Ya no figuras en esa casa." };
  revalidatePath("/studio/templos");
  revalidatePath(`/perfil/${v.alias}`);
  return { ok: true };
}

/* ── Dirección: pagar a un Templo su comisión ───────────────── */
export async function payTempleAction(templeId: string, reference: string): Promise<ActionResult> {
  const v = await guard("commission.pay", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const ref = z.string().trim().min(3).max(120).safeParse(reference);
  if (!uuid.safeParse(templeId).success || !ref.success) return { ok: false, error: "Escribe la referencia del pago." };
  const res = await payTempleCommissions(templeId, ref.data);
  if (!res.ok) return { ok: false, error: "Ese Templo no tiene nada que ya se pueda pagar." };
  await audit(v.id, "temple.commission.paid", `temple:${templeId}`, { cents: res.cents, operations: res.operations, reference: ref.data });
  if (res.ownerId) await notify(res.ownerId, "Comisión pagada", `AFRODITAS ha pagado la comisión de ${res.name}. Referencia: ${ref.data}.`, PANEL);
  revalidatePath("/admin/finanzas");
  revalidatePath(PANEL);
  return { ok: true };
}

