import "server-only";
import { randomUUID } from "node:crypto";
import { q, q1 } from "@/lib/db";
import { sessionSecret } from "@/lib/env";
import { getRedside } from "@/lib/redside/catalog";
import { sha256Hex, signatureFor } from "@/lib/security/agreement";
import { buildConvention, conventionSeal, verifyConvention, type ConventionCheck } from "@/lib/security/convention";
import { CONSENT, NOT_BLOCKED } from "./redoor";

/**
 * El palacio de El Portal Rojo: convenio de material, permisos de cámara y La Bóveda Roja.
 *
 * Reglas que este archivo hace cumplir en cada consulta:
 *  - Una Amante no guarda nada sin su convenio firmado y vivo.
 *  - Con otra persona solo se graba bajo un permiso de cámara que la Amante concedió antes y que no ha caducado.
 *  - Una pieza la ve un Amado solo si ella se la abrió, el acceso no ha caducado, la pareja sigue con match
 *    y él sigue teniendo El Portal Rojo. Sin paquete no ve nada.
 *  - Quien aparece en una pieza (ella siempre; él, si sale) puede retirarla. Nadie más.
 *  - No se guarda ni se devuelve ningún precio.
 */
const iso = (d: Date | string | null): string | null => (d == null ? null : new Date(d).toISOString());

/** La pareja sigue pudiendo hablarse dentro de El Portal Rojo: match, los dos dentro y sin bloqueo. */
/* Los alias de dentro llevan prefijo propio (`po_`): así no tapan a los de la consulta que la usa. */
const PAIR_OPEN = (member: string, pro: string) => `EXISTS (
  SELECT 1 FROM flames po_f JOIN users po_m ON po_m.id = po_f.member_id JOIN users po_p ON po_p.id = po_f.pro_id
   WHERE po_f.member_id = ${member} AND po_f.pro_id = ${pro} AND po_f.matched_at IS NOT NULL
     AND po_m.status = 'active' AND po_m.role = 'member' AND po_m.ultravip_until > now()
     AND po_p.status = 'active' AND po_p.role = 'professional' AND po_p.age_verified_at IS NOT NULL
     AND ${CONSENT("po_m.id")} AND ${CONSENT("po_p.id")} AND ${NOT_BLOCKED("po_m.id", "po_p.id")})`;

/** Hoy la casa no tiene almacén privado para vídeo: se guarda la ficha y la huella, no el archivo. */
export function redStorageConnected(): boolean {
  return false;
}

/* ── Convenio ───────────────────────────────────────────────── */
export type Convention = { id: string; document: string; documentSha256: string; signedAt: string; signature: string; check: ConventionCheck };

export async function getConvention(proId: string): Promise<Convention | null> {
  const r = await q1<{ id: string; document: string; document_sha256: string; signed_at: Date; signature: string; seal: string }>(
    `SELECT id, document, document_sha256, signed_at, signature, seal FROM red_conventions WHERE pro_id = $1::uuid AND revoked_at IS NULL`,
    [proId],
  );
  if (!r) return null;
  const signedAt = iso(r.signed_at)!;
  return {
    id: r.id, document: r.document, documentSha256: r.document_sha256, signedAt, signature: r.signature,
    check: verifyConvention({ document: r.document, documentSha256: r.document_sha256, proId, signedAt, signature: r.signature, seal: r.seal }, sessionSecret()),
  };
}

/** El texto que firmaría ahora mismo, para leerlo antes de firmar. No se guarda. */
export async function draftConvention(proId: string): Promise<string | null> {
  const who = await q1<{ alias: string }>(`SELECT alias FROM profiles WHERE user_id = $1::uuid`, [proId]);
  return who ? buildConvention({ id: "se asigna al firmar", createdAt: "se pone al firmar", proAlias: who.alias }) : null;
}

