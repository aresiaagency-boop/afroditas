import "server-only";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { q, q1 } from "@/lib/db";
import type { Plan } from "@/lib/billing/plans";
import {
  AFFILIATION_VERSION, affiliationHash, affiliationIntact, checkPresenceDates, eventRank, EVENT_RANKS, madridToday, MAX_LIVE_PRESENCES,
  newReceptionCode, normalizeCode, passportLevel, seesNetwork, type EventRank, type PresenceDatesError,
} from "@/lib/temples/network";
import { MIN_REVIEWS, templeTrust, type Trust } from "@/lib/temples/trust";
import { getMembership } from "./billing";
import { amanteTrustFor } from "./trust";

/**
 * Templos de Placer: espacios afiliados.
 *
 * Reglas que este archivo hace cumplir en cada consulta:
 *  - La red la ven las Amantes, administración y los Amados con paquete Ultra o superior. A los demás, nada.
 *  - Solo salen Templos afiliados. En la presencia solo salen Amantes visibles: edad verificada, activas y sin bloqueo con quien mira.
 *  - La presencia la crea y la borra la propia Amante (`announcePresence`, `removePresence`). No hay otra función que la escriba.
 *  - Un Templo no gestiona a nadie: aquí no hay turnos, ni cuenta de servicios, ni caja, ni se toca ninguna tabla
 *    de mensajes, acuerdos, ingresos o agenda. Lo comprueba `tests/temples.test.ts`.
 */
type Viewer = { id: string; role: "admin" | "professional" | "member" };

const NOT_BLOCKED = (a: string, b: string) =>
  `NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ${a} AND b.blocked_id = ${b}) OR (b.blocker_id = ${b} AND b.blocked_id = ${a}))`;
const iso = (d: Date | string) => new Date(d).toISOString();

export type TempleAccess = {
  /** Ve la red. */
  open: boolean;
  /** Rango con el que mira los eventos (0 si no ve la red). */
  rank: number;
  /** Paquete vigente de un Amado, si lo tiene. */
  plan: Plan | null;
};

export async function templeAccess(viewer: Viewer): Promise<TempleAccess> {
  if (viewer.role !== "member") return { open: true, rank: eventRank(viewer.role, 0), plan: null };
  const m = await getMembership(viewer.id);
  const plan = m?.active && m.plan.audience === "member" ? m.plan : null;
  const open = seesNetwork("member", plan?.rank ?? 0);
  return { open, rank: open ? eventRank("member", plan!.rank) : 0, plan };
}

export type ReviewAverages = { hygiene: number; discretion: number; treatment: number };
export type TemplePresence = { id: string; alias: string; displayName: string; verified: boolean; startsOn: string; endsOn: string; /** Ya ha empezado: está ahora. */ here: boolean };
export type TempleEvent = { id: string; title: string; description: string; startsAt: string; minRank: EventRank };
export type TempleCard = {
  id: string; slug: string; name: string; city: string; zone: string; description: string; hours: string; spaces: string[]; houseRules: string;
  trust: Trust;
  /** Medias de las reseñas; `null` con menos de las mínimas. */
  reviews: ReviewAverages | null;
  presence: TemplePresence[];
  events: TempleEvent[];
};

type TempleRow = {
  id: string; slug: string; name: string; city: string; zone: string; description: string; hours: string; spaces: string[] | null; house_rules: string;
  status: "pending" | "affiliated" | "suspended"; contact: string; reception_code: string;
  code_version: string | null; code_signer: string | null; code_sha256: string | null; code_accepted_at: Date | null;
  review_count: number; hygiene: number | null; discretion: number | null; treatment: number | null; affiliated_days: number | null; attended_help: number;
};

