import "server-only";
import { randomUUID } from "node:crypto";
import { q, q1 } from "@/lib/db";
import { sessionSecret } from "@/lib/env";
import { getRedside, REDSIDE_IDS } from "@/lib/redside/catalog";
import { buildAgreement, sealFor, sha256Hex, signatureFor, verifyAgreement, type AgreementCheck } from "@/lib/security/agreement";

/**
 * El Portal Rojo (en código, «redoor»): Las 33 Redside, propuestas y acuerdos.
 *
 * Reglas que este archivo hace cumplir en cada consulta:
 *  - Solo entra quien ha dado su consentimiento propio para El Portal Rojo. Un Amado, además, tiene que ser ULTRAVIP;
 *    una Amante, tener la edad verificada.
 *  - Dos personas solo se ven aquí si ya tienen match, y cada una ve de la otra únicamente lo que coincide.
 *  - Una propuesta la decide solo la Amante a la que va dirigida. Un acuerdo lo leen solo sus dos partes.
 */
export const CONSENT = (userCol: string) => `EXISTS (SELECT 1 FROM consents c WHERE c.user_id = ${userCol} AND c.kind = 'redoor' AND c.revoked_at IS NULL)`;
export const NOT_BLOCKED = (a: string, b: string) =>
  `NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ${a} AND b.blocked_id = ${b}) OR (b.blocker_id = ${b} AND b.blocked_id = ${a}))`;
const iso = (d: Date | string | null): string | null => (d == null ? null : new Date(d).toISOString());

export type RedoorAccess = {
  role: "admin" | "professional" | "member";
  ultravip: boolean;
  ultravipUntil: string | null;
  consent: boolean;
  ageVerified: boolean;
  /** Puede usar la sección: consentimiento dado y, según el rol, ULTRAVIP o edad verificada. */
  open: boolean;
};

export async function redoorAccess(userId: string): Promise<RedoorAccess | null> {
  const row = await q1<{ role: RedoorAccess["role"]; ultravip_until: Date | null; ultravip: boolean; age_verified: boolean; consent: boolean }>(
    `SELECT u.role, u.ultravip_until, coalesce(u.ultravip_until > now(), false) AS ultravip, (u.age_verified_at IS NOT NULL) AS age_verified,
            ${CONSENT("u.id")} AS consent
       FROM users u WHERE u.id = $1::uuid AND u.status = 'active'`,
    [userId],
  );
  if (!row) return null;
  const allowed = row.role === "member" ? row.ultravip : row.role === "professional" ? row.age_verified : false;
  return { role: row.role, ultravip: row.ultravip, ultravipUntil: iso(row.ultravip_until), consent: row.consent, ageVerified: row.age_verified, open: allowed && row.consent };
}

export async function acceptRedoor(userId: string): Promise<void> {
  await q(
    `INSERT INTO consents (user_id, kind) VALUES ($1::uuid, 'redoor')
     ON CONFLICT (user_id, kind) DO UPDATE SET revoked_at = NULL, granted_at = now()`,
    [userId],
  );
}

/** Salir de El Portal Rojo: se retira el consentimiento, se borran sus elecciones y se cierran sus propuestas abiertas. */
export async function leaveRedoor(userId: string): Promise<void> {
  await q(`UPDATE consents SET revoked_at = now() WHERE user_id = $1::uuid AND kind = 'redoor' AND revoked_at IS NULL`, [userId]);
  await q(`DELETE FROM redside_choices WHERE user_id = $1::uuid`, [userId]);
  await q(`UPDATE redoor_proposals SET status = 'withdrawn', decided_at = now() WHERE member_id = $1::uuid AND status = 'pending'`, [userId]);
  await q(`UPDATE redoor_proposals SET status = 'declined', decided_at = now() WHERE pro_id = $1::uuid AND status = 'pending'`, [userId]);
}

export async function getRedsideChoices(userId: string): Promise<string[]> {
  const rows = await q<{ practice_id: string }>(`SELECT practice_id FROM redside_choices WHERE user_id = $1::uuid`, [userId]);
  const mine = new Set(rows.map((r) => r.practice_id));
  return REDSIDE_IDS.filter((id) => mine.has(id));
}