/** Solo firma una Amante con la edad verificada y dentro de El Portal Rojo. Firmar dos veces no crea dos convenios. */
export async function signConvention(proId: string): Promise<boolean> {
  const who = await q1<{ alias: string }>(
    `SELECT p.alias FROM users u JOIN profiles p ON p.user_id = u.id
      WHERE u.id = $1::uuid AND u.status = 'active' AND u.role = 'professional' AND u.age_verified_at IS NOT NULL AND ${CONSENT("u.id")}`,
    [proId],
  );
  if (!who) return false;
  if (await getConvention(proId)) return true;
  const id = randomUUID();
  const signedAt = new Date().toISOString();
  const document = buildConvention({ id, createdAt: signedAt, proAlias: who.alias });
  const hash = sha256Hex(document);
  const signature = signatureFor(hash, proId, signedAt);
  await q(
    `INSERT INTO red_conventions (id, pro_id, document, document_sha256, signed_at, signature, seal) VALUES ($1::uuid, $2::uuid, $3, $4, $5::timestamptz, $6, $7)
     ON CONFLICT DO NOTHING`,
    [id, proId, document, hash, signedAt, signature, conventionSeal(sessionSecret(), hash, signature)],
  );
  return true;
}

/** Retirar el convenio retira con él todas sus piezas y cierra sus permisos de cámara. */
export async function revokeConvention(proId: string): Promise<boolean> {
  const row = await q1(`UPDATE red_conventions SET revoked_at = now() WHERE pro_id = $1::uuid AND revoked_at IS NULL RETURNING id`, [proId]);
  if (!row) return false;
  await q(`DELETE FROM red_media_grants WHERE media_id IN (SELECT id FROM red_media WHERE pro_id = $1::uuid)`, [proId]);
  await q(
    `UPDATE red_media SET status = 'withdrawn', withdrawn_at = now(), withdrawn_by = $1::uuid, storage_key = NULL
      WHERE pro_id = $1::uuid AND status <> 'withdrawn'`,
    [proId],
  );
  await q(`UPDATE red_camera_permits SET status = 'ended' WHERE pro_id = $1::uuid AND status IN ('pending','granted')`, [proId]);
  await q(`UPDATE red_media_requests SET status = 'declined', decided_at = now() WHERE pro_id = $1::uuid AND status = 'pending'`, [proId]);
  return true;
}

/* ── Permisos de cámara ─────────────────────────────────────── */
export type PermitStatus = "pending" | "granted" | "declined" | "ended";
export type CameraPermit = {
  id: string;
  side: "member" | "pro";
  otherAlias: string;
  otherName: string;
  status: PermitStatus;
  hours: number;
  expiresAt: string | null;
  createdAt: string;
};

/** Un permiso concedido que ya pasó de hora deja de estar abierto. */
async function closeExpiredPermits(): Promise<void> {
  await q(`UPDATE red_camera_permits SET status = 'ended' WHERE status = 'granted' AND expires_at <= now()`);
}

export async function listPermits(userId: string): Promise<CameraPermit[]> {
  await closeExpiredPermits();
  const rows = await q<{
    id: string; member_id: string; status: PermitStatus; hours: number; expires_at: Date | null; created_at: Date;
    member_alias: string; member_name: string; pro_alias: string; pro_name: string;
  }>(
    `SELECT c.id, c.member_id, c.status, c.hours, c.expires_at, c.created_at,
            pm.alias AS member_alias, pm.display_name AS member_name, pp.alias AS pro_alias, pp.display_name AS pro_name
       FROM red_camera_permits c JOIN profiles pm ON pm.user_id = c.member_id JOIN profiles pp ON pp.user_id = c.pro_id
      WHERE (c.member_id = $1::uuid OR c.pro_id = $1::uuid)
      ORDER BY (c.status IN ('pending','granted')) DESC, c.created_at DESC LIMIT 20`,
    [userId],
  );
  return rows.map((r) => {
    const mine = r.member_id === userId;
    return {
      id: r.id, side: mine ? "member" : "pro", otherAlias: mine ? r.pro_alias : r.member_alias, otherName: mine ? r.pro_name : r.member_name,
      status: r.status, hours: r.hours, expiresAt: iso(r.expires_at), createdAt: iso(r.created_at)!,
    };
  });
}

export type PermitError = "partner" | "convention" | "open";