const TEMPLE_SELECT = `t.id, t.slug, t.name, t.city, t.zone, t.description, t.hours, t.spaces, t.house_rules, t.status, t.contact, t.reception_code,
  t.code_version, t.code_signer, t.code_sha256, t.code_accepted_at,
  (SELECT count(*)::int FROM temple_reviews r WHERE r.temple_id = t.id) AS review_count,
  (SELECT avg(r.hygiene)::float8 FROM temple_reviews r WHERE r.temple_id = t.id) AS hygiene,
  (SELECT avg(r.discretion)::float8 FROM temple_reviews r WHERE r.temple_id = t.id) AS discretion,
  (SELECT avg(r.treatment)::float8 FROM temple_reviews r WHERE r.temple_id = t.id) AS treatment,
  floor(extract(epoch FROM now() - t.code_accepted_at) / 86400)::int AS affiliated_days,
  (SELECT count(*)::int FROM help_requests h WHERE h.temple_id = t.id AND h.status = 'attended') AS attended_help`;

function averages(r: TempleRow): ReviewAverages | null {
  if (r.review_count < MIN_REVIEWS || r.hygiene === null || r.discretion === null || r.treatment === null) return null;
  return { hygiene: Number(r.hygiene), discretion: Number(r.discretion), treatment: Number(r.treatment) };
}

function trustOf(r: TempleRow): Trust {
  return templeTrust({ reviews: averages(r), affiliatedDays: r.affiliated_days ?? 0, attendedHelp: r.attended_help });
}

type PresenceRow = { id: string; temple_id: string; pro_id: string; alias: string; display_name: string; verified: boolean; starts_on: string; ends_on: string; here: boolean };

/** Quién ha anunciado que está, visto por `viewerId`. Solo Amantes visibles; primero quien tiene más confianza. */
async function presenceFor(viewerId: string, templeId: string | null): Promise<Map<string, TemplePresence[]>> {
  const rows = await q<PresenceRow>(
    `SELECT p.id, p.temple_id, u.id AS pro_id, pr.alias, pr.display_name, pr.verified,
            to_char(p.starts_on, 'YYYY-MM-DD') AS starts_on, to_char(p.ends_on, 'YYYY-MM-DD') AS ends_on, (p.starts_on <= $2::date) AS here
       FROM temple_presence p
       JOIN temples t ON t.id = p.temple_id AND t.status = 'affiliated'
       JOIN users u ON u.id = p.pro_id AND u.role = 'professional' AND u.status = 'active' AND u.age_verified_at IS NOT NULL
       JOIN profiles pr ON pr.user_id = u.id
      WHERE p.ends_on >= $2::date AND ($3::uuid IS NULL OR p.temple_id = $3::uuid) AND ${NOT_BLOCKED("$1::uuid", "u.id")}
      ORDER BY p.starts_on, pr.display_name`,
    [viewerId, madridToday(), templeId],
  );
  // El escaparate se ordena por confianza, nunca por actividad: no hay nada que contar aquí.
  const trust = await amanteTrustFor([...new Set(rows.map((r) => r.pro_id))]);
  const score = (r: PresenceRow) => trust.get(r.pro_id)?.score ?? 0;
  const out = new Map<string, TemplePresence[]>();
  for (const r of [...rows].sort((a, b) => Number(b.here) - Number(a.here) || score(b) - score(a) || a.display_name.localeCompare(b.display_name, "es"))) {
    const list = out.get(r.temple_id) ?? [];
    list.push({ id: r.id, alias: r.alias, displayName: r.display_name, verified: r.verified, startsOn: r.starts_on, endsOn: r.ends_on, here: r.here });
    out.set(r.temple_id, list);
  }
  return out;
}

type EventRow = { id: string; temple_id: string; title: string; description: string; starts_at: Date; min_rank: number };
const toEvent = (r: EventRow): TempleEvent => ({ id: r.id, title: r.title, description: r.description, startsAt: iso(r.starts_at), minRank: (EVENT_RANKS as readonly number[]).includes(r.min_rank) ? (r.min_rank as EventRank) : 4 });