export async function setRedsideChoice(userId: string, practiceId: string, on: boolean): Promise<boolean> {
  if (!getRedside(practiceId)) return false;
  if (on) await q(`INSERT INTO redside_choices (user_id, practice_id) VALUES ($1::uuid, $2) ON CONFLICT DO NOTHING`, [userId, practiceId]);
  else await q(`DELETE FROM redside_choices WHERE user_id = $1::uuid AND practice_id = $2`, [userId, practiceId]);
  return true;
}

export type RedoorPartner = { userId: string; alias: string; displayName: string; shared: string[] };

/**
 * Con quién puede hablar en El Portal Rojo quien mira: personas con las que ya tiene match y que también están dentro.
 * De cada una solo sale lo que coincide con sus propias elecciones.
 */
export async function redoorPartners(viewer: { id: string; role: string }): Promise<RedoorPartner[]> {
  if (viewer.role !== "member" && viewer.role !== "professional") return [];
  const asMember = viewer.role === "member";
  const rows = await q<{ user_id: string; alias: string; display_name: string; shared: string[] | null }>(
    `SELECT u.id AS user_id, pr.alias, pr.display_name,
            (SELECT array_agg(rc.practice_id) FROM redside_choices rc
              WHERE rc.user_id = u.id AND rc.practice_id IN (SELECT practice_id FROM redside_choices WHERE user_id = $1::uuid)) AS shared
       FROM flames f
       JOIN users u ON u.id = ${asMember ? "f.pro_id" : "f.member_id"}
       JOIN profiles pr ON pr.user_id = u.id
      WHERE ${asMember ? "f.member_id" : "f.pro_id"} = $1::uuid AND f.matched_at IS NOT NULL
        AND u.status = 'active' AND u.role = $2
        AND ${asMember ? "u.age_verified_at IS NOT NULL" : "u.ultravip_until > now()"}
        AND ${CONSENT("u.id")} AND ${NOT_BLOCKED("$1::uuid", "u.id")}
      ORDER BY pr.display_name`,
    [viewer.id, asMember ? "professional" : "member"],
  );
  return rows.map((r) => {
    const shared = new Set(r.shared ?? []);
    return { userId: r.user_id, alias: r.alias, displayName: r.display_name, shared: REDSIDE_IDS.filter((id) => shared.has(id)) };
  });
}

export type ProposalStatus = "pending" | "accepted" | "declined" | "withdrawn";
export type RedoorProposal = {
  id: string;
  /** Qué papel tiene quien mira en esta propuesta. */
  side: "member" | "pro";
  otherAlias: string;
  otherName: string;
  idea: string;
  intensity: number;
  practiceIds: string[];
  acceptedIds: string[];
  status: ProposalStatus;
  createdAt: string;
  agreementId: string | null;
};

export async function listProposals(userId: string): Promise<RedoorProposal[]> {
  const rows = await q<{
    id: string; member_id: string; idea: string; intensity: number; practice_ids: string[]; accepted_ids: string[]; status: ProposalStatus;
    created_at: Date; member_alias: string; member_name: string; pro_alias: string; pro_name: string; agreement_id: string | null;
  }>(
    `SELECT p.id, p.member_id, p.idea, p.intensity, p.practice_ids, p.accepted_ids, p.status, p.created_at,
            pm.alias AS member_alias, pm.display_name AS member_name, pp.alias AS pro_alias, pp.display_name AS pro_name, a.id AS agreement_id
       FROM redoor_proposals p
       JOIN profiles pm ON pm.user_id = p.member_id
       JOIN profiles pp ON pp.user_id = p.pro_id
       LEFT JOIN redoor_agreements a ON a.proposal_id = p.id
      WHERE (p.member_id = $1::uuid OR (p.pro_id = $1::uuid AND p.status <> 'withdrawn'))
      ORDER BY (p.status = 'pending') DESC, p.created_at DESC LIMIT 40`,
    [userId],
  );
  return rows.map((r) => {
    const mine = r.member_id === userId;
    return {
      id: r.id,
      side: mine ? "member" : "pro",
      otherAlias: mine ? r.pro_alias : r.member_alias,
      otherName: mine ? r.pro_name : r.member_name,
      idea: r.idea,
      intensity: r.intensity,
      practiceIds: r.practice_ids.filter((id) => !!getRedside(id)),
      acceptedIds: r.accepted_ids.filter((id) => !!getRedside(id)),
      status: r.status,
      createdAt: iso(r.created_at)!,
      agreementId: r.agreement_id,
    };
  });
}

