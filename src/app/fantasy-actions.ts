"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { guard, safetyError } from "@/lib/auth/guard";
import { q } from "@/lib/db";
import { audit } from "@/lib/repos/admin";
import { MAX_PENDING, NICKNAME_RE, reviewFantasy, setNickname, shareFantasy, withdrawFantasy } from "@/lib/repos/fantasies";

const uuid = z.uuid();
/** Nada que sirva para localizar a alguien: ni teléfonos, ni correos, ni enlaces, ni usuarios de otras redes. */
const CONTACT = /(\d[\s.-]?){7,}|@|https?:|www\.|\.(com|es|net|org)\b|whats?app|telegram|instagram|onlyfans/i;

export async function setNicknameAction(nickname: string): Promise<ActionResult> {
  const v = await guard("fantasy.share", 10, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const nick = nickname.trim();
  if (!NICKNAME_RE.test(nick)) return { ok: false, error: "El apodo va de 3 a 24 letras o números, sin espacios." };
  const bad = safetyError(nick);
  if (bad) return { ok: false, error: bad };
  if ((await setNickname(v.id, nick)) === "taken") return { ok: false, error: "Ese apodo ya lo usa otra persona." };
  await audit(v.id, "nickname.set", v.id);
  revalidatePath("/fantasias");
  revalidatePath("/ajustes");
  return { ok: true };
}

/**
 * Un Amado comparte una fantasía. Solo vale con su «sí» expreso a publicarla con su apodo; pasa el filtro de la casa
 * y queda a la espera de que Dirección la revise. No se publica nada por su cuenta.
 */
export async function shareFantasyAction(body: string, consent: boolean): Promise<ActionResult> {
  const v = await guard("fantasy.share", 6, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (consent !== true) return { ok: false, error: "Marca la casilla: sin tu permiso expreso no se publica nada." };
  const text = z.string().trim().min(10).max(280).safeParse(body);
  if (!text.success) return { ok: false, error: "Escríbela en 10 a 280 letras." };
  const bad = safetyError(text.data);
  if (bad) return { ok: false, error: bad };
  if (CONTACT.test(text.data)) return { ok: false, error: "Sin teléfonos, correos, enlaces ni usuarios de otras redes: el muro no es para contactar." };
  const res = await shareFantasy(v.id, text.data);
  if (res === "nickname") return { ok: false, error: "Elige antes tu apodo: es el nombre con el que saldrá." };
  if (res === "limit") return { ok: false, error: `Ya tienes ${MAX_PENDING} esperando revisión. Espera a que la casa las mire.` };
  await audit(v.id, "fantasy.share", v.id);
  revalidatePath("/fantasias");
  return { ok: true };
}

export async function withdrawFantasyAction(id: string): Promise<ActionResult> {
  const v = await guard("fantasy.share", 30, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(id).success || !(await withdrawFantasy(v.id, id))) return { ok: false, error: "Esa fantasía ya no está." };
  await audit(v.id, "fantasy.withdraw", id);
  revalidatePath("/fantasias");
  return { ok: true };
}

export async function reviewFantasyAction(id: string, publish: boolean, note: string): Promise<ActionResult> {
  const v = await guard("moderation.act", 60);
  if ("error" in v) return { ok: false, error: v.error };
  const reason = note.trim().slice(0, 200);
  if (!uuid.safeParse(id).success || (!publish && reason.length < 4)) return { ok: false, error: "Para no publicarla, escribe por qué en una frase." };
  const memberId = await reviewFantasy(v.id, id, publish, publish ? null : reason);
  if (!memberId) return { ok: false, error: "Esa fantasía ya está revisada o retirada." };
  await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'system', $2, $3, '/fantasias')`, [
    memberId, publish ? "Tu fantasía está en el muro" : "Tu fantasía no se ha publicado", publish ? "Sale con tu apodo. La retiras cuando quieras." : reason,
  ]);
  await audit(v.id, publish ? "fantasy.publish" : "fantasy.reject", id);
  revalidatePath("/fantasias");
  return { ok: true };
}