/** Próximos eventos que ese rango puede ver. */
async function eventsFor(rank: number, templeId: string | null): Promise<Map<string, TempleEvent[]>> {
  const rows = await q<EventRow>(
    `SELECT e.id, e.temple_id, e.title, e.description, e.starts_at, e.min_rank
       FROM temple_events e JOIN temples t ON t.id = e.temple_id AND t.status = 'affiliated'
      WHERE e.starts_at > now() - interval '6 hours' AND e.min_rank <= $1::int AND ($2::uuid IS NULL OR e.temple_id = $2::uuid)
      ORDER BY e.starts_at LIMIT 200`,
    [rank, templeId],
  );
  const out = new Map<string, TempleEvent[]>();
  for (const r of rows) out.set(r.temple_id, [...(out.get(r.temple_id) ?? []), toEvent(r)]);
  return out;
}

function toCard(r: TempleRow, presence: TemplePresence[], events: TempleEvent[]): TempleCard {
  return {
    id: r.id, slug: r.slug, name: r.name, city: r.city, zone: r.zone, description: r.description, hours: r.hours, spaces: r.spaces ?? [], houseRules: r.house_rules,
    trust: trustOf(r), reviews: averages(r), presence, events,
  };
}

/** La red para quien mira: Templos afiliados, por puntuación. Quien no ve la red recibe una lista vacía. */
export async function listTemples(viewer: Viewer): Promise<TempleCard[]> {
  const access = await templeAccess(viewer);
  if (!access.open) return [];
  const [rows, presence, events] = await Promise.all([
    q<TempleRow>(`SELECT ${TEMPLE_SELECT} FROM temples t WHERE t.status = 'affiliated' LIMIT 200`),
    presenceFor(viewer.id, null),
    eventsFor(access.rank, null),
  ]);
  return rows
    .map((r) => toCard(r, presence.get(r.id) ?? [], events.get(r.id) ?? []))
    .sort((a, b) => b.trust.score - a.trust.score || a.name.localeCompare(b.name, "es"));
}

export type TempleDetail = TempleCard & {
  affiliation: { version: string; acceptedAt: string; sha256: string; /** El texto de hoy, con este Templo, quien lo aceptó y la fecha, da la huella guardada. */ intact: boolean };
  mine: {
    /** Sellos que tiene aquí quien mira (Amado). */
    stamps: number;
    stampedToday: boolean;
    /** Puede reseñar: Amante que anunció presencia aquí y ya empezó, o Amado con un sello aquí. */
    canReview: boolean;
    review: { hygiene: number; discretion: number; treatment: number } | null;
  };
};

/** Si quien mira puede reseñar este Templo. Va en SQL para que la acción y la pantalla usen la misma regla. */
const CAN_REVIEW = `(EXISTS (SELECT 1 FROM temple_presence p JOIN users u ON u.id = p.pro_id AND u.role = 'professional' WHERE p.temple_id = t.id AND p.pro_id = $1::uuid AND p.starts_on <= $2::date)
   OR EXISTS (SELECT 1 FROM temple_stamps s JOIN users u ON u.id = s.member_id AND u.role = 'member' WHERE s.temple_id = t.id AND s.member_id = $1::uuid))`;

