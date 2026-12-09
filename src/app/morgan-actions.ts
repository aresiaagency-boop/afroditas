"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/app/actions";
import { askMorgan } from "@/lib/agents/morgan";
import { isDirector } from "@/lib/auth/director";
import { guard } from "@/lib/auth/guard";
import { hasPass } from "@/lib/auth/portal-pass";
import { formatEuros } from "@/lib/billing/plans";
import { amanteBrief, configured, settingsError } from "@/lib/finance/morgan";
import { audit } from "@/lib/repos/admin";
import { notifyFinance } from "@/lib/repos/finance";
import { getSettings, payShares, saveSettings, setActive } from "@/lib/repos/morgan";
import { morganFacts } from "@/lib/repos/morgan-facts";

export type MorganReply = { ok: true; output: string; simulated: boolean } | { ok: false; error: string };

/** La Amante pregunta a Morgan por sus finanzas. Morgan propone: no cambia nada. Queda apunte de la consulta. */
export async function askMorganAction(question: string): Promise<MorganReply> {
  const v = await guard("finance.own", 12, 600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!(await hasPass("finanzas", v.id))) return { ok: false, error: "Vuelve a entrar en Tus Finanzas: tu pase ha caducado." };
  const text = z.string().trim().min(3).max(500).safeParse(question);
  if (!text.success) return { ok: false, error: "Escribe tu pregunta en una frase (hasta 500 letras)." };
  const facts = await morganFacts(v.id, v.displayName);
  const res = await askMorgan(v.id, text.data, facts, amanteBrief(facts));
  if (!res.ok) return res;
  await audit(v.id, "morgan.ask", v.id, { provider: res.provider });
  return { ok: true, output: res.output, simulated: res.provider === "simulation" };
}

/** «10», «12,5» → puntos básicos. */
const pct = z
  .string()
  .trim()
  .regex(/^\d{1,3}([.,]\d{1,2})?$/)
  .transform((v) => Math.round(Number(v.replace(",", ".")) * 100));
const settingsSchema = z.object({ ceo: pct, solo: pct, team: pct, collab: pct, partner: pct, company: pct, cost: pct, partnerLabel: z.string().trim().min(2).max(40) });

/** Todo lo del reparto es del Director General: permiso de dinero y, además, ser él. */
async function director() {
  const v = await guard("finance.manage", 30, 600);
  if ("error" in v) return v;
  if (!(await isDirector(v))) return { error: "Esto solo lo ve y lo cambia el Director General." };
  return v;
}

export async function saveMorganSettingsAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await director();
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = settingsSchema.safeParse(Object.fromEntries(["ceo", "solo", "team", "collab", "partner", "company", "cost", "partnerLabel"].map((k) => [k, form.get(k) ?? ""])));
  if (!parsed.success) return { ok: false, error: "Escribe cada porcentaje como un número de 0 a 100 (por ejemplo 10 o 12,5) y el nombre del socio." };
  const d = parsed.data;
  const next = { ceoBps: d.ceo, soloBps: d.solo, teamBps: d.team, collabBps: d.collab, partnerBps: d.partner, companyBps: d.company, costBps: d.cost, partnerLabel: d.partnerLabel };
  const bad = settingsError(next);
  if (bad) return { ok: false, error: bad };
  await saveSettings(v.id, next);
  // En la auditoría queda que se cambió y quién; las cifras no se copian fuera de su tabla.
  await audit(v.id, "morgan.settings", "reparto");
  revalidatePath("/admin/finanzas");
  return { ok: true };
}

export async function setMorganActiveAction(on: boolean): Promise<ActionResult> {
  const v = await director();
  if ("error" in v) return { ok: false, error: v.error };
  if (on && !configured(await getSettings())) return { ok: false, error: "Guarda antes los porcentajes: a cero no hay nada que repartir." };
  await setActive(v.id, on);
  await audit(v.id, on ? "morgan.on" : "morgan.off", "reparto");
  revalidatePath("/admin/finanzas");
  return { ok: true };
}

export async function payMorganShareAction(role: string, key: string, reference: string): Promise<ActionResult> {
  const v = await director();
  if ("error" in v) return { ok: false, error: v.error };
  const r = z.object({ role: z.enum(["amante", "colaborador"]), key: z.uuid(), reference: z.string().trim().min(3).max(120) }).safeParse({ role, key, reference });
  if (!r.success) return { ok: false, error: "Escribe la referencia del pago." };
  const paid = await payShares(r.data.role, r.data.key, r.data.reference);
  if (!paid) return { ok: false, error: "No hay nada pendiente para esa persona." };
  await audit(v.id, "morgan.pay", r.data.key, { role: r.data.role, cents: paid.cents, reference: r.data.reference });
  if (r.data.role === "amante") await notifyFinance(paid.userId, "La casa te ha pagado tu parte", `${formatEuros(paid.cents)} por tu gestión. Referencia: ${r.data.reference}.`, "/studio/finanzas");
  revalidatePath("/admin/finanzas");
  return { ok: true };
}
