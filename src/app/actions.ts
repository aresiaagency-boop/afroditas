"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { classifySource, composePrompt, SOURCE_MAX_BYTES, SOURCE_TEXT_MAX, type SourceCard } from "@/lib/studio/source";
import { AGENTS, type AgentId } from "@/lib/agents/catalog";
import { runAgent } from "@/lib/agents/run";
import { guard, safetyError } from "@/lib/auth/guard";
import { ADULT_COOKIE, ADULT_MAX_AGE } from "@/lib/auth/cookies";
import { dropAllPasses } from "@/lib/auth/portal-pass";
import { destroySession, getPerson } from "@/lib/auth/session";
import { q, q1 } from "@/lib/db";
import { isSimulation } from "@/lib/env";
import { emitEvent } from "@/lib/events";
import { higgsfieldConfigured, pollGeneration, submitGeneration, type MediaKind } from "@/lib/integrations/higgsfield";
import { audit } from "@/lib/repos/admin";
import { openConversation, sendMessage } from "@/lib/repos/messaging";
import { canViewPost } from "@/lib/repos/social";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const uuid = z.uuid();
const alias = z.string().regex(/^[a-z0-9_.]{3,24}$/);

/* ── Sesión y mayoría de edad ───────────────────────────────── */
export async function confirmAdult(): Promise<void> {
  // Legible desde el navegador (no es un secreto: vale «1»): la portada estática decide con ella, antes
  // de pintar, si enseña la puerta de edad. El servidor la sigue comprobando en cada página con sesión.
  (await cookies()).set(ADULT_COOKIE, "1", {
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADULT_MAX_AGE,
  });
  const viewer = await getPerson();
  if (viewer) {
    await q(`UPDATE users SET adult_declared_at = coalesce(adult_declared_at, now()) WHERE id = $1::uuid`, [viewer.id]);
    await q(`INSERT INTO consents (user_id, kind) VALUES ($1::uuid, 'adult_content') ON CONFLICT DO NOTHING`, [viewer.id]);
  }
}

export async function logout(): Promise<void> {
  await destroySession();
  await dropAllPasses();
  redirect("/");
}