/** Ficha de un Templo afiliado. Para quien no ve la red, o si no está afiliado, no existe. */
export async function getTemple(viewer: Viewer, slug: string): Promise<TempleDetail | null> {
  const access = await templeAccess(viewer);
  if (!access.open) return null;
  const today = madridToday();
  const r = await q1<TempleRow & { my_stamps: number; stamped_today: boolean; can_review: boolean; my_hygiene: number | null; my_discretion: number | null; my_treatment: number | null }>(
    `SELECT ${TEMPLE_SELECT},
            (SELECT count(*)::int FROM temple_stamps s WHERE s.temple_id = t.id AND s.member_id = $1::uuid) AS my_stamps,
            EXISTS (SELECT 1 FROM temple_stamps s WHERE s.temple_id = t.id AND s.member_id = $1::uuid AND s.stamped_on = $2::date) AS stamped_today,
            ${CAN_REVIEW} AS can_review,
            mr.hygiene AS my_hygiene, mr.discretion AS my_discretion, mr.treatment AS my_treatment
       FROM temples t LEFT JOIN temple_reviews mr ON mr.temple_id = t.id AND mr.author_id = $1::uuid
      WHERE t.slug = $3 AND t.status = 'affiliated'`,
    [viewer.id, today, slug],
  );
  if (!r || !r.code_sha256 || !r.code_accepted_at) return null;
  const [presence, events] = await Promise.all([presenceFor(viewer.id, r.id), eventsFor(access.rank, r.id)]);
  const acceptedAt = iso(r.code_accepted_at);
  return {
    ...toCard(r, presence.get(r.id) ?? [], events.get(r.id) ?? []),
    affiliation: {
      version: r.code_version ?? "", acceptedAt, sha256: r.code_sha256,
      intact: affiliationIntact({ slug: r.slug, signer: r.code_signer ?? "", acceptedAt }, r.code_version, r.code_sha256),
    },
    mine: {
      stamps: r.my_stamps, stampedToday: r.stamped_today, canReview: r.can_review,
      review: r.my_hygiene === null || r.my_discretion === null || r.my_treatment === null ? null : { hygiene: r.my_hygiene, discretion: r.my_discretion, treatment: r.my_treatment },
    },
  };
}

/* ── «Estoy en…»: la presencia la decide la Amante ──────────── */
export type MyPresence = { id: string; templeSlug: string; templeName: string; city: string; startsOn: string; endsOn: string; here: boolean; /** El Templo sigue afiliado: si no, nadie ve esta presencia. */ shown: boolean };

export async function myPresences(proId: string): Promise<MyPresence[]> {
  const rows = await q<{ id: string; slug: string; name: string; city: string; starts_on: string; ends_on: string; here: boolean; shown: boolean }>(
    `SELECT p.id, t.slug, t.name, t.city, to_char(p.starts_on, 'YYYY-MM-DD') AS starts_on, to_char(p.ends_on, 'YYYY-MM-DD') AS ends_on,
            (p.starts_on <= $2::date) AS here, (t.status = 'affiliated') AS shown
       FROM temple_presence p JOIN temples t ON t.id = p.temple_id
      WHERE p.pro_id = $1::uuid AND p.ends_on >= $2::date ORDER BY p.starts_on`,
    [proId, madridToday()],
  );
  return rows.map((r) => ({ id: r.id, templeSlug: r.slug, templeName: r.name, city: r.city, startsOn: r.starts_on, endsOn: r.ends_on, here: r.here, shown: r.shown }));
}

export type PresenceError = PresenceDatesError | "unverified" | "temple" | "overlap" | "limit";

/**
 * La Amante anuncia «Estoy en…». Es la ÚNICA función que crea una presencia y solo puede crearla para `proId`,
 * que la acción toma de la sesión. No recibe ningún otro identificador de persona.
 */
export async function announcePresence(proId: string, templeSlug: string, startsOn: string, endsOn: string): Promise<{ ok: true; id: string } | { ok: false; reason: PresenceError }> {
  const today = madridToday();
  const bad = checkPresenceDates(startsOn, endsOn, today);
  if (bad) return { ok: false, reason: bad };
  const me = await q1<{ ok: boolean }>(`SELECT (u.age_verified_at IS NOT NULL) AS ok FROM users u WHERE u.id = $1::uuid AND u.role = 'professional' AND u.status = 'active'`, [proId]);
  if (!me?.ok) return { ok: false, reason: "unverified" };
  const temple = await q1<{ id: string }>(`SELECT id FROM temples WHERE slug = $1 AND status = 'affiliated'`, [templeSlug]);
  if (!temple) return { ok: false, reason: "temple" };
  const live = await q<{ overlap: boolean }>(
    `SELECT (p.starts_on <= $3::date AND p.ends_on >= $2::date) AS overlap FROM temple_presence p WHERE p.pro_id = $1::uuid AND p.ends_on >= $4::date`,
    [proId, startsOn, endsOn, today],
  );
  if (live.some((p) => p.overlap)) return { ok: false, reason: "overlap" };
  if (live.length >= MAX_LIVE_PRESENCES) return { ok: false, reason: "limit" };
  const row = await q1<{ id: string }>(
    `INSERT INTO temple_presence (temple_id, pro_id, starts_on, ends_on) VALUES ($1::uuid, $2::uuid, $3::date, $4::date) RETURNING id`,
    [temple.id, proId, startsOn, endsOn],
  );
  return { ok: true, id: row!.id };
}

