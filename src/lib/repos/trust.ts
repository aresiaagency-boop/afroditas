import "server-only";
import { q, q1 } from "@/lib/db";
import { amadoTrust, amanteTrust, type AmadoTrustInput, type AmanteTrustInput, type Trust } from "@/lib/temples/trust";

/**
 * Conformidad y puntuación de confianza.
 *
 * Reglas que este archivo hace cumplir:
 *  - Una conformidad la da solo una de las dos partes del encuentro, una sola vez, y nadie lee la de otro.
 *  - La puntuación se calcula al leer, con proporciones: ninguna consulta de aquí cuenta encuentros.
 *  - Una Amante solo recibe la puntuación de los Amados que le han encendido una llama.
 */

/** Denuncias contra una cuenta a las que moderación dio la razón: su perfil o algo que publicó o escribió. */
const UPHELD = (userCol: string) => `(SELECT count(*)::int FROM reports r
   WHERE r.status = 'actioned' AND (
        (r.target_type = 'profile' AND r.target_id = ${userCol})
     OR (r.target_type = 'post' AND EXISTS (SELECT 1 FROM posts x WHERE x.id = r.target_id AND x.author_id = ${userCol}))
     OR (r.target_type = 'comment' AND EXISTS (SELECT 1 FROM comments x WHERE x.id = r.target_id AND x.author_id = ${userCol}))
     OR (r.target_type = 'message' AND EXISTS (SELECT 1 FROM messages x WHERE x.id = r.target_id AND x.sender_id = ${userCol}))))`;

/** Proporción de respuestas afirmativas recibidas, de 0 a 1. Es una media: no depende de cuántas haya. */
const CONFORMITY = (userCol: string) =>
  `(SELECT avg((c.as_agreed::int + c.respectful::int + c.punctual::int) / 3.0)::float8 FROM conformities c WHERE c.subject_id = ${userCol})`;

const AGE_DAYS = `floor(extract(epoch FROM now() - u.created_at) / 86400)::int`;

/** Mediana de minutos entre el mensaje de la otra persona y su contestación, en los últimos 90 días. Solo usa las horas, no el texto. */
const REPLY_MINUTES = (userCol: string) => `(SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY t.mins)::float8 FROM (
     SELECT m.sender_id, lag(m.sender_id) OVER w AS prev, extract(epoch FROM m.created_at - lag(m.created_at) OVER w) / 60 AS mins
       FROM messages m JOIN conversations cv ON cv.id = m.conversation_id
      WHERE cv.pro_id = ${userCol} AND m.created_at > now() - interval '90 days'
     WINDOW w AS (PARTITION BY m.conversation_id ORDER BY m.created_at, m.id)) t
   WHERE t.sender_id = ${userCol} AND t.prev IS NOT NULL AND t.prev <> ${userCol})`;

type AmanteRow = { id: string; verified: boolean; profile_done: number; reply_minutes: number | null; conformity: number | null; age_days: number; upheld: number };

export async function amanteTrustInputs(ids: string[]): Promise<Map<string, AmanteTrustInput>> {
  const out = new Map<string, AmanteTrustInput>();
  if (ids.length === 0) return out;
  const rows = await q<AmanteRow>(
    `SELECT u.id, (u.age_verified_at IS NOT NULL) AS verified,
            ((pr.bio <> '')::int + (pr.city <> '')::int + (pr.universe IS NOT NULL)::int + (cardinality(pr.languages) > 0)::int
              + ((SELECT count(*) FROM experience_choices ec WHERE ec.user_id = u.id) >= 3)::int) AS profile_done,
            ${REPLY_MINUTES("u.id")} AS reply_minutes, ${CONFORMITY("u.id")} AS conformity, ${AGE_DAYS} AS age_days, ${UPHELD("u.id")} AS upheld
       FROM users u JOIN profiles pr ON pr.user_id = u.id
      WHERE u.id = ANY($1::uuid[]) AND u.role = 'professional'`,
    [ids],
  );
  for (const r of rows) {
    out.set(r.id, {
      verified: r.verified, profileComplete: r.profile_done / 5, replyMinutes: r.reply_minutes === null ? null : Number(r.reply_minutes),
      conformity: r.conformity === null ? null : Number(r.conformity), ageDays: r.age_days, upheldReports: r.upheld,
    });
  }
  return out;
}