/* ── Red social ─────────────────────────────────────────────── */
export async function toggleReaction(postId: string): Promise<ActionResult<{ reacted: boolean; count: number }>> {
  const v = await guard("post.react", 120);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(postId).success || !(await canViewPost(postId, v))) return { ok: false, error: "No puedes reaccionar a esta publicación." };
  const removed = await q1(`DELETE FROM reactions WHERE post_id = $1::uuid AND user_id = $2::uuid RETURNING post_id`, [postId, v.id]);
  if (!removed) await q(`INSERT INTO reactions (post_id, user_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING`, [postId, v.id]);
  const c = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM reactions WHERE post_id = $1::uuid`, [postId]);
  return { ok: true, reacted: !removed, count: c?.n ?? 0 };
}

export async function toggleSave(postId: string): Promise<ActionResult<{ saved: boolean }>> {
  const v = await guard("post.react", 120);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(postId).success || !(await canViewPost(postId, v))) return { ok: false, error: "No puedes guardar esta publicación." };
  const col = await q1<{ id: string }>(
    `INSERT INTO collections (owner_id, name) VALUES ($1::uuid, 'Favoritos')
     ON CONFLICT (owner_id, name) DO UPDATE SET name = excluded.name RETURNING id`,
    [v.id],
  );
  const removed = await q1(
    `DELETE FROM collection_items ci USING collections c
      WHERE ci.collection_id = c.id AND c.owner_id = $2::uuid AND ci.post_id = $1::uuid RETURNING ci.post_id`,
    [postId, v.id],
  );
  if (!removed) await q(`INSERT INTO collection_items (collection_id, post_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING`, [col!.id, postId]);
  revalidatePath("/colecciones");
  return { ok: true, saved: !removed };
}

export async function addComment(postId: string, body: string): Promise<ActionResult<{ held: boolean }>> {
  const v = await guard("comment.create", 12);
  if ("error" in v) return { ok: false, error: v.error };
  const text = z.string().trim().min(1).max(600).safeParse(body);
  if (!text.success) return { ok: false, error: "Escribe entre 1 y 600 caracteres." };
  if (!uuid.safeParse(postId).success || !(await canViewPost(postId, v))) return { ok: false, error: "No puedes comentar esta publicación." };
  const bad = safetyError(text.data);
  if (bad) return { ok: false, error: bad };
  // Comentarios moderados: los enlaces y datos de contacto quedan retenidos para revisión.
  const held = /(https?:\/\/|www\.|\b\d{9,}\b|@\w+\.\w+)/i.test(text.data);
  await q(`INSERT INTO comments (post_id, author_id, body, status) VALUES ($1::uuid, $2::uuid, $3, $4)`, [postId, v.id, text.data, held ? "held" : "visible"]);
  if (held) await emitEvent("CONTENT_REVIEW_REQUIRED", v.id, { target: "comment", postId });
  revalidatePath("/feed");
  return { ok: true, held };
}

export async function toggleFollow(targetAlias: string): Promise<ActionResult<{ following: boolean }>> {
  const v = await guard("post.react", 60);
  if ("error" in v) return { ok: false, error: v.error };
  if (!alias.safeParse(targetAlias).success) return { ok: false, error: "Perfil no válido." };
  const target = await q1<{ user_id: string }>(
    `SELECT pr.user_id FROM profiles pr JOIN users u ON u.id = pr.user_id
      WHERE pr.alias = $1 AND u.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = pr.user_id AND b.blocked_id = $2::uuid) OR (b.blocker_id = $2::uuid AND b.blocked_id = pr.user_id))`,
    [targetAlias, v.id],
  );
  if (!target || target.user_id === v.id) return { ok: false, error: "No puedes seguir este perfil." };
  const removed = await q1(`DELETE FROM follows WHERE follower_id = $1::uuid AND followee_id = $2::uuid RETURNING follower_id`, [v.id, target.user_id]);
  if (!removed) {
    await q(`INSERT INTO follows (follower_id, followee_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING`, [v.id, target.user_id]);
    await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'follow', 'Nuevo seguidor', $2, '/studio')`, [target.user_id, `${v.displayName} empezó a seguirte.`]);
  }
  revalidatePath(`/perfil/${targetAlias}`);
  return { ok: true, following: !removed };
}