/** Lo pide el Amado. Al pedirlo deja constancia de que acepta aparecer en lo que se grabe. */
export async function requestPermit(memberId: string, proAlias: string, hours: number): Promise<{ ok: true; id: string; proId: string } | { ok: false; reason: PermitError }> {
  await closeExpiredPermits();
  const pro = await q1<{ id: string; convention: boolean }>(
    `SELECT u.id, EXISTS (SELECT 1 FROM red_conventions rc WHERE rc.pro_id = u.id AND rc.revoked_at IS NULL) AS convention
       FROM profiles p JOIN users u ON u.id = p.user_id
      WHERE p.alias = $2 AND ${PAIR_OPEN("$1::uuid", "u.id")}`,
    [memberId, proAlias],
  );
  if (!pro) return { ok: false, reason: "partner" };
  if (!pro.convention) return { ok: false, reason: "convention" };
  const row = await q1<{ id: string }>(
    `INSERT INTO red_camera_permits (member_id, pro_id, hours) VALUES ($1::uuid, $2::uuid, $3::smallint)
     ON CONFLICT DO NOTHING RETURNING id`,
    [memberId, pro.id, Math.min(24, Math.max(1, Math.round(hours)))],
  );
  if (!row) return { ok: false, reason: "open" };
  return { ok: true, id: row.id, proId: pro.id };
}

/** Decide solo la Amante a la que va dirigido. Al conceder empieza a contar el plazo. */
export async function decidePermit(proId: string, permitId: string, accept: boolean): Promise<{ ok: true; memberId: string } | { ok: false }> {
  const row = await q1<{ member_id: string }>(
    accept
      ? `UPDATE red_camera_permits c SET status = 'granted', decided_at = now(), expires_at = now() + make_interval(hours => c.hours)
          WHERE c.id = $1::uuid AND c.pro_id = $2::uuid AND c.status = 'pending'
            AND EXISTS (SELECT 1 FROM red_conventions rc WHERE rc.pro_id = c.pro_id AND rc.revoked_at IS NULL)
            AND ${PAIR_OPEN("c.member_id", "c.pro_id")}
          RETURNING c.member_id`
      : `UPDATE red_camera_permits c SET status = 'declined', decided_at = now()
          WHERE c.id = $1::uuid AND c.pro_id = $2::uuid AND c.status = 'pending' RETURNING c.member_id`,
    [permitId, proId],
  );
  return row ? { ok: true, memberId: row.member_id } : { ok: false };
}

/** Cualquiera de los dos apaga la cámara cuando quiera. */
export async function endPermit(userId: string, permitId: string): Promise<{ ok: true; otherId: string } | { ok: false }> {
  const row = await q1<{ member_id: string; pro_id: string }>(
    `UPDATE red_camera_permits SET status = 'ended'
      WHERE id = $1::uuid AND (member_id = $2::uuid OR pro_id = $2::uuid) AND status IN ('pending','granted') RETURNING member_id, pro_id`,
    [permitId, userId],
  );
  return row ? { ok: true, otherId: row.member_id === userId ? row.pro_id : row.member_id } : { ok: false };
}

/* ── Piezas ─────────────────────────────────────────────────── */
export type RecordingInput = {
  permitId: string | null;
  title: string;
  persona: string;
  practiceId: string | null;
  durationS: number;
  bytes: number;
  mime: string;
  sha256: string | null;
};
export type RecordError = "convention" | "permit" | "practice";

/**
 * Guarda la ficha de una grabación. Sin permiso (`permitId` nulo) solo graba la Amante, a solas.
 * Con permiso graba cualquiera de los dos, y la pieza es de ella: él aparece, pero no la ve hasta que ella se la abra.
 */
