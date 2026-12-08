"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { guard, safetyError } from "@/lib/auth/guard";
import { saveOwnProfile } from "@/lib/repos/profile";

const list = (max: number, each: number) =>
  z.string().trim().max(400).transform((v) => [...new Set(v.split(",").map((x) => x.trim()).filter(Boolean))]).refine((a) => a.length <= max && a.every((x) => x.length <= each), `Como mucho ${max}, separadas por comas.`);

const schema = z.object({
  displayName: z.string().trim().min(2, "Escribe el nombre que se verá en tu perfil.").max(40),
  bio: z.string().trim().max(280, "La presentación cabe en 280 letras."),
  motto: z.string().trim().max(120, "Tu frase cabe en 120 letras."),
  story: z.string().trim().max(2000, "Tu historia cabe en 2.000 letras."),
  city: z.string().trim().max(60),
  universe: z.enum(["venus", "hathor", "ishtar", "aphrodite"]).nullable(),
  tags: list(8, 24),
  languages: list(8, 24),
});

/** La Amante escribe su propio perfil. Todo lo que escribe pasa el filtro de la casa antes de guardarse. */
export async function saveMyProfileAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("profile.edit", 20, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const text = (k: string) => String(form.get(k) ?? "");
  const parsed = schema.safeParse({
    displayName: text("displayName"), bio: text("bio"), motto: text("motto"), story: text("story"), city: text("city"),
    universe: text("universe") || null, tags: text("tags"), languages: text("languages"),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los campos." };
  const d = parsed.data;
  const bad = safetyError([d.displayName, d.bio, d.motto, d.story, d.city, d.tags.join(" "), d.languages.join(" ")].join(" "));
  if (bad) return { ok: false, error: bad };
  if (!(await saveOwnProfile(v.id, d))) return { ok: false, error: "No se pudo guardar tu perfil." };
  revalidatePath("/studio/perfil");
  revalidatePath("/studio");
  revalidatePath(`/perfil/${v.alias}`);
  return { ok: true };
}