export async function toggleSubscription(targetAlias: string): Promise<ActionResult<{ subscribed: boolean }>> {
  const v = await guard("contact.request", 10);
  if ("error" in v) return { ok: false, error: v.error };
  // Las suscripciones mueven dinero: sin pasarela de pago conectada solo existen en simulación.
  if (!isSimulation) return { ok: false, error: "Las suscripciones se activarán cuando la pasarela de pago esté conectada." };
  if (!alias.safeParse(targetAlias).success) return { ok: false, error: "Perfil no válido." };
  const pro = await q1<{ user_id: string }>(`SELECT pr.user_id FROM profiles pr JOIN users u ON u.id = pr.user_id WHERE pr.alias = $1 AND u.role = 'professional'`, [targetAlias]);
  if (!pro) return { ok: false, error: "Perfil no válido." };
  const existing = await q1<{ status: string }>(`SELECT status FROM subscriptions WHERE member_id = $1::uuid AND pro_id = $2::uuid`, [v.id, pro.user_id]);
  const subscribed = existing?.status !== "active";
  await q(
    `INSERT INTO subscriptions (member_id, pro_id, status, price_cents) VALUES ($1::uuid, $2::uuid, $3, 1900)
     ON CONFLICT (member_id, pro_id) DO UPDATE SET status = excluded.status, since = now()`,
    [v.id, pro.user_id, subscribed ? "active" : "cancelled"],
  );
  if (subscribed) {
    await q(`INSERT INTO earnings (pro_id, source, amount_cents, note) VALUES ($1::uuid, 'subscription', 1900, 'Suscripción (simulación)')`, [pro.user_id]);
    await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'subscription', 'Nuevo suscriptor', $2, '/studio')`, [pro.user_id, `${v.displayName} se suscribió a tu contenido.`]);
  }
  await emitEvent("SUBSCRIPTION_CHANGED", v.id, { proId: pro.user_id, status: subscribed ? "active" : "cancelled" });
  revalidatePath(`/perfil/${targetAlias}`);
  return { ok: true, subscribed };
}

const postSchema = z.object({
  caption: z.string().trim().min(1, "Escribe un texto para la publicación.").max(1200),
  kind: z.enum(["photo", "reel", "story"]),
  visibility: z.enum(["public", "followers", "subscribers"]),
  rating: z.enum(["abierto", "sexual", "explicito"]).default("abierto"),
});

export async function createPost(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("post.create", 10, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = postSchema.safeParse({ caption: form.get("caption"), kind: form.get("kind"), visibility: form.get("visibility"), rating: form.get("rating") ?? undefined });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los campos." };
  // Lo sexual y lo explícito no se publica en abierto: va a su colección, que solo ven sus suscriptores.
  if (parsed.data.rating !== "abierto" && parsed.data.visibility !== "subscribers") {
    return { ok: false, error: "Las colecciones Sexual y Explícita son solo para suscriptores. Cambia «Quién la ve» o deja la publicación en abierto." };
  }
  const bad = safetyError(parsed.data.caption);
  if (bad) {
    await emitEvent("SECURITY_ALERT", v.id, { kind: "blocked_post" });
    return { ok: false, error: bad };
  }
  // Sin verificación de edad independiente, la publicación espera revisión humana.
  const status = v.ageVerified ? "published" : "pending_review";
  const row = await q1<{ id: string }>(
    `INSERT INTO posts (author_id, kind, caption, visibility, media_seed, status, rating, expires_at)
     VALUES ($1::uuid, $2::text, $3, $4, $5, $6, $7, CASE WHEN $2::text = 'story' THEN now() + interval '24 hours' END) RETURNING id`,
    [v.id, parsed.data.kind, parsed.data.caption, parsed.data.visibility, `post-${v.alias}-${Date.now()}`, status, parsed.data.rating],
  );
  await emitEvent(status === "published" ? "CONTENT_APPROVED" : "CONTENT_REVIEW_REQUIRED", v.id, { postId: row!.id });
  revalidatePath("/feed");
  revalidatePath(`/perfil/${v.alias}`);
  return { ok: true };
}

/* ── Mensajes y solicitudes ─────────────────────────────────── */
export async function sendMessageAction(conversationId: string, body: string, aiDrafted = false): Promise<ActionResult> {
  const v = await guard("message.send", 30);
  if ("error" in v) return { ok: false, error: v.error };
  const text = z.string().trim().min(1).max(2000).safeParse(body);
  if (!uuid.safeParse(conversationId).success || !text.success) return { ok: false, error: "Escribe un mensaje de hasta 2000 caracteres." };
  const bad = safetyError(text.data);
  if (bad) return { ok: false, error: bad };
  // Solo una profesional puede marcar un mensaje como redactado con IA.
  const sent = await sendMessage(conversationId, v.id, text.data, aiDrafted && v.role === "professional");
  if (!sent) return { ok: false, error: "No se pudo enviar. La conversación no está disponible." };
  revalidatePath(`/mensajes/${conversationId}`);
  return { ok: true };
}

export async function startConversation(proAlias: string): Promise<void> {
  const v = await guard("contact.request", 10);
  if ("error" in v) redirect("/entrar");
  if (!alias.safeParse(proAlias).success) redirect("/explorar");
  const id = await openConversation(v.id, proAlias);
  redirect(id ? `/mensajes/${id}` : `/perfil/${proAlias}`);
}

const requestSchema = z.object({
  proAlias: alias,
  serviceId: uuid.optional(),
  preferredAt: z.string().optional(),
  note: z.string().trim().max(600).default(""),
});

export async function createContactRequest(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("contact.request", 5, 3600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = requestSchema.safeParse({
    proAlias: form.get("proAlias"),
    serviceId: form.get("serviceId") || undefined,
    preferredAt: form.get("preferredAt") || undefined,
    note: form.get("note") ?? "",
  });
  if (!parsed.success) return { ok: false, error: "Revisa los datos de la solicitud." };
  const bad = safetyError(parsed.data.note);
  if (bad) return { ok: false, error: bad };
  const when = parsed.data.preferredAt ? new Date(parsed.data.preferredAt) : null;
  if (when && (Number.isNaN(when.getTime()) || when.getTime() < Date.now())) return { ok: false, error: "Elige una fecha futura." };
  const pro = await q1<{ user_id: string }>(
    `SELECT pr.user_id FROM profiles pr JOIN users u ON u.id = pr.user_id
      WHERE pr.alias = $1 AND u.role = 'professional' AND u.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = pr.user_id AND b.blocked_id = $2::uuid) OR (b.blocker_id = $2::uuid AND b.blocked_id = pr.user_id))`,
    [parsed.data.proAlias, v.id],
  );
  if (!pro) return { ok: false, error: "Este perfil no admite solicitudes." };
  // El servicio debe pertenecer a esa profesional (anti-IDOR).
  const service = parsed.data.serviceId
    ? await q1<{ id: string }>(`SELECT id FROM services WHERE id = $1::uuid AND pro_id = $2::uuid`, [parsed.data.serviceId, pro.user_id])
    : undefined;
  await q(
    `INSERT INTO contact_requests (pro_id, member_id, service_id, preferred_at, note) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::timestamptz, $5)`,
    [pro.user_id, v.id, service?.id ?? null, when?.toISOString() ?? null, parsed.data.note],
  );
  await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'request', 'Nueva solicitud de contacto', $2, '/studio')`, [pro.user_id, `${v.displayName} te envió una solicitud.`]);
  return { ok: true };
}

