import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { q, q1 } from "@/lib/db";
import { checkLogo, HOUSE_TERMS_VERSION, houseTermsHash, houseTermsIntact, MAX_OPEN_INVITES, REINVITE_AFTER_DAYS, type LogoError, type LogoMime } from "@/lib/temples/house";
import { newReceptionCode } from "@/lib/temples/network";
import { slugify } from "./temples";

/**
 * La cuenta de un Templo y su casa.
 *
 * Reglas que este archivo hace cumplir:
 *  - Una cuenta de Templo solo toca SU Templo: toda sentencia lleva `owner_id = $cuenta`.
 *  - El Templo invita; solo la Amante acepta, y solo ella decide si la casa sale en su perfil. Se va cuando quiere.
 *  - Aquí no se lee ni se escribe ninguna tabla de mensajes, deseos, acuerdos, ingresos, pedidos o agenda, y no hay
 *    importes: un Templo no cobra nada a una Amante. Lo comprueba `tests/house.test.ts`.
 *  - En la casa pública solo salen Amantes visibles: activas y con la edad verificada por AFRODITAS.
 */
const iso = (d: Date | string | null): string | null => (d == null ? null : new Date(d).toISOString());

export type HouseFields = {
  name: string; legalName: string; city: string; zone: string; address: string; phone: string; website: string; hours: string; description: string; spaces: string[]; houseRules: string;
};

export type MyTemple = HouseFields & {
  id: string; slug: string; status: "pending" | "affiliated" | "suspended"; receptionCode: string;
  logo: { sha256: string } | null;
  terms: { version: string; signer: string; acceptedAt: string; sha256: string; intact: boolean } | null;
};

type MyRow = {
  id: string; slug: string; name: string; legal_name: string; city: string; zone: string; address: string; phone: string; website: string; hours: string; description: string;
  spaces: string[] | null; house_rules: string; status: MyTemple["status"]; reception_code: string; logo_sha256: string | null;
  house_terms_version: string | null; house_terms_signer: string | null; house_terms_sha256: string | null; house_terms_at: Date | null;
};

/** El Templo de esta cuenta, o `null` si aún no lo ha dado de alta. */
export async function myTemple(ownerId: string): Promise<MyTemple | null> {
  const r = await q1<MyRow>(
    `SELECT id, slug, name, legal_name, city, zone, address, phone, website, hours, description, spaces, house_rules, status, reception_code, logo_sha256,
            house_terms_version, house_terms_signer, house_terms_sha256, house_terms_at
       FROM temples WHERE owner_id = $1::uuid`,
    [ownerId],
  );
  if (!r) return null;
  const acceptedAt = iso(r.house_terms_at);
  return {
    id: r.id, slug: r.slug, name: r.name, legalName: r.legal_name, city: r.city, zone: r.zone, address: r.address, phone: r.phone, website: r.website, hours: r.hours,
    description: r.description, spaces: r.spaces ?? [], houseRules: r.house_rules, status: r.status, receptionCode: r.reception_code,
    logo: r.logo_sha256 ? { sha256: r.logo_sha256 } : null,
    terms: acceptedAt && r.house_terms_sha256
      ? { version: r.house_terms_version ?? "", signer: r.house_terms_signer ?? "", acceptedAt, sha256: r.house_terms_sha256, intact: houseTermsIntact({ slug: r.slug, signer: r.house_terms_signer ?? "", acceptedAt }, r.house_terms_version, r.house_terms_sha256) }
      : null,
  };
}

export type SaveError = "account" | "slug";

/**
 * Guarda la ficha. La primera vez da de alta el Templo de esta cuenta, pendiente: no lo ve nadie hasta que
 * Dirección lo afilia. Después solo cambia los datos; la dirección (`slug`) no cambia nunca.
 */
export async function saveMyTemple(ownerId: string, f: HouseFields): Promise<{ ok: true; slug: string; created: boolean } | { ok: false; reason: SaveError }> {
  const owner = await q1(`SELECT 1 AS x FROM users WHERE id = $1::uuid AND role = 'temple' AND status = 'active'`, [ownerId]);
  if (!owner) return { ok: false, reason: "account" };
  const params = [ownerId, f.name, f.legalName, f.city, f.zone, f.address, f.phone, f.website, f.hours, f.description, f.spaces, f.houseRules];
  const updated = await q1<{ slug: string }>(
    `UPDATE temples SET name = $2, legal_name = $3, city = $4, zone = $5, address = $6, phone = $7, website = $8, hours = $9, description = $10, spaces = $11::text[],
            house_rules = $12, updated_at = now()
      WHERE owner_id = $1::uuid RETURNING slug`,
    params,
  );
  if (updated) return { ok: true, slug: updated.slug, created: false };
  const slug = slugify(`${f.name} ${f.city}`);
  if (slug.length < 3) return { ok: false, reason: "slug" };
  const created = await q1<{ slug: string }>(
    `INSERT INTO temples (owner_id, name, legal_name, city, zone, address, phone, website, hours, description, spaces, house_rules, slug, contact, reception_code)
     VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::text[], $12, $13, $3, $14)
     ON CONFLICT DO NOTHING RETURNING slug`,
    [...params, slug, newReceptionCode(randomBytes)],
  );
  return created ? { ok: true, slug: created.slug, created: true } : { ok: false, reason: "slug" };
}