export async function amanteTrustFor(ids: string[]): Promise<Map<string, Trust>> {
  const inputs = await amanteTrustInputs(ids);
  return new Map([...inputs].map(([id, i]) => [id, amanteTrust(i)]));
}

type AmadoRow = { id: string; conformity: number | null; age_days: number; active_plan: boolean; upheld: number };

export async function amadoTrustInputs(ids: string[]): Promise<Map<string, AmadoTrustInput>> {
  const out = new Map<string, AmadoTrustInput>();
  if (ids.length === 0) return out;
  const rows = await q<AmadoRow>(
    `SELECT u.id, ${CONFORMITY("u.id")} AS conformity, ${AGE_DAYS} AS age_days,
            EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id AND m.status = 'active' AND m.current_period_end > now()) AS active_plan,
            ${UPHELD("u.id")} AS upheld
       FROM users u WHERE u.id = ANY($1::uuid[]) AND u.role = 'member'`,
    [ids],
  );
  for (const r of rows) out.set(r.id, { conformity: r.conformity === null ? null : Number(r.conformity), ageDays: r.age_days, activePlan: r.active_plan, upheldReports: r.upheld });
  return out;
}

/**
 * Para una Amante: la puntuación de los Amados que le han encendido una llama, y de nadie más.
 * La lista de Amados sale de sus propias llamas; no se le puede pedir la de otra persona.
 */
export async function amadoTrustForAmante(proId: string): Promise<Map<string, Trust>> {
  const rows = await q<{ member_id: string }>(
    `SELECT f.member_id FROM flames f JOIN users u ON u.id = f.member_id AND u.status = 'active'
      WHERE f.pro_id = $1::uuid
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = $1::uuid AND b.blocked_id = f.member_id) OR (b.blocker_id = f.member_id AND b.blocked_id = $1::uuid))`,
    [proId],
  );
  const inputs = await amadoTrustInputs(rows.map((r) => r.member_id));
  return new Map([...inputs].map(([id, i]) => [id, amadoTrust(i)]));
}

/** La puntuación propia, con su desglose: cada cual ve cómo sale la suya. Administración no tiene. */
export async function ownTrust(viewer: { id: string; role: string }): Promise<Trust | null> {
  if (viewer.role === "professional") return (await amanteTrustFor([viewer.id])).get(viewer.id) ?? null;
  if (viewer.role === "member") {
    const input = (await amadoTrustInputs([viewer.id])).get(viewer.id);
    return input ? amadoTrust(input) : null;
  }
  return null;
}

/* ── Conformidad ────────────────────────────────────────────── */
export type ConformityAnswers = { asAgreed: boolean; respectful: boolean; punctual: boolean };

/**
 * Cada parte de un encuentro confirma una vez. Quien no es parte no puede, y repetir no cambia lo ya dicho.
 * El sujeto es siempre la otra parte del mismo encuentro: no se elige.
 */
export async function giveConformity(encounterId: string, authorId: string, a: ConformityAnswers): Promise<boolean> {
  const row = await q1(
    `INSERT INTO conformities (encounter_id, author_id, subject_id, as_agreed, respectful, punctual)
     SELECT e.id, $2::uuid, CASE WHEN e.pro_id = $2::uuid THEN e.member_id ELSE e.pro_id END, $3::boolean, $4::boolean, $5::boolean
       FROM encounters e WHERE e.id = $1::uuid AND (e.pro_id = $2::uuid OR e.member_id = $2::uuid)
     ON CONFLICT (encounter_id, author_id) DO NOTHING
     RETURNING encounter_id`,
    [encounterId, authorId, a.asAgreed, a.respectful, a.punctual],
  );
  return !!row;
}

/** Encuentros de esta conversación que quien mira ya ha confirmado. De la otra parte no se devuelve nada. */
export async function conformitiesGiven(conversationId: string, userId: string): Promise<string[]> {
  const rows = await q<{ encounter_id: string }>(
    `SELECT cf.encounter_id FROM conformities cf
       JOIN encounters e ON e.id = cf.encounter_id
       JOIN conversations c ON c.pro_id = e.pro_id AND c.member_id = e.member_id
      WHERE c.id = $1::uuid AND cf.author_id = $2::uuid AND (c.pro_id = $2::uuid OR c.member_id = $2::uuid)`,
    [conversationId, userId],
  );
  return rows.map((r) => r.encounter_id);
}