export async function saveRecording(recorderId: string, input: RecordingInput): Promise<{ ok: true; id: string; proId: string; memberId: string | null } | { ok: false; reason: RecordError }> {
  if (input.practiceId && !getRedside(input.practiceId)) return { ok: false, reason: "practice" };
  await closeExpiredPermits();
  let proId: string;
  let memberId: string | null = null;
  if (input.permitId) {
    const permit = await q1<{ member_id: string; pro_id: string }>(
      `SELECT c.member_id, c.pro_id FROM red_camera_permits c
        WHERE c.id = $1::uuid AND (c.member_id = $2::uuid OR c.pro_id = $2::uuid) AND c.status = 'granted' AND c.expires_at > now()
          AND ${PAIR_OPEN("c.member_id", "c.pro_id")}`,
      [input.permitId, recorderId],
    );
    if (!permit) return { ok: false, reason: "permit" };
    proId = permit.pro_id;
    memberId = permit.member_id;
  } else {
    const solo = await q1<{ id: string }>(
      `SELECT u.id FROM users u WHERE u.id = $1::uuid AND u.status = 'active' AND u.role = 'professional' AND u.age_verified_at IS NOT NULL AND ${CONSENT("u.id")}`,
      [recorderId],
    );
    if (!solo) return { ok: false, reason: "permit" };
    proId = solo.id;
  }
  if (!(await getConvention(proId))) return { ok: false, reason: "convention" };
  const id = randomUUID();
  await q(
    `INSERT INTO red_media (id, pro_id, member_id, permit_id, recorded_by, title, persona, practice_id, duration_s, bytes, mime, sha256, media_seed)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6, $7, $8, $9::int, $10::bigint, $11, $12, $13)`,
    [id, proId, memberId, input.permitId, recorderId, input.title, input.persona, input.practiceId, input.durationS, input.bytes, input.mime, input.sha256, `roja-${id.slice(0, 8)}`],
  );
  return { ok: true, id, proId, memberId };
}

export type MediaGrant = { viewerAlias: string; viewerName: string; expiresAt: string; live: boolean; gifted: boolean };
export type RedMedia = {
  id: string;
  title: string;
  persona: string;
  practiceId: string | null;
  durationS: number;
  seed: string;
  hasFile: boolean;
  status: "active" | "hidden" | "withdrawn";
  hiddenReason: string;
  createdAt: string;
  /** Quién aparece con ella, si aparece alguien. */
  withAlias: string | null;
  withName: string | null;
  grants: MediaGrant[];
};

/** La bóveda de una Amante: sus piezas vivas u ocultas, con quién las ve. Las retiradas no vuelven. */
export async function listOwnMedia(proId: string): Promise<RedMedia[]> {
  const rows = await q<{
    id: string; title: string; persona: string; practice_id: string | null; duration_s: number; media_seed: string; storage_key: string | null;
    status: RedMedia["status"]; hidden_reason: string; created_at: Date; with_alias: string | null; with_name: string | null;
  }>(
    `SELECT m.id, m.title, m.persona, m.practice_id, m.duration_s, m.media_seed, m.storage_key, m.status, m.hidden_reason, m.created_at,
            pm.alias AS with_alias, pm.display_name AS with_name
       FROM red_media m LEFT JOIN profiles pm ON pm.user_id = m.member_id
      WHERE m.pro_id = $1::uuid AND m.status <> 'withdrawn' ORDER BY m.created_at DESC LIMIT 60`,
    [proId],
  );
  const grants = await q<{ media_id: string; alias: string; display_name: string; expires_at: Date; live: boolean; gifted_at: Date | null }>(
    `SELECT g.media_id, p.alias, p.display_name, g.expires_at, (g.revoked_at IS NULL AND g.expires_at > now()) AS live, g.gifted_at
       FROM red_media_grants g JOIN red_media m ON m.id = g.media_id JOIN profiles p ON p.user_id = g.viewer_id
      WHERE m.pro_id = $1::uuid AND g.revoked_at IS NULL ORDER BY g.created_at`,
    [proId],
  );
  return rows.map((r) => ({
    id: r.id, title: r.title, persona: r.persona, practiceId: r.practice_id, durationS: r.duration_s, seed: r.media_seed, hasFile: !!r.storage_key,
    status: r.status, hiddenReason: r.hidden_reason, createdAt: iso(r.created_at)!, withAlias: r.with_alias, withName: r.with_name,
    grants: grants.filter((g) => g.media_id === r.id).map((g) => ({ viewerAlias: g.alias, viewerName: g.display_name, expiresAt: iso(g.expires_at)!, live: g.live, gifted: !!g.gifted_at })),
  }));
}

/** A quién puede abrir una pieza: Amados con match y El Portal Rojo activo. */
export async function vaultAudience(proId: string): Promise<Array<{ alias: string; displayName: string }>> {
  return (
    await q<{ alias: string; display_name: string }>(
      `SELECT p.alias, p.display_name FROM flames f JOIN profiles p ON p.user_id = f.member_id
        WHERE f.pro_id = $1::uuid AND ${PAIR_OPEN("f.member_id", "f.pro_id")} ORDER BY p.display_name`,
      [proId],
    )
  ).map((r) => ({ alias: r.alias, displayName: r.display_name }));
}