/** Solo ella quita su presencia. Con el identificador de otra persona no se borra nada. */
export async function removePresence(proId: string, presenceId: string): Promise<boolean> {
  return !!(await q1(`DELETE FROM temple_presence WHERE id = $1::uuid AND pro_id = $2::uuid RETURNING id`, [presenceId, proId]));
}

/* ── Pasaporte del Amado ────────────────────────────────────── */
export type Passport = {
  stamps: Array<{ templeSlug: string; templeName: string; city: string; on: string }>;
  total: number;
  temples: number;
  level: { level: number; name: string; next: number | null };
};

export async function getPassport(memberId: string): Promise<Passport> {
  const rows = await q<{ slug: string; name: string; city: string; on: string; temple_id: string }>(
    `SELECT t.slug, t.name, t.city, s.temple_id, to_char(s.stamped_on, 'YYYY-MM-DD') AS on
       FROM temple_stamps s JOIN temples t ON t.id = s.temple_id WHERE s.member_id = $1::uuid ORDER BY s.stamped_on DESC, s.created_at DESC LIMIT 200`,
    [memberId],
  );
  const temples = new Set(rows.map((r) => r.temple_id)).size;
  return { stamps: rows.map((r) => ({ templeSlug: r.slug, templeName: r.name, city: r.city, on: r.on })), total: rows.length, temples, level: passportLevel(temples) };
}