/** El responsable acepta el compromiso de la casa. Queda la versión, quién firma, cuándo y la huella del texto exacto. */
export async function acceptHouseTerms(ownerId: string, signer: string, now: Date = new Date()): Promise<{ sha256: string } | null> {
  const t = await q1<{ slug: string }>(`SELECT slug FROM temples WHERE owner_id = $1::uuid`, [ownerId]);
  if (!t) return null;
  const acceptedAt = now.toISOString();
  const sha256 = houseTermsHash({ slug: t.slug, signer, acceptedAt });
  const row = await q1(
    `UPDATE temples SET house_terms_version = $2, house_terms_signer = $3, house_terms_sha256 = $4, house_terms_at = $5::timestamptz, contact = $3, updated_at = now()
      WHERE owner_id = $1::uuid RETURNING id`,
    [ownerId, HOUSE_TERMS_VERSION, signer, sha256, acceptedAt],
  );
  return row ? { sha256 } : null;
}

/* ── Logotipo ───────────────────────────────────────────────── */
export async function setMyLogo(ownerId: string, bytes: Uint8Array): Promise<{ ok: true } | { ok: false; reason: LogoError | "temple" }> {
  const check = checkLogo(bytes);
  if (!check.ok) return check;
  const buf = Buffer.from(bytes);
  const row = await q1(`UPDATE temples SET logo_mime = $2, logo_b64 = $3, logo_sha256 = $4, updated_at = now() WHERE owner_id = $1::uuid RETURNING id`, [
    ownerId, check.mime, buf.toString("base64"), createHash("sha256").update(buf).digest("hex"),
  ]);
  return row ? { ok: true } : { ok: false, reason: "temple" };
}

export async function removeMyLogo(ownerId: string): Promise<boolean> {
  return !!(await q1(`UPDATE temples SET logo_mime = NULL, logo_b64 = NULL, logo_sha256 = NULL, updated_at = now() WHERE owner_id = $1::uuid AND logo_b64 IS NOT NULL RETURNING id`, [ownerId]));
}

/**
 * El logotipo de un Templo. Lo ve cualquiera con sesión si el Templo está afiliado; pendiente o suspendido,
 * solo su cuenta y Dirección.
 */
export async function templeLogo(slug: string, viewer: { id: string; role: string }): Promise<{ mime: LogoMime; bytes: Buffer; sha256: string } | null> {
  const r = await q1<{ logo_mime: LogoMime; logo_b64: string; logo_sha256: string }>(
    `SELECT logo_mime, logo_b64, logo_sha256 FROM temples
      WHERE slug = $1 AND logo_b64 IS NOT NULL AND (status = 'affiliated' OR owner_id = $2::uuid OR $3 = 'admin')`,
    [slug, viewer.id, viewer.role],
  );
  return r ? { mime: r.logo_mime, bytes: Buffer.from(r.logo_b64, "base64"), sha256: r.logo_sha256 } : null;
}

/* ── La casa: las Amantes que han aceptado ──────────────────── */
export type HouseMember = { id: string; alias: string; displayName: string; verified: boolean; status: "invited" | "active" | "declined" | "ended"; invitedAt: string; answeredAt: string | null; endedAt: string | null; endedBy: string | null };

/** La lista de la casa, para la cuenta del Templo: alias, nombre visible, si está verificada y el estado. Nada más de nadie. */
export async function myHouse(ownerId: string): Promise<HouseMember[]> {
  const rows = await q<{ id: string; alias: string; display_name: string; verified: boolean; status: HouseMember["status"]; invited_at: Date; answered_at: Date | null; ended_at: Date | null; ended_by: string | null }>(
    `SELECT m.id, p.alias, p.display_name, (u.age_verified_at IS NOT NULL) AS verified, m.status, m.invited_at, m.answered_at, m.ended_at, m.ended_by
       FROM temple_members m JOIN temples t ON t.id = m.temple_id AND t.owner_id = $1::uuid
       JOIN users u ON u.id = m.pro_id JOIN profiles p ON p.user_id = u.id
      ORDER BY (m.status = 'active') DESC, (m.status = 'invited') DESC, coalesce(m.ended_at, m.answered_at, m.invited_at) DESC LIMIT 300`,
    [ownerId],
  );
  return rows.map((r) => ({ id: r.id, alias: r.alias, displayName: r.display_name, verified: r.verified, status: r.status, invitedAt: iso(r.invited_at)!, answeredAt: iso(r.answered_at), endedAt: iso(r.ended_at), endedBy: r.ended_by }));
}

