"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { AD_CATEGORY_IDS, adTextError, adUrlError, DECLARABLE_IDS, MAX_CAMPAIGN_DAYS, MAX_INTERESTS, type AdCategoryId } from "@/lib/ads/catalog";
import { guard, safetyError } from "@/lib/auth/guard";
import { q } from "@/lib/db";
import { audit } from "@/lib/repos/admin";
import { activateCampaign, moveCampaign, rejectCampaign, requestCampaign, setAdInterests } from "@/lib/repos/ads";
import { adminIds } from "@/lib/repos/billing";
import { rateLimit } from "@/lib/security/ratelimit";

const uuid = z.uuid();
const text = (min: number, max: number) => z.string().trim().min(min).max(max);

const campaignSchema = z.object({
  advertiser: text(2, 120),
  contact: text(5, 200),
  category: z.enum(AD_CATEGORY_IDS as [AdCategoryId, ...AdCategoryId[]]),
  headline: text(4, 70),
  body: text(10, 180),
  cta: text(2, 24),
  url: text(12, 300),
});

/**
 * Una empresa pide una campaña. No hace falta cuenta: queda una solicitud que Dirección revisa.
 * Nada se enseña a nadie hasta que una persona de la casa la activa.
 */
export async function requestCampaignAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  if (!(await rateLimit(`ads:solicitud:${ip}`, 3, 3600)).allowed) return { ok: false, error: "Has enviado varias solicitudes seguidas. Espera una hora y vuelve a probar." };
  // Campo trampa: una persona no lo ve. Si llega relleno, es un robot y no se guarda nada.
  if (String(form.get("web") ?? "").trim()) return { ok: true };
  const parsed = campaignSchema.safeParse(Object.fromEntries(["advertiser", "contact", "category", "headline", "body", "cta", "url"].map((k) => [k, form.get(k) ?? ""])));
  if (!parsed.success) return { ok: false, error: "Revisa el formulario: falta algún dato o alguno es demasiado largo." };
  const d = parsed.data;
  for (const value of [d.advertiser, d.headline, d.body, d.cta]) {
    const unsafe = safetyError(value) ?? adTextError(value);
    if (unsafe) return { ok: false, error: unsafe };
  }
  const contactError = safetyError(d.contact);
  if (contactError) return { ok: false, error: contactError };
  const urlError = adUrlError(d.url);
  if (urlError) return { ok: false, error: urlError };
  const id = await requestCampaign(d);
  if (!id) return { ok: false, error: "Ahora mismo hay muchas solicitudes esperando revisión. Vuelve a intentarlo en unos días." };
  for (const admin of await adminIds()) {
    await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'system', 'Solicitud de publicidad', $2, '/admin/publicidad')`, [
      admin, `${d.advertiser} pide una campaña. Está sin revisar.`,
    ]);
  }
  await audit(null, "ads.request", id, { category: d.category });
  revalidatePath("/admin/publicidad");
  return { ok: true };
}

/** El Amado dice qué le interesa para la publicidad, o lo deja vacío. Solo categorías de la lista cerrada. */
export async function saveAdInterestsAction(categories: string[]): Promise<ActionResult> {
  const v = await guard("ads.preferences", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z.array(z.enum(DECLARABLE_IDS as [AdCategoryId, ...AdCategoryId[]])).max(MAX_INTERESTS).safeParse(categories);
  if (!parsed.success) return { ok: false, error: `Puedes marcar hasta ${MAX_INTERESTS} intereses de la lista.` };
  await setAdInterests(v.id, parsed.data);
  revalidatePath("/ajustes");
  return { ok: true };
}

const termsSchema = z.object({
  priceEuros: z.coerce.number().min(0).max(100000),
  days: z.coerce.number().int().min(1).max(MAX_CAMPAIGN_DAYS),
  cap: z.union([z.literal(""), z.coerce.number().int().min(100).max(10_000_000)]),
});

/** Dirección activa una solicitud: precio acordado, duración y tope. Empieza a enseñarse en ese momento. */
export async function activateCampaignAction(id: string, terms: { priceEuros: string; days: string; cap: string }): Promise<ActionResult> {
  const v = await guard("ads.manage", 60);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = termsSchema.safeParse(terms);
  if (!uuid.safeParse(id).success || !parsed.success) return { ok: false, error: `Revisa el precio, los días (de 1 a ${MAX_CAMPAIGN_DAYS}) y el tope (vacío o 100 como mínimo).` };
  const priceCents = Math.round(parsed.data.priceEuros * 100);
  const impressionCap = parsed.data.cap === "" ? null : parsed.data.cap;
  if (!(await activateCampaign(id, v.id, { priceCents, days: parsed.data.days, impressionCap }))) return { ok: false, error: "Esa solicitud ya no está esperando revisión." };
  await audit(v.id, "ads.activate", id, { priceCents, days: parsed.data.days, impressionCap });
  revalidatePath("/admin/publicidad");
  return { ok: true };
}

export async function rejectCampaignAction(id: string, note: string): Promise<ActionResult> {
  const v = await guard("ads.manage", 60);
  if ("error" in v) return { ok: false, error: v.error };
  const reason = note.trim().slice(0, 300);
  if (!uuid.safeParse(id).success || reason.length < 4) return { ok: false, error: "Escribe en una frase por qué no se admite." };
  if (!(await rejectCampaign(id, v.id, reason))) return { ok: false, error: "Esa solicitud ya no está esperando revisión." };
  await audit(v.id, "ads.reject", id, { note: reason });
  revalidatePath("/admin/publicidad");
  return { ok: true };
}

/** Parar, reanudar o terminar una campaña que ya se revisó. */
export async function moveCampaignAction(id: string, to: string): Promise<ActionResult> {
  const v = await guard("ads.manage", 60);
  if ("error" in v) return { ok: false, error: v.error };
  const target = z.enum(["paused", "active", "ended"]).safeParse(to);
  if (!uuid.safeParse(id).success || !target.success) return { ok: false, error: "Acción no válida." };
  if (!(await moveCampaign(id, target.data))) return { ok: false, error: "La campaña no está en un estado que lo permita, o ya ha terminado su plazo." };
  await audit(v.id, `ads.${target.data}`, id);
  revalidatePath("/admin/publicidad");
  return { ok: true };
}