const sameCode = (a: string, b: string) => {
  const x = Buffer.from(normalizeCode(a));
  const y = Buffer.from(normalizeCode(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

export type StampError = "closed" | "temple" | "code" | "already";

/** Sella el pasaporte: hace falta ver la red, un Templo afiliado y el código que dice su recepción. Uno por Templo y día. */
export async function stampPassport(memberId: string, templeSlug: string, code: string): Promise<{ ok: true } | { ok: false; reason: StampError }> {
  const access = await templeAccess({ id: memberId, role: "member" });
  const isMember = await q1(`SELECT 1 AS x FROM users WHERE id = $1::uuid AND role = 'member' AND status = 'active'`, [memberId]);
  if (!access.open || !isMember) return { ok: false, reason: "closed" };
  const temple = await q1<{ id: string; reception_code: string }>(`SELECT id, reception_code FROM temples WHERE slug = $1 AND status = 'affiliated'`, [templeSlug]);
  if (!temple) return { ok: false, reason: "temple" };
  if (!sameCode(code, temple.reception_code)) return { ok: false, reason: "code" };
  const row = await q1(
    `INSERT INTO temple_stamps (temple_id, member_id, stamped_on) VALUES ($1::uuid, $2::uuid, $3::date)
     ON CONFLICT (temple_id, member_id, stamped_on) DO NOTHING RETURNING id`,
    [temple.id, memberId, madridToday()],
  );
  return row ? { ok: true } : { ok: false, reason: "already" };
}

/* ── Reseñas ────────────────────────────────────────────────── */
export type ReviewInput = { hygiene: number; discretion: number; treatment: number };

/** Una reseña por persona y Templo (volver a enviarla la sustituye). Solo quien ha estado: presencia empezada o sello. */
export async function reviewTemple(userId: string, templeSlug: string, r: ReviewInput): Promise<boolean> {
  const row = await q1(
    `INSERT INTO temple_reviews (temple_id, author_id, hygiene, discretion, treatment)
     SELECT t.id, $1::uuid, $4::smallint, $5::smallint, $6::smallint
       FROM temples t WHERE t.slug = $3 AND t.status = 'affiliated' AND ${CAN_REVIEW}
     ON CONFLICT (temple_id, author_id) DO UPDATE
       SET hygiene = EXCLUDED.hygiene, discretion = EXCLUDED.discretion, treatment = EXCLUDED.treatment, updated_at = now()
     RETURNING temple_id`,
    [userId, madridToday(), templeSlug, r.hygiene, r.discretion, r.treatment],
  );
  return !!row;
}

/** Templos que quien mira puede reseñar, con su reseña si ya la dio. */
export async function reviewableTemples(userId: string): Promise<Array<{ slug: string; name: string; city: string; review: ReviewInput | null }>> {
  const rows = await q<{ slug: string; name: string; city: string; hygiene: number | null; discretion: number | null; treatment: number | null }>(
    `SELECT t.slug, t.name, t.city, mr.hygiene, mr.discretion, mr.treatment
       FROM temples t LEFT JOIN temple_reviews mr ON mr.temple_id = t.id AND mr.author_id = $1::uuid
      WHERE t.status = 'affiliated' AND ${CAN_REVIEW} ORDER BY t.name`,
    [userId, madridToday()],
  );
  return rows.map((r) => ({ slug: r.slug, name: r.name, city: r.city, review: r.hygiene === null || r.discretion === null || r.treatment === null ? null : { hygiene: r.hygiene, discretion: r.discretion, treatment: r.treatment } }));
}

/** Templos afiliados, para elegir uno en un formulario. Solo nombre y ciudad. */
export async function templeOptions(): Promise<Array<{ slug: string; name: string; city: string }>> {
  return q<{ slug: string; name: string; city: string }>(`SELECT slug, name, city FROM temples WHERE status = 'affiliated' ORDER BY city, name`);
}

/* ── Ayuda confidencial ─────────────────────────────────────── */
/**
 * Una Amante escribe a moderación. No se le devuelve ningún historial: en su pantalla no queda rastro.
 * `urgent` lo decide el filtro de seguridad, que aquí no bloquea: sube la prioridad.
 */
export async function createHelpRequest(proId: string, templeSlug: string | null, message: string, urgent: boolean): Promise<string | null> {
  const row = await q1<{ id: string }>(
    `INSERT INTO help_requests (pro_id, temple_id, message, urgent)
     SELECT u.id, (SELECT t.id FROM temples t WHERE t.slug = $2), $3, $4::boolean
       FROM users u WHERE u.id = $1::uuid AND u.role = 'professional' AND u.status = 'active'
     RETURNING id`,
    [proId, templeSlug, message, urgent],
  );
  return row?.id ?? null;
}

export type HelpRequest = { id: string; alias: string | null; displayName: string | null; templeName: string | null; templeCity: string | null; message: string; urgent: boolean; status: "open" | "attended" | "dismissed"; createdAt: string };

/** Bandeja de moderación. Solo la llama la pantalla de administración. */
export async function listHelpRequests(): Promise<HelpRequest[]> {
  const rows = await q<{ id: string; alias: string | null; display_name: string | null; temple_name: string | null; temple_city: string | null; message: string; urgent: boolean; status: HelpRequest["status"]; created_at: Date }>(
    `SELECT h.id, pr.alias, pr.display_name, t.name AS temple_name, t.city AS temple_city, h.message, h.urgent, h.status, h.created_at
       FROM help_requests h LEFT JOIN profiles pr ON pr.user_id = h.pro_id LEFT JOIN temples t ON t.id = h.temple_id
      ORDER BY (h.status = 'open') DESC, h.urgent DESC, h.created_at DESC LIMIT 60`,
  );
  return rows.map((r) => ({ id: r.id, alias: r.alias, displayName: r.display_name, templeName: r.temple_name, templeCity: r.temple_city, message: r.message, urgent: r.urgent, status: r.status, createdAt: iso(r.created_at) }));
}

export async function handleHelpRequest(requestId: string, adminId: string, status: "attended" | "dismissed"): Promise<boolean> {
  return !!(await q1(
    `UPDATE help_requests SET status = $3, handled_at = now(), handled_by = $2::uuid WHERE id = $1::uuid AND status = 'open' RETURNING id`,
    [requestId, adminId, status],
  ));
}

/* ── Dirección: alta y gestión de Templos ───────────────────── */
export type AdminTemple = {
  id: string; slug: string; name: string; city: string; zone: string; description: string; hours: string; spaces: string[]; houseRules: string;
  status: "pending" | "affiliated" | "suspended"; contact: string; receptionCode: string;
  affiliation: { version: string; signer: string; acceptedAt: string; sha256: string; intact: boolean } | null;
  trust: Trust;
  /** Alias de la cuenta que lleva el Templo, si la tiene, y si ha aceptado el compromiso de la casa. */
  ownerAlias: string | null;
  houseTerms: boolean;
  /** Amantes que figuran en la casa. */
  houseSize: number;
  /** Cuántas presencias vivas y cuántos sellos tiene el Templo. Son totales de la casa, no de nadie. */
  livePresences: number;
  stamps: number;
  events: TempleEvent[];
};

export async function listAllTemples(): Promise<AdminTemple[]> {
  const [rows, events] = await Promise.all([
    q<TempleRow & { live_presences: number; stamps: number; owner_alias: string | null; house_terms: boolean; house_size: number }>(
      `SELECT ${TEMPLE_SELECT},
              (SELECT p.alias FROM profiles p WHERE p.user_id = t.owner_id) AS owner_alias, (t.house_terms_at IS NOT NULL) AS house_terms,
              (SELECT count(*)::int FROM temple_members m WHERE m.temple_id = t.id AND m.status = 'active') AS house_size,
              (SELECT count(*)::int FROM temple_presence p WHERE p.temple_id = t.id AND p.ends_on >= $1::date) AS live_presences,
              (SELECT count(*)::int FROM temple_stamps s WHERE s.temple_id = t.id) AS stamps
         FROM temples t ORDER BY (t.status = 'pending') DESC, t.city, t.name LIMIT 200`,
      [madridToday()],
    ),
    q<EventRow>(`SELECT id, temple_id, title, description, starts_at, min_rank FROM temple_events WHERE starts_at > now() - interval '6 hours' ORDER BY starts_at LIMIT 400`),
  ]);
  return rows.map((r) => {
    const acceptedAt = r.code_accepted_at ? iso(r.code_accepted_at) : null;
    return {
      id: r.id, slug: r.slug, name: r.name, city: r.city, zone: r.zone, description: r.description, hours: r.hours, spaces: r.spaces ?? [], houseRules: r.house_rules,
      status: r.status, contact: r.contact, receptionCode: r.reception_code,
      affiliation: acceptedAt && r.code_sha256
        ? { version: r.code_version ?? "", signer: r.code_signer ?? "", acceptedAt, sha256: r.code_sha256, intact: affiliationIntact({ slug: r.slug, signer: r.code_signer ?? "", acceptedAt }, r.code_version, r.code_sha256) }
        : null,
      ownerAlias: r.owner_alias, houseTerms: !!r.house_terms, houseSize: r.house_size,
      trust: trustOf(r), livePresences: r.live_presences, stamps: r.stamps, events: events.filter((e) => e.temple_id === r.id).map(toEvent),
    };
  });
}

export type TempleFields = { name: string; city: string; zone: string; description: string; hours: string; spaces: string[]; houseRules: string; contact: string };

export function slugify(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/g, "");
}

/** Alta de un Templo: nace pendiente, con un código de recepción propio. No aparece para nadie hasta que se afilia. */
export async function createTemple(f: TempleFields): Promise<{ id: string; slug: string } | null> {
  const slug = slugify(`${f.name} ${f.city}`);
  if (slug.length < 3) return null;
  const row = await q1<{ id: string; slug: string }>(
    `INSERT INTO temples (slug, name, city, zone, description, hours, spaces, house_rules, contact, reception_code)
     VALUES ($1, $2, $3, $4, $5, $6, $7::text[], $8, $9, $10)
     ON CONFLICT (slug) DO NOTHING RETURNING id, slug`,
    [slug, f.name, f.city, f.zone, f.description, f.hours, f.spaces, f.houseRules, f.contact, newReceptionCode(randomBytes)],
  );
  return row ?? null;
}

/** Edita la ficha. El identificador de la dirección (`slug`) no cambia: forma parte del código aceptado. */
export async function updateTemple(templeId: string, f: TempleFields): Promise<boolean> {
  return !!(await q1(
    `UPDATE temples SET name = $2, city = $3, zone = $4, description = $5, hours = $6, spaces = $7::text[], house_rules = $8, contact = $9, updated_at = now()
      WHERE id = $1::uuid RETURNING id`,
    [templeId, f.name, f.city, f.zone, f.description, f.hours, f.spaces, f.houseRules, f.contact],
  ));
}

/**
 * Afiliar: el responsable ha aceptado el código. Se guarda la versión, quién lo aceptó, cuándo y la huella SHA-256
 * del texto exacto, junto a los datos del Templo. Hace falta un responsable apuntado.
 */
export async function affiliateTemple(templeId: string): Promise<{ sha256: string } | null> {
  const t = await q1<{ slug: string; contact: string; owner_id: string | null; house_terms_at: Date | null }>(
    `SELECT slug, contact, owner_id, house_terms_at FROM temples WHERE id = $1::uuid AND status <> 'affiliated'`,
    [templeId],
  );
  if (!t || t.contact.trim().length < 3) return null;
  // Con cuenta propia, el compromiso lo acepta el propio Templo desde su panel: Dirección no lo da por aceptado.
  if (t.owner_id && !t.house_terms_at) return null;
  const acceptedAt = new Date().toISOString();
  const sha256 = affiliationHash({ slug: t.slug, signer: t.contact, acceptedAt });
  const row = await q1(
    `UPDATE temples SET status = 'affiliated', code_version = $2, code_signer = $3, code_sha256 = $4, code_accepted_at = $5::timestamptz, updated_at = now()
      WHERE id = $1::uuid AND status <> 'affiliated' RETURNING id`,
    [templeId, AFFILIATION_VERSION, t.contact, sha256, acceptedAt],
  );
  return row ? { sha256 } : null;
}

/** Suspender: el Templo deja de salir en la red, con sus presencias y eventos. No se borra nada. */
export async function suspendTemple(templeId: string): Promise<boolean> {
  return !!(await q1(`UPDATE temples SET status = 'suspended', updated_at = now() WHERE id = $1::uuid AND status = 'affiliated' RETURNING id`, [templeId]));
}

export async function setReceptionCode(templeId: string, code: string | null): Promise<string | null> {
  const next = normalizeCode(code ?? "") || newReceptionCode(randomBytes);
  if (next.length < 6 || next.length > 40) return null;
  const row = await q1(`UPDATE temples SET reception_code = $2, updated_at = now() WHERE id = $1::uuid RETURNING id`, [templeId, next]);
  return row ? next : null;
}

export async function createTempleEvent(templeId: string, e: { title: string; description: string; startsAt: string; minRank: EventRank }): Promise<string | null> {
  const row = await q1<{ id: string }>(
    `INSERT INTO temple_events (temple_id, title, description, starts_at, min_rank)
     SELECT t.id, $2, $3, $4::timestamptz, $5::smallint FROM temples t WHERE t.id = $1::uuid RETURNING id`,
    [templeId, e.title, e.description, e.startsAt, e.minRank],
  );
  return row?.id ?? null;
}

export async function deleteTempleEvent(eventId: string): Promise<boolean> {
  return !!(await q1(`DELETE FROM temple_events WHERE id = $1::uuid RETURNING id`, [eventId]));
}