export type InviteError = "temple" | "terms" | "pro" | "exists" | "wait" | "limit";

/**
 * El Templo invita a una Amante por su alias. Hace falta haber aceptado el compromiso. Si ella dijo que no o se fue,
 * no se la puede volver a invitar hasta pasado un tiempo: nadie insiste.
 */
export async function inviteToHouse(ownerId: string, alias: string): Promise<{ ok: true; proId: string; templeName: string } | { ok: false; reason: InviteError }> {
  const t = await q1<{ id: string; name: string; house_terms_at: Date | null; status: string }>(`SELECT id, name, house_terms_at, status FROM temples WHERE owner_id = $1::uuid`, [ownerId]);
  if (!t || t.status === "suspended") return { ok: false, reason: "temple" };
  if (!t.house_terms_at) return { ok: false, reason: "terms" };
  const pro = await q1<{ id: string }>(`SELECT u.id FROM users u JOIN profiles p ON p.user_id = u.id WHERE p.alias = $1 AND u.role = 'professional' AND u.status = 'active'`, [alias]);
  if (!pro) return { ok: false, reason: "pro" };
  const past = await q1<{ live: boolean; recent: boolean }>(
    `SELECT bool_or(status IN ('invited','active')) AS live,
            bool_or((status = 'declined' AND answered_at > now() - make_interval(days => $3::int)) OR (status = 'ended' AND ended_by = 'pro' AND ended_at > now() - make_interval(days => $3::int))) AS recent
       FROM temple_members WHERE temple_id = $1::uuid AND pro_id = $2::uuid`,
    [t.id, pro.id, REINVITE_AFTER_DAYS],
  );
  if (past?.live) return { ok: false, reason: "exists" };
  if (past?.recent) return { ok: false, reason: "wait" };
  const open = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM temple_members WHERE temple_id = $1::uuid AND status = 'invited'`, [t.id]);
  if ((open?.n ?? 0) >= MAX_OPEN_INVITES) return { ok: false, reason: "limit" };
  const row = await q1(`INSERT INTO temple_members (temple_id, pro_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING RETURNING id`, [t.id, pro.id]);
  return row ? { ok: true, proId: pro.id, templeName: t.name } : { ok: false, reason: "exists" };
}

/** El Templo retira una invitación o deja de tener a una Amante en su lista. */
export async function endByTemple(ownerId: string, memberId: string): Promise<{ proId: string; templeName: string } | null> {
  const row = await q1<{ pro_id: string; name: string }>(
    `UPDATE temple_members m SET status = 'ended', ended_at = now(), ended_by = 'temple'
       FROM temples t WHERE t.id = m.temple_id AND t.owner_id = $1::uuid AND m.id = $2::uuid AND m.status IN ('invited','active')
     RETURNING m.pro_id, t.name`,
    [ownerId, memberId],
  );
  return row ? { proId: row.pro_id, templeName: row.name } : null;
}

/* ── Lo de ella: contestar, enseñar o no, irse ──────────────── */
export type MyHouse = {
  id: string; status: "invited" | "active"; showOnProfile: boolean; invitedAt: string;
  temple: { slug: string; name: string; city: string; zone: string; hasLogo: boolean; affiliated: boolean };
};

/** Las invitaciones sin contestar y las casas donde figura una Amante. */
export async function housesOf(proId: string): Promise<MyHouse[]> {
  const rows = await q<{ id: string; status: MyHouse["status"]; show_on_profile: boolean; invited_at: Date; slug: string; name: string; city: string; zone: string; has_logo: boolean; affiliated: boolean }>(
    `SELECT m.id, m.status, m.show_on_profile, m.invited_at, t.slug, t.name, t.city, t.zone, (t.logo_b64 IS NOT NULL) AS has_logo, (t.status = 'affiliated') AS affiliated
       FROM temple_members m JOIN temples t ON t.id = m.temple_id AND t.status <> 'suspended'
      WHERE m.pro_id = $1::uuid AND m.status IN ('invited','active') ORDER BY (m.status = 'invited') DESC, m.invited_at DESC`,
    [proId],
  );
  return rows.map((r) => ({ id: r.id, status: r.status, showOnProfile: r.show_on_profile, invitedAt: iso(r.invited_at)!, temple: { slug: r.slug, name: r.name, city: r.city, zone: r.zone, hasLogo: r.has_logo, affiliated: r.affiliated } }));
}

/** Solo la Amante invitada contesta. Devuelve la cuenta del Templo, para avisarle. */
export async function answerInvite(proId: string, memberId: string, accept: boolean): Promise<{ ownerId: string | null; templeName: string } | null> {
  const row = await q1<{ owner_id: string | null; name: string }>(
    `UPDATE temple_members m SET status = $3, answered_at = now()
       FROM temples t WHERE t.id = m.temple_id AND m.id = $2::uuid AND m.pro_id = $1::uuid AND m.status = 'invited'
     RETURNING t.owner_id, t.name`,
    [proId, memberId, accept ? "active" : "declined"],
  );
  return row ? { ownerId: row.owner_id, templeName: row.name } : null;
}

/** Ella se va de una casa cuando quiere. No hay condición ni coste. */
export async function leaveHouse(proId: string, memberId: string): Promise<{ ownerId: string | null; templeName: string } | null> {
  const row = await q1<{ owner_id: string | null; name: string }>(
    `UPDATE temple_members m SET status = 'ended', ended_at = now(), ended_by = 'pro'
       FROM temples t WHERE t.id = m.temple_id AND m.id = $2::uuid AND m.pro_id = $1::uuid AND m.status = 'active'
     RETURNING t.owner_id, t.name`,
    [proId, memberId],
  );
  return row ? { ownerId: row.owner_id, templeName: row.name } : null;
}

/** Solo ella decide si los datos de la casa salen en su perfil. */
export async function setHouseOnProfile(proId: string, memberId: string, show: boolean): Promise<boolean> {
  return !!(await q1(`UPDATE temple_members SET show_on_profile = $3::boolean WHERE id = $2::uuid AND pro_id = $1::uuid AND status = 'active' RETURNING id`, [proId, memberId, show]));
}

/* ── Lo público ─────────────────────────────────────────────── */
export type HouseContact = { slug: string; name: string; city: string; zone: string; address: string; phone: string; website: string; hours: string; hasLogo: boolean };

/**
 * Las casas que una Amante enseña en su perfil. Solo Templos afiliados y solo si ella lo tiene activado.
 * Quién puede ver la red de Templos lo decide quien llama (`templeAccess`).
 */
export async function housesOnProfile(proId: string): Promise<HouseContact[]> {
  const rows = await q<{ slug: string; name: string; city: string; zone: string; address: string; phone: string; website: string; hours: string; has_logo: boolean }>(
    `SELECT t.slug, t.name, t.city, t.zone, t.address, t.phone, t.website, t.hours, (t.logo_b64 IS NOT NULL) AS has_logo
       FROM temple_members m JOIN temples t ON t.id = m.temple_id AND t.status = 'affiliated'
      WHERE m.pro_id = $1::uuid AND m.status = 'active' AND m.show_on_profile ORDER BY t.name`,
    [proId],
  );
  return rows.map((r) => ({ slug: r.slug, name: r.name, city: r.city, zone: r.zone, address: r.address, phone: r.phone, website: r.website, hours: r.hours, hasLogo: r.has_logo }));
}

export type HouseFace = { alias: string; displayName: string };

/** Las Amantes de la casa que ve `viewerId` en la ficha de un Templo afiliado: activas, verificadas y sin bloqueo con quien mira. */
export async function houseFaces(templeId: string, viewerId: string): Promise<HouseFace[]> {
  const rows = await q<{ alias: string; display_name: string }>(
    `SELECT p.alias, p.display_name
       FROM temple_members m JOIN temples t ON t.id = m.temple_id AND t.status = 'affiliated'
       JOIN users u ON u.id = m.pro_id AND u.role = 'professional' AND u.status = 'active' AND u.age_verified_at IS NOT NULL
       JOIN profiles p ON p.user_id = u.id
      WHERE m.temple_id = $1::uuid AND m.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = $2::uuid AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $2::uuid))
      ORDER BY p.display_name LIMIT 200`,
    [templeId, viewerId],
  );
  return rows.map((r) => ({ alias: r.alias, displayName: r.display_name }));
}

/** Datos públicos de contacto de un Templo afiliado, para su ficha. */
export async function templeContact(templeId: string): Promise<{ legalName: string; address: string; phone: string; website: string; hasLogo: boolean; owned: boolean } | null> {
  const r = await q1<{ legal_name: string; address: string; phone: string; website: string; has_logo: boolean; owned: boolean }>(
    `SELECT legal_name, address, phone, website, (logo_b64 IS NOT NULL) AS has_logo, (owner_id IS NOT NULL) AS owned FROM temples WHERE id = $1::uuid AND status = 'affiliated'`,
    [templeId],
  );
  return r ? { legalName: r.legal_name, address: r.address, phone: r.phone, website: r.website, hasLogo: r.has_logo, owned: r.owned } : null;
}