/** Abre una pieza a un Amado durante unos días. Volver a abrirla renueva el plazo. */
export async function grantMedia(proId: string, mediaId: string, viewerAlias: string, days: number): Promise<{ ok: true; viewerId: string } | { ok: false }> {
  const row = await q1<{ viewer_id: string }>(
    `INSERT INTO red_media_grants (media_id, viewer_id, expires_at)
     SELECT m.id, u.id, now() + make_interval(days => $4::int)
       FROM red_media m, profiles p JOIN users u ON u.id = p.user_id
      WHERE m.id = $2::uuid AND m.pro_id = $1::uuid AND m.status = 'active' AND p.alias = $3 AND ${PAIR_OPEN("u.id", "m.pro_id")}
     ON CONFLICT (media_id, viewer_id) DO UPDATE SET expires_at = EXCLUDED.expires_at, revoked_at = NULL
     RETURNING viewer_id`,
    [proId, mediaId, viewerAlias, Math.min(90, Math.max(1, Math.round(days)))],
  );
  return row ? { ok: true, viewerId: row.viewer_id } : { ok: false };
}

export async function revokeGrant(proId: string, mediaId: string, viewerAlias: string): Promise<boolean> {
  return !!(await q1(
    `UPDATE red_media_grants g SET revoked_at = now(), gifted_at = NULL
      WHERE g.media_id = $2::uuid AND g.revoked_at IS NULL
        AND g.viewer_id = (SELECT user_id FROM profiles WHERE alias = $3)
        AND EXISTS (SELECT 1 FROM red_media m WHERE m.id = g.media_id AND m.pro_id = $1::uuid)
      RETURNING g.media_id`,
    [proId, mediaId, viewerAlias],
  ));
}

/** Regalar: solo ella, y solo a quien ya tiene la pieza abierta. */
export async function giftMedia(proId: string, mediaId: string, viewerAlias: string): Promise<{ ok: true; viewerId: string } | { ok: false }> {
  const row = await q1<{ viewer_id: string }>(
    `UPDATE red_media_grants g SET gifted_at = now()
      WHERE g.media_id = $2::uuid AND g.revoked_at IS NULL AND g.expires_at > now()
        AND g.viewer_id = (SELECT user_id FROM profiles WHERE alias = $3)
        AND EXISTS (SELECT 1 FROM red_media m WHERE m.id = g.media_id AND m.pro_id = $1::uuid AND m.status = 'active')
      RETURNING g.viewer_id`,
    [proId, mediaId, viewerAlias],
  );
  return row ? { ok: true, viewerId: row.viewer_id } : { ok: false };
}

export type VisibleMedia = {
  id: string;
  title: string;
  persona: string;
  practiceId: string | null;
  durationS: number;
  seed: string;
  hasFile: boolean;
  proAlias: string;
  proName: string;
  expiresAt: string;
  gifted: boolean;
  /** Él aparece en la pieza. */
  appears: boolean;
};

/** Lo que un Amado puede ver ahora mismo. Sin El Portal Rojo activo, nada: ni lo regalado. */
export async function visibleMedia(memberId: string): Promise<VisibleMedia[]> {
  const rows = await q<{
    id: string; title: string; persona: string; practice_id: string | null; duration_s: number; media_seed: string; storage_key: string | null;
    alias: string; display_name: string; expires_at: Date; gifted_at: Date | null; appears: boolean;
  }>(
    `SELECT m.id, m.title, m.persona, m.practice_id, m.duration_s, m.media_seed, m.storage_key, p.alias, p.display_name, g.expires_at, g.gifted_at,
            (m.member_id = g.viewer_id) AS appears
       FROM red_media_grants g JOIN red_media m ON m.id = g.media_id JOIN profiles p ON p.user_id = m.pro_id
      WHERE g.viewer_id = $1::uuid AND g.revoked_at IS NULL AND g.expires_at > now() AND m.status = 'active'
        AND ${PAIR_OPEN("g.viewer_id", "m.pro_id")}
      ORDER BY g.created_at DESC LIMIT 60`,
    [memberId],
  );
  return rows.map((r) => ({
    id: r.id, title: r.title, persona: r.persona, practiceId: r.practice_id, durationS: r.duration_s, seed: r.media_seed, hasFile: !!r.storage_key,
    proAlias: r.alias, proName: r.display_name, expiresAt: iso(r.expires_at)!, gifted: !!r.gifted_at, appears: !!r.appears,
  }));
}