export async function respondRequest(requestId: string, decision: "accepted" | "declined"): Promise<ActionResult> {
  const v = await guard("agenda.manage");
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(requestId).success || !["accepted", "declined"].includes(decision)) return { ok: false, error: "Solicitud no válida." };
  const req = await q1<{ member_id: string }>(
    `UPDATE contact_requests SET status = $3 WHERE id = $1::uuid AND pro_id = $2::uuid AND status = 'new' RETURNING member_id`,
    [requestId, v.id, decision],
  );
  if (!req) return { ok: false, error: "Esta solicitud ya no está pendiente." };
  if (decision === "accepted") {
    await q(`INSERT INTO conversations (pro_id, member_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT (pro_id, member_id) DO NOTHING`, [v.id, req.member_id]);
    await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'request', $2, 'Ya podéis hablar por mensajes.', '/mensajes')`, [req.member_id, `${v.displayName} aceptó tu solicitud`]);
  }
  revalidatePath("/studio");
  return { ok: true };
}

/* ── Agenda y disponibilidad ────────────────────────────────── */
const apptSchema = z.object({
  title: z.string().trim().min(2).max(120),
  startsAt: z.string().min(1),
  durationMin: z.coerce.number().int().min(15).max(4320),
  place: z.string().trim().max(160).default(""),
  amount: z.coerce.number().min(0).max(100000).default(0),
});

export async function createAppointment(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("agenda.manage");
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = apptSchema.safeParse({
    title: form.get("title"), startsAt: form.get("startsAt"), durationMin: form.get("durationMin"),
    place: form.get("place") ?? "", amount: form.get("amount") || 0,
  });
  if (!parsed.success) return { ok: false, error: "Revisa título, fecha y duración." };
  const start = new Date(parsed.data.startsAt);
  if (Number.isNaN(start.getTime())) return { ok: false, error: "La fecha no es válida." };
  const end = new Date(start.getTime() + parsed.data.durationMin * 60_000);
  const clash = await q1<{ title: string }>(
    `SELECT title FROM appointments WHERE pro_id = $1::uuid AND status IN ('pending','confirmed') AND starts_at < $3::timestamptz AND ends_at > $2::timestamptz LIMIT 1`,
    [v.id, start.toISOString(), end.toISOString()],
  );
  if (clash) return { ok: false, error: `Se solapa con «${clash.title}». Elige otra hora.` };
  await q(
    `INSERT INTO appointments (pro_id, title, starts_at, ends_at, place_note, amount_cents) VALUES ($1::uuid, $2, $3::timestamptz, $4::timestamptz, $5, $6::int)`,
    [v.id, parsed.data.title, start.toISOString(), end.toISOString(), parsed.data.place, Math.round(parsed.data.amount * 100)],
  );
  revalidatePath("/studio");
  return { ok: true };
}

export async function setAppointmentStatus(appointmentId: string, status: "confirmed" | "done" | "cancelled"): Promise<ActionResult> {
  const v = await guard("agenda.manage");
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(appointmentId).success || !["confirmed", "done", "cancelled"].includes(status)) return { ok: false, error: "Cita no válida." };
  const row = await q1<{ amount_cents: number; title: string }>(
    `UPDATE appointments SET status = $3 WHERE id = $1::uuid AND pro_id = $2::uuid AND status IN ('pending','confirmed') RETURNING amount_cents, title`,
    [appointmentId, v.id, status],
  );
  if (!row) return { ok: false, error: "Esta cita ya está cerrada." };
  if (status === "done" && row.amount_cents > 0) {
    // Registro privado de la profesional: la plataforma no cobra ni intermedia este importe.
    await q(`INSERT INTO earnings (pro_id, source, amount_cents, note) VALUES ($1::uuid, 'appointment', $2::int, $3)`, [v.id, row.amount_cents, row.title]);
  }
  revalidatePath("/studio");
  return { ok: true };
}

export async function setAvailableNow(available: boolean): Promise<ActionResult> {
  const v = await guard("agenda.manage");
  if ("error" in v) return { ok: false, error: v.error };
  await q(`UPDATE profiles SET available_now = $2::boolean WHERE user_id = $1::uuid`, [v.id, !!available]);
  revalidatePath("/studio");
  return { ok: true };
}

/* ── Agentes de IA ──────────────────────────────────────────── */
export async function runAgentAction(agentId: string, input: string): Promise<ActionResult<{ output: string; provider: string }>> {
  const v = await guard("agent.run", 10, 300);
  if ("error" in v) return { ok: false, error: v.error };
  if (!(agentId in AGENTS)) return { ok: false, error: "Agente no reconocido." };
  const text = z.string().trim().min(4, "Cuéntale al agente qué necesitas.").max(2000).safeParse(input);
  if (!text.success) return { ok: false, error: text.error.issues[0]?.message ?? "Texto no válido." };
  const res = await runAgent(agentId as AgentId, v.id, text.data);
  if (!res.ok) {
    if (res.code === "blocked") await emitEvent("SECURITY_ALERT", v.id, { kind: "blocked_agent_input", agent: agentId });
    return { ok: false, error: res.error };
  }
  revalidatePath("/studio/agentes");
  return { ok: true, output: res.output, provider: res.provider };
}

export async function setAgentTaskStatus(taskId: string, status: "approved" | "dismissed"): Promise<ActionResult> {
  const v = await guard("agent.run", 60);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(taskId).success || !["approved", "dismissed"].includes(status)) return { ok: false, error: "Tarea no válida." };
  await q(`UPDATE agent_tasks SET status = $3 WHERE id = $1::uuid AND pro_id = $2::uuid`, [taskId, v.id, status]);
  revalidatePath("/studio/agentes");
  return { ok: true };
}

/* ── Estudio audiovisual ────────────────────────────────────── */
const sourceSchema = z.object({
  name: z.string().trim().min(1).max(160),
  mime: z.string().trim().max(120),
  bytes: z.number().int().min(1).max(SOURCE_MAX_BYTES),
  sha256: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
  width: z.number().int().min(1).max(20000).nullable(),
  height: z.number().int().min(1).max(20000).nullable(),
  seconds: z.number().int().min(0).max(86400).nullable(),
});

export async function requestMedia(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("media.generate", 6, 600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z
    .object({ kind: z.enum(["image", "video", "storyboard", "cover"]), prompt: z.string().trim().min(8, "Describe la pieza con algo más de detalle.").max(1200) })
    .safeParse({ kind: form.get("kind"), prompt: form.get("prompt") });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa la descripción." };
  // El archivo del que parte la pieza, si lo hay. Aquí solo llega su ficha: el archivo no sale del dispositivo de ella.
  let source: SourceCard | null = null;
  let sourceText = "";
  if (form.get("sourceName")) {
    const num = (k: string) => (form.get(k) ? Number(form.get(k)) : null);
    const s = sourceSchema.safeParse({
      name: form.get("sourceName"), mime: form.get("sourceMime") ?? "", bytes: Number(form.get("sourceBytes")), sha256: form.get("sourceSha256") || null,
      width: num("sourceWidth"), height: num("sourceHeight"), seconds: num("sourceSeconds"),
    });
    if (!s.success) return { ok: false, error: "No he podido leer la ficha del archivo. Quítalo y vuelve a adjuntarlo." };
    // Qué es lo decide el servidor a partir del nombre y el tipo, no lo que diga el formulario.
    source = { ...s.data, kind: classifySource(s.data.name, s.data.mime) };
    if (source.kind === "texto") sourceText = String(form.get("sourceText") ?? "").slice(0, SOURCE_TEXT_MAX);
  }
  const prompt = composePrompt(parsed.data.prompt, source, sourceText);
  const bad = safetyError(`${prompt} ${source?.name ?? ""}`);
  if (bad) return { ok: false, error: bad };
  if (form.get("rights") !== "on") return { ok: false, error: "Confirma que tienes los derechos de imagen de todo lo que aparece." };

  const kind = parsed.data.kind as MediaKind;
  const real = higgsfieldConfigured(kind);
  const job = await q1<{ id: string }>(
    `INSERT INTO media_jobs (owner_id, kind, prompt, provider, status, source_kind, source_name, source_mime, source_bytes, source_sha256, source_width, source_height, source_seconds)
     VALUES ($1::uuid, $2, $3, $4, 'queued', $5, $6, $7, $8::bigint, $9, $10::int, $11::int, $12::int) RETURNING id`,
    [v.id, kind, prompt, real ? "higgsfield" : "simulation", source?.kind ?? null, source?.name ?? null, source?.mime ?? null, source?.bytes ?? null, source?.sha256 ?? null, source?.width ?? null, source?.height ?? null, source?.seconds ?? null],
  );
  await q(`INSERT INTO consents (user_id, kind) VALUES ($1::uuid, 'image_rights') ON CONFLICT (user_id, kind) DO UPDATE SET granted_at = now(), revoked_at = NULL`, [v.id]);
  if (real) {
    try {
      const { requestId } = await submitGeneration(kind, prompt);
      await q(`UPDATE media_jobs SET status = 'running', provider_request_id = $2, updated_at = now() WHERE id = $1::uuid`, [job!.id, requestId]);
    } catch (e) {
      await q(`UPDATE media_jobs SET status = 'failed', error = $2, updated_at = now() WHERE id = $1::uuid`, [job!.id, e instanceof Error ? e.message : "Error del proveedor"]);
    }
  } else {
    await q(`UPDATE media_jobs SET status = 'running', updated_at = now() WHERE id = $1::uuid`, [job!.id]);
  }
  await emitEvent("MEDIA_GENERATION_REQUESTED", v.id, { jobId: job!.id, kind });
  revalidatePath("/studio/contenido");
  return { ok: true };
}

/** Avanza los trabajos en curso del propietario: un sondeo corto, nunca una espera abierta. */
export async function refreshMediaJobs(): Promise<ActionResult<{ changed: number }>> {
  const v = await guard("media.generate", 30);
  if ("error" in v) return { ok: false, error: v.error };
  const running = await q<{ id: string; provider: string; provider_request_id: string | null; age: number }>(
    `SELECT id, provider, provider_request_id, extract(epoch FROM now() - updated_at)::int AS age
       FROM media_jobs WHERE owner_id = $1::uuid AND status IN ('queued','running') ORDER BY created_at LIMIT 5`,
    [v.id],
  );
  let changed = 0;
  for (const job of running) {
    if (job.provider === "simulation") {
      if (job.age >= 6) {
        await q(`UPDATE media_jobs SET status = 'completed', result_seed = $2, updated_at = now() WHERE id = $1::uuid`, [job.id, `job-${job.id}`]);
        await emitEvent("MEDIA_GENERATION_COMPLETED", v.id, { jobId: job.id });
        changed++;
      }
    } else if (job.provider_request_id) {
      try {
        const res = await pollGeneration(job.provider_request_id);
        if (res.status !== "running" && res.status !== "queued") {
          await q(`UPDATE media_jobs SET status = $2, result_url = $3, updated_at = now() WHERE id = $1::uuid`, [job.id, res.status, res.url]);
          if (res.status === "completed") await emitEvent("MEDIA_GENERATION_COMPLETED", v.id, { jobId: job.id });
          changed++;
        }
      } catch {
        // El proveedor no respondió: se reintenta en el siguiente sondeo.
      }
    }
  }
  if (changed) revalidatePath("/studio/contenido");
  return { ok: true, changed };
}

/* ── Seguridad del usuario ──────────────────────────────────── */
export async function reportTarget(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const v = await guard("report.create", 10, 3600);
  if ("error" in v) return { ok: false, error: v.error };
  const parsed = z
    .object({
      targetType: z.enum(["post", "comment", "profile", "message"]),
      targetId: uuid,
      reason: z.enum(["minor_suspected", "coercion", "non_consensual", "spam", "impersonation", "other"]),
      detail: z.string().trim().max(600).default(""),
    })
    .safeParse({ targetType: form.get("targetType"), targetId: form.get("targetId"), reason: form.get("reason"), detail: form.get("detail") ?? "" });
  if (!parsed.success) return { ok: false, error: "Elige un motivo para la denuncia." };
  const row = await q1<{ id: string }>(
    `INSERT INTO reports (reporter_id, target_type, target_id, reason, detail) VALUES ($1::uuid, $2, $3::uuid, $4, $5) RETURNING id`,
    [v.id, parsed.data.targetType, parsed.data.targetId, parsed.data.reason, parsed.data.detail],
  );
  const urgent = ["minor_suspected", "coercion", "non_consensual"].includes(parsed.data.reason);
  if (urgent && parsed.data.targetType === "post") {
    // Ante sospecha grave, el contenido se retira de inmediato hasta la revisión humana.
    await q(`UPDATE posts SET status = 'pending_review' WHERE id = $1::uuid`, [parsed.data.targetId]);
  }
  await emitEvent("MODERATION_CASE_CREATED", v.id, { reportId: row!.id, reason: parsed.data.reason, urgent });
  return { ok: true };
}

export async function blockUser(targetAlias: string): Promise<ActionResult> {
  const v = await guard("report.create", 20, 3600);
  if ("error" in v) return { ok: false, error: v.error };
  if (!alias.safeParse(targetAlias).success) return { ok: false, error: "Perfil no válido." };
  const target = await q1<{ user_id: string }>(`SELECT user_id FROM profiles WHERE alias = $1`, [targetAlias]);
  if (!target || target.user_id === v.id) return { ok: false, error: "Perfil no válido." };
  await q(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING`, [v.id, target.user_id]);
  await q(`DELETE FROM follows WHERE (follower_id = $1::uuid AND followee_id = $2::uuid) OR (follower_id = $2::uuid AND followee_id = $1::uuid)`, [v.id, target.user_id]);
  revalidatePath("/feed");
  return { ok: true };
}