export type ProposeError = "closed" | "partner" | "practices" | "open" | "limit";

/** El Amado propone. Solo a una Amante con match y El Portal Rojo abierto, y solo prácticas en las que coinciden. */
export async function createProposal(
  memberId: string,
  proAlias: string,
  data: { idea: string; intensity: number; practiceIds: string[] },
): Promise<{ ok: true; id: string; proId: string } | { ok: false; reason: ProposeError }> {
  const access = await redoorAccess(memberId);
  if (!access || access.role !== "member" || !access.open) return { ok: false, reason: "closed" };
  const partner = (await redoorPartners({ id: memberId, role: "member" })).find((p) => p.alias === proAlias);
  if (!partner) return { ok: false, reason: "partner" };
  const ids = [...new Set(data.practiceIds)];
  if (ids.length < 1 || ids.length > 6 || ids.some((id) => !partner.shared.includes(id))) return { ok: false, reason: "practices" };
  const recent = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM redoor_proposals WHERE member_id = $1::uuid AND created_at > now() - interval '24 hours'`, [memberId]);
  if ((recent?.n ?? 0) >= 5) return { ok: false, reason: "limit" };
  const row = await q1<{ id: string }>(
    `INSERT INTO redoor_proposals (member_id, pro_id, idea, intensity, practice_ids)
     VALUES ($1::uuid, $2::uuid, $3, $4::smallint, $5::text[])
     ON CONFLICT (member_id, pro_id) WHERE status = 'pending' DO NOTHING
     RETURNING id`,
    [memberId, partner.userId, data.idea, data.intensity, ids],
  );
  if (!row) return { ok: false, reason: "open" };
  return { ok: true, id: row.id, proId: partner.userId };
}

export async function withdrawProposal(memberId: string, proposalId: string): Promise<boolean> {
  const row = await q1(`UPDATE redoor_proposals SET status = 'withdrawn', decided_at = now() WHERE id = $1::uuid AND member_id = $2::uuid AND status = 'pending' RETURNING id`, [
    proposalId, memberId,
  ]);
  return !!row;
}

/**
 * La Amante dispone. Puede decir que no sin dar motivo, o aceptar todas o parte de las prácticas con sus límites
 * y su palabra de seguridad. Al aceptar nace el acuerdo, todavía sin firmar.
 */
export async function decideProposal(
  proId: string,
  proposalId: string,
  decision: { accept: false } | { accept: true; acceptedIds: string[]; limits: string; safeWord: string },
): Promise<{ ok: true; memberId: string; agreementId: string | null } | { ok: false }> {
  const p = await q1<{ member_id: string; practice_ids: string[]; member_alias: string; pro_alias: string; member_ok: boolean }>(
    `SELECT p.member_id, p.practice_ids, pm.alias AS member_alias, pp.alias AS pro_alias,
            (um.status = 'active' AND um.ultravip_until > now() AND ${CONSENT("um.id")}) AS member_ok
       FROM redoor_proposals p
       JOIN users um ON um.id = p.member_id
       JOIN profiles pm ON pm.user_id = p.member_id
       JOIN profiles pp ON pp.user_id = p.pro_id
      WHERE p.id = $1::uuid AND p.pro_id = $2::uuid AND p.status = 'pending'`,
    [proposalId, proId],
  );
  if (!p) return { ok: false };
  if (!decision.accept) {
    await q(`UPDATE redoor_proposals SET status = 'declined', decided_at = now() WHERE id = $1::uuid AND pro_id = $2::uuid AND status = 'pending'`, [proposalId, proId]);
    return { ok: true, memberId: p.member_id, agreementId: null };
  }
  const access = await redoorAccess(proId);
  if (!access?.open || !p.member_ok) return { ok: false };
  const accepted = p.practice_ids.filter((id) => decision.acceptedIds.includes(id));
  const practices = accepted.map(getRedside).filter((x) => !!x);
  if (practices.length < 1) return { ok: false };

  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const document = buildAgreement({ id, createdAt, memberAlias: p.member_alias, proAlias: p.pro_alias, practices, limits: decision.limits, safeWord: decision.safeWord });
  const row = await q1<{ id: string }>(
    `WITH upd AS (
       UPDATE redoor_proposals SET status = 'accepted', accepted_ids = $3::text[], decided_at = now()
        WHERE id = $1::uuid AND pro_id = $2::uuid AND status = 'pending'
        RETURNING id, member_id, pro_id)
     INSERT INTO redoor_agreements (id, proposal_id, member_id, pro_id, document, document_sha256, created_at)
     SELECT $4::uuid, upd.id, upd.member_id, upd.pro_id, $5, $6, $7::timestamptz FROM upd
     RETURNING id`,
    [proposalId, proId, practices.map((x) => x.id), id, document, sha256Hex(document), createdAt],
  );
  return row ? { ok: true, memberId: p.member_id, agreementId: row.id } : { ok: false };
}

export type RedoorAgreement = {
  id: string;
  side: "member" | "pro";
  memberAlias: string;
  proAlias: string;
  otherAlias: string;
  otherName: string;
  document: string;
  documentSha256: string;
  memberSignedAt: string | null;
  memberSignature: string | null;
  proSignedAt: string | null;
  proSignature: string | null;
  seal: string | null;
  revokedAt: string | null;
  revokedByMe: boolean;
  createdAt: string;
  /** Firmado por los dos y sin retirar. */
  inForce: boolean;
  check: AgreementCheck;
};

type AgreementRow = {
  id: string; member_id: string; pro_id: string; document: string; document_sha256: string;
  member_signed_at: Date | null; member_signature: string | null; pro_signed_at: Date | null; pro_signature: string | null;
  seal: string | null; revoked_at: Date | null; revoked_by: string | null; created_at: Date;
  member_alias: string; member_name: string; pro_alias: string; pro_name: string;
};

const AGREEMENT_SELECT = `a.id, a.member_id, a.pro_id, a.document, a.document_sha256, a.member_signed_at, a.member_signature, a.pro_signed_at, a.pro_signature,
  a.seal, a.revoked_at, a.revoked_by, a.created_at, pm.alias AS member_alias, pm.display_name AS member_name, pp.alias AS pro_alias, pp.display_name AS pro_name
  FROM redoor_agreements a JOIN profiles pm ON pm.user_id = a.member_id JOIN profiles pp ON pp.user_id = a.pro_id`;

function toAgreement(r: AgreementRow, viewerId: string): RedoorAgreement {
  const mine = r.member_id === viewerId;
  const record = {
    document: r.document, documentSha256: r.document_sha256, memberId: r.member_id, proId: r.pro_id,
    memberSignedAt: iso(r.member_signed_at), memberSignature: r.member_signature, proSignedAt: iso(r.pro_signed_at), proSignature: r.pro_signature, seal: r.seal,
  };
  return {
    id: r.id,
    side: mine ? "member" : "pro",
    memberAlias: r.member_alias,
    proAlias: r.pro_alias,
    otherAlias: mine ? r.pro_alias : r.member_alias,
    otherName: mine ? r.pro_name : r.member_name,
    document: r.document,
    documentSha256: r.document_sha256,
    memberSignedAt: record.memberSignedAt,
    memberSignature: r.member_signature,
    proSignedAt: record.proSignedAt,
    proSignature: r.pro_signature,
    seal: r.seal,
    revokedAt: iso(r.revoked_at),
    revokedByMe: r.revoked_by === viewerId,
    createdAt: iso(r.created_at)!,
    inForce: !!r.member_signature && !!r.pro_signature && !r.revoked_at,
    check: verifyAgreement(record, sessionSecret()),
  };
}

/** Solo las dos partes leen un acuerdo. Para cualquier otra persona, no existe. */
export async function getAgreement(agreementId: string, viewerId: string): Promise<RedoorAgreement | null> {
  const r = await q1<AgreementRow>(`SELECT ${AGREEMENT_SELECT} WHERE a.id = $1::uuid AND (a.member_id = $2::uuid OR a.pro_id = $2::uuid)`, [agreementId, viewerId]);
  return r ? toAgreement(r, viewerId) : null;
}

export async function listAgreements(viewerId: string): Promise<RedoorAgreement[]> {
  const rows = await q<AgreementRow>(`SELECT ${AGREEMENT_SELECT} WHERE (a.member_id = $1::uuid OR a.pro_id = $1::uuid) ORDER BY a.created_at DESC LIMIT 30`, [viewerId]);
  return rows.map((r) => toAgreement(r, viewerId));
}

/** Cada parte firma por sí misma, una sola vez. Cuando están las dos firmas, el servidor pone su sello. */
export async function signAgreement(agreementId: string, userId: string): Promise<{ ok: true; otherId: string; complete: boolean } | { ok: false }> {
  const a = await q1<{ member_id: string; pro_id: string; document_sha256: string; revoked_at: Date | null }>(
    `SELECT member_id, pro_id, document_sha256, revoked_at FROM redoor_agreements WHERE id = $1::uuid AND (member_id = $2::uuid OR pro_id = $2::uuid)`,
    [agreementId, userId],
  );
  if (!a || a.revoked_at) return { ok: false };
  const col = a.member_id === userId ? "member" : "pro";
  const signedAt = new Date().toISOString();
  await q(
    `UPDATE redoor_agreements SET ${col}_signed_at = $3::timestamptz, ${col}_signature = $4
      WHERE id = $1::uuid AND ${col}_id = $2::uuid AND ${col}_signature IS NULL AND revoked_at IS NULL`,
    [agreementId, userId, signedAt, signatureFor(a.document_sha256, userId, signedAt)],
  );
  const now = await q1<{ member_signature: string | null; pro_signature: string | null; seal: string | null }>(
    `SELECT member_signature, pro_signature, seal FROM redoor_agreements WHERE id = $1::uuid`,
    [agreementId],
  );
  const complete = !!now?.member_signature && !!now.pro_signature;
  if (complete && !now.seal) {
    await q(`UPDATE redoor_agreements SET seal = $2 WHERE id = $1::uuid AND seal IS NULL`, [
      agreementId, sealFor(sessionSecret(), a.document_sha256, now.member_signature!, now.pro_signature!),
    ]);
  }
  return { ok: true, otherId: col === "member" ? a.pro_id : a.member_id, complete };
}

/** El consentimiento se puede retirar siempre: cualquiera de las dos partes, en cualquier momento, sin motivo. */
export async function revokeAgreement(agreementId: string, userId: string): Promise<{ ok: true; otherId: string } | { ok: false }> {
  const row = await q1<{ member_id: string; pro_id: string }>(
    `UPDATE redoor_agreements SET revoked_at = now(), revoked_by = $2::uuid
      WHERE id = $1::uuid AND (member_id = $2::uuid OR pro_id = $2::uuid) AND revoked_at IS NULL
      RETURNING member_id, pro_id`,
    [agreementId, userId],
  );
  return row ? { ok: true, otherId: row.member_id === userId ? row.pro_id : row.member_id } : { ok: false };
}

/** Administración concede o retira el acceso ULTRAVIP de un Amado. No hay cobro dentro de la app. */
export async function setUltravip(userId: string, days: number | null): Promise<boolean> {
  const row = await q1(
    `UPDATE users SET ultravip_until = CASE WHEN $2::int IS NULL THEN NULL ELSE now() + make_interval(days => $2::int) END
      WHERE id = $1::uuid AND role = 'member' RETURNING id`,
    [userId, days],
  );
  return !!row;
}