export type Appearance = { id: string; title: string; proAlias: string; proName: string; createdAt: string; opened: boolean };

/** Piezas en las que aparece un Amado, se las hayan abierto o no: tiene que poder retirarlas. */
export async function listAppearances(memberId: string): Promise<Appearance[]> {
  const rows = await q<{ id: string; title: string; alias: string; display_name: string; created_at: Date; opened: boolean }>(
    `SELECT m.id, m.title, p.alias, p.display_name, m.created_at,
            EXISTS (SELECT 1 FROM red_media_grants g WHERE g.media_id = m.id AND g.viewer_id = m.member_id AND g.revoked_at IS NULL AND g.expires_at > now()) AS opened
       FROM red_media m JOIN profiles p ON p.user_id = m.pro_id
      WHERE m.member_id = $1::uuid AND m.status <> 'withdrawn' ORDER BY m.created_at DESC LIMIT 60`,
    [memberId],
  );
  return rows.map((r) => ({ id: r.id, title: r.title, proAlias: r.alias, proName: r.display_name, createdAt: iso(r.created_at)!, opened: !!r.opened }));
}

/** Retira una pieza quien aparece en ella. Deja de verse, se borran sus accesos y se suelta el archivo. */
export async function withdrawMedia(userId: string, mediaId: string): Promise<{ ok: true; otherId: string | null } | { ok: false }> {
  const row = await q1<{ pro_id: string; member_id: string | null }>(
    `UPDATE red_media SET status = 'withdrawn', withdrawn_at = now(), withdrawn_by = $2::uuid, storage_key = NULL
      WHERE id = $1::uuid AND (pro_id = $2::uuid OR member_id = $2::uuid) AND status <> 'withdrawn' RETURNING pro_id, member_id`,
    [mediaId, userId],
  );
  if (!row) return { ok: false };
  await q(`DELETE FROM red_media_grants WHERE media_id = $1::uuid`, [mediaId]);
  return { ok: true, otherId: row.pro_id === userId ? row.member_id : row.pro_id };
}

/* ── «Regálame todo lo nuestro» ─────────────────────────────── */
export type MediaRequest = { id: string; side: "member" | "pro"; otherAlias: string; otherName: string; status: "pending" | "granted" | "declined"; createdAt: string };

export async function listMediaRequests(userId: string): Promise<MediaRequest[]> {
  const rows = await q<{ id: string; member_id: string; status: MediaRequest["status"]; created_at: Date; member_alias: string; member_name: string; pro_alias: string; pro_name: string }>(
    `SELECT r.id, r.member_id, r.status, r.created_at, pm.alias AS member_alias, pm.display_name AS member_name, pp.alias AS pro_alias, pp.display_name AS pro_name
       FROM red_media_requests r JOIN profiles pm ON pm.user_id = r.member_id JOIN profiles pp ON pp.user_id = r.pro_id
      WHERE r.member_id = $1::uuid OR r.pro_id = $1::uuid
      ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 20`,
    [userId],
  );
  return rows.map((r) => {
    const mine = r.member_id === userId;
    return { id: r.id, side: mine ? "member" : "pro", otherAlias: mine ? r.pro_alias : r.member_alias, otherName: mine ? r.pro_name : r.member_name, status: r.status, createdAt: iso(r.created_at)! };
  });
}

export async function askAllMedia(memberId: string, proAlias: string): Promise<{ ok: true; proId: string } | { ok: false; reason: "partner" | "open" }> {
  const pro = await q1<{ id: string }>(`SELECT u.id FROM profiles p JOIN users u ON u.id = p.user_id WHERE p.alias = $2 AND ${PAIR_OPEN("$1::uuid", "u.id")}`, [memberId, proAlias]);
  if (!pro) return { ok: false, reason: "partner" };
  const row = await q1(`INSERT INTO red_media_requests (member_id, pro_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING RETURNING id`, [memberId, pro.id]);
  return row ? { ok: true, proId: pro.id } : { ok: false, reason: "open" };
}