export async function markNotificationsRead(): Promise<void> {
  const v = await getPerson();
  if (!v) return;
  await q(`UPDATE notifications SET read_at = now() WHERE user_id = $1::uuid AND read_at IS NULL`, [v.id]);
  revalidatePath("/notificaciones");
}

export async function setProfilePrivate(isPrivate: boolean): Promise<ActionResult> {
  const v = await guard("report.create", 20);
  if ("error" in v) return { ok: false, error: v.error };
  await q(`UPDATE profiles SET is_private = $2::boolean WHERE user_id = $1::uuid`, [v.id, !!isPrivate]);
  return { ok: true };
}

export async function requestMyData(kind: "export" | "deletion"): Promise<ActionResult> {
  const v = await guard("report.create", 3, 86400);
  if ("error" in v) return { ok: false, error: v.error };
  if (kind !== "export" && kind !== "deletion") return { ok: false, error: "Petición no válida." };
  await q(`INSERT INTO data_requests (user_id, kind) VALUES ($1::uuid, $2)`, [v.id, kind]);
  await emitEvent(kind === "export" ? "DATA_EXPORT_REQUESTED" : "DATA_DELETION_REQUESTED", v.id, {});
  await audit(v.id, `data.${kind}`, v.alias);
  return { ok: true };
}

/* ── Administración ─────────────────────────────────────────── */
export async function resolveReport(reportId: string, outcome: "actioned" | "dismissed"): Promise<ActionResult> {
  const v = await guard("moderation.act", 120);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(reportId).success || !["actioned", "dismissed"].includes(outcome)) return { ok: false, error: "Caso no válido." };
  const row = await q1<{ target_type: string; target_id: string }>(
    `UPDATE reports SET status = $2 WHERE id = $1::uuid AND status = 'open' RETURNING target_type, target_id`,
    [reportId, outcome],
  );
  if (!row) return { ok: false, error: "El caso ya estaba cerrado." };
  if (outcome === "actioned") {
    if (row.target_type === "post") await q(`UPDATE posts SET status = 'rejected' WHERE id = $1::uuid`, [row.target_id]);
    if (row.target_type === "comment") await q(`UPDATE comments SET status = 'hidden' WHERE id = $1::uuid`, [row.target_id]);
    if (row.target_type === "profile") await q(`UPDATE users SET status = 'suspended' WHERE id = $1::uuid AND role <> 'admin'`, [row.target_id]);
  }
  await audit(v.id, `report.${outcome}`, `${row.target_type}:${row.target_id}`);
  revalidatePath("/admin");
  return { ok: true };
}

export async function setUserStatus(userId: string, status: "active" | "suspended"): Promise<ActionResult> {
  const v = await guard("moderation.act", 60);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(userId).success || !["active", "suspended"].includes(status)) return { ok: false, error: "Usuario no válido." };
  if (userId === v.id) return { ok: false, error: "No puedes suspender tu propia cuenta." };
  await q(`UPDATE users SET status = $2 WHERE id = $1::uuid AND role <> 'admin'`, [userId, status]);
  await audit(v.id, `user.${status}`, userId);
  if (status === "suspended") await emitEvent("SECURITY_ALERT", userId, { kind: "account_suspended" });
  revalidatePath("/admin");
  return { ok: true };
}

export async function verifyProfessional(userId: string): Promise<ActionResult> {
  const v = await guard("moderation.act", 60);
  if ("error" in v) return { ok: false, error: v.error };
  if (!uuid.safeParse(userId).success) return { ok: false, error: "Usuario no válido." };
  // Acto humano: el administrador declara haber comprobado edad e identidad por un medio independiente.
  await q(`UPDATE users SET age_verified_at = coalesce(age_verified_at, now()) WHERE id = $1::uuid AND role = 'professional'`, [userId]);
  await q(`UPDATE profiles SET verified = true WHERE user_id = $1::uuid`, [userId]);
  await audit(v.id, "profile.verify", userId, { method: "manual_review" });
  await emitEvent("ACCOUNT_VERIFIED", userId, {});
  revalidatePath("/admin");
  return { ok: true };
}