/** Si ella dice que sí, le abre treinta días y le regala cada pieza viva en la que él aparece. */
export async function decideMediaRequest(proId: string, requestId: string, accept: boolean): Promise<{ ok: true; memberId: string; pieces: number } | { ok: false }> {
  const row = await q1<{ member_id: string }>(
    `UPDATE red_media_requests SET status = $3, decided_at = now() WHERE id = $1::uuid AND pro_id = $2::uuid AND status = 'pending' RETURNING member_id`,
    [requestId, proId, accept ? "granted" : "declined"],
  );
  if (!row) return { ok: false };
  if (!accept) return { ok: true, memberId: row.member_id, pieces: 0 };
  const given = await q(
    `INSERT INTO red_media_grants (media_id, viewer_id, expires_at, gifted_at)
     SELECT m.id, m.member_id, now() + interval '30 days', now() FROM red_media m
      WHERE m.pro_id = $1::uuid AND m.member_id = $2::uuid AND m.status = 'active' AND ${PAIR_OPEN("m.member_id", "m.pro_id")}
     ON CONFLICT (media_id, viewer_id) DO UPDATE SET expires_at = EXCLUDED.expires_at, gifted_at = now(), revoked_at = NULL
     RETURNING media_id`,
    [proId, row.member_id],
  );
  return { ok: true, memberId: row.member_id, pieces: given.length };
}

/* ── Dirección ──────────────────────────────────────────────── */
export type AdminRedMedia = { id: string; title: string; proAlias: string; withAlias: string | null; durationS: number; status: RedMedia["status"]; hiddenReason: string; createdAt: string; hasFile: boolean; viewers: number };

export async function listAllRedMedia(): Promise<AdminRedMedia[]> {
  const rows = await q<{ id: string; title: string; pro_alias: string; with_alias: string | null; duration_s: number; status: RedMedia["status"]; hidden_reason: string; created_at: Date; storage_key: string | null; viewers: number }>(
    `SELECT m.id, m.title, pp.alias AS pro_alias, pm.alias AS with_alias, m.duration_s, m.status, m.hidden_reason, m.created_at, m.storage_key,
            (SELECT count(*)::int FROM red_media_grants g WHERE g.media_id = m.id AND g.revoked_at IS NULL AND g.expires_at > now()) AS viewers
       FROM red_media m JOIN profiles pp ON pp.user_id = m.pro_id LEFT JOIN profiles pm ON pm.user_id = m.member_id
      ORDER BY m.created_at DESC LIMIT 100`,
  );
  return rows.map((r) => ({ id: r.id, title: r.title, proAlias: r.pro_alias, withAlias: r.with_alias, durationS: r.duration_s, status: r.status, hiddenReason: r.hidden_reason, createdAt: iso(r.created_at)!, hasFile: !!r.storage_key, viewers: r.viewers }));
}

/** Dirección oculta, restaura o borra. No puede devolver a la vista una pieza que su dueña retiró. */
export async function moderateMedia(mediaId: string, action: "hide" | "restore" | "delete", reason = ""): Promise<{ ok: true; proId: string } | { ok: false }> {
  const row =
    action === "delete"
      ? await q1<{ pro_id: string }>(`DELETE FROM red_media WHERE id = $1::uuid RETURNING pro_id`, [mediaId])
      : action === "hide"
        ? await q1<{ pro_id: string }>(`UPDATE red_media SET status = 'hidden', hidden_reason = $2 WHERE id = $1::uuid AND status = 'active' RETURNING pro_id`, [mediaId, reason])
        : await q1<{ pro_id: string }>(`UPDATE red_media SET status = 'active', hidden_reason = '' WHERE id = $1::uuid AND status = 'hidden' RETURNING pro_id`, [mediaId]);
  return row ? { ok: true, proId: row.pro_id } : { ok: false };
}

export async function renameMedia(mediaId: string, title: string): Promise<boolean> {
  return !!(await q1(`UPDATE red_media SET title = $2 WHERE id = $1::uuid AND status <> 'withdrawn' RETURNING id`, [mediaId, title]));
}
