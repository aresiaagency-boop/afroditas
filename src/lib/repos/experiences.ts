import "server-only";
import { cache } from "react";
import { q, q1 } from "@/lib/db";
import { EXPERIENCE_IDS, getExperience } from "@/lib/experiences/catalog";

const NOT_BLOCKED_PAIR = `NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = $1::uuid AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1::uuid))`;

/**
 * `cache()` de React: dentro de una misma petición, las elecciones de una persona se leen una sola vez
 * aunque las pidan la página y varios repositorios. No guarda nada entre peticiones ni entre personas.
 */
export const getChoices = cache(async (userId: string): Promise<string[]> => {
  const rows = await q<{ experience_id: string }>(`SELECT experience_id FROM experience_choices WHERE user_id = $1::uuid`, [userId]);
  return rows.map((r) => r.experience_id).filter((id) => EXPERIENCE_IDS.includes(id));
});

export async function setChoice(userId: string, experienceId: string, on: boolean): Promise<boolean> {
  if (!getExperience(experienceId)) return false;
  if (on) {
    await q(`INSERT INTO experience_choices (user_id, experience_id) VALUES ($1::uuid, $2) ON CONFLICT DO NOTHING`, [userId, experienceId]);
  } else {
    await q(`DELETE FROM experience_choices WHERE user_id = $1::uuid AND experience_id = $2`, [userId, experienceId]);
  }
  return true;
}

export type Affinity = { shared: string[]; mine: string[]; theirs: string[] };

/** Afinidad pura: qué coincide y qué elige solo cada parte. Sin efectos. */
export function affinity(mine: string[], theirs: string[]): Affinity {
  const b = new Set(theirs);
  const a = new Set(mine);
  return {
    shared: EXPERIENCE_IDS.filter((id) => a.has(id) && b.has(id)),
    mine: EXPERIENCE_IDS.filter((id) => a.has(id) && !b.has(id)),
    theirs: EXPERIENCE_IDS.filter((id) => !a.has(id) && b.has(id)),
  };
}

export type FlameState = "none" | "lit" | "match";

export type AmanteAffinity = {
  userId: string;
  alias: string;
  displayName: string;
  city: string;
  verified: boolean;
  availableNow: boolean;
  offers: string[];
  shared: string[];
  flame: FlameState;
  conversationId: string | null;
  quietDays: number | null;
};

/** Para un Amado: todas las Amantes visibles, ordenadas por coincidencias con sus deseos. */
export async function amantesForAmado(memberId: string): Promise<AmanteAffinity[]> {
  // Las dos lecturas no dependen una de otra: van a la vez.
  const minePromise = getChoices(memberId);
  const rows = await q<{
    user_id: string; alias: string; display_name: string; city: string; verified: boolean; available_now: boolean;
    offers: string[] | null; lit: boolean; matched: boolean; conversation_id: string | null; quiet_days: number | null;
  }>(
    `SELECT u.id AS user_id, pr.alias, pr.display_name, pr.city, pr.verified, pr.available_now,
            (SELECT array_agg(ec.experience_id) FROM experience_choices ec WHERE ec.user_id = u.id) AS offers,
            f.member_id IS NOT NULL AS lit, f.matched_at IS NOT NULL AS matched,
            c.id AS conversation_id,
            CASE WHEN c.id IS NULL THEN NULL ELSE floor(extract(epoch FROM now() - c.last_message_at) / 86400)::int END AS quiet_days
       FROM users u
       JOIN profiles pr ON pr.user_id = u.id
       LEFT JOIN flames f ON f.pro_id = u.id AND f.member_id = $1::uuid
       LEFT JOIN conversations c ON c.pro_id = u.id AND c.member_id = $1::uuid
      WHERE u.role = 'professional' AND u.status = 'active' AND u.age_verified_at IS NOT NULL AND ${NOT_BLOCKED_PAIR}`,
    [memberId],
  );
  const mine = await minePromise;
  return rows
    .map((r) => {
      const offers = (r.offers ?? []).filter((id) => EXPERIENCE_IDS.includes(id));
      return {
        userId: r.user_id, alias: r.alias, displayName: r.display_name, city: r.city, verified: r.verified, availableNow: r.available_now,
        offers, shared: affinity(mine, offers).shared,
        flame: (r.matched ? "match" : r.lit ? "lit" : "none") as FlameState,
        conversationId: r.conversation_id, quietDays: r.quiet_days,
      };
    })
    .sort((a, b) => b.shared.length - a.shared.length || Number(b.availableNow) - Number(a.availableNow) || a.displayName.localeCompare(b.displayName));
}

export type AmadoFlame = {
  userId: string;
  alias: string;
  displayName: string;
  shared: string[];
  flame: FlameState;
  litAt: string;
  conversationId: string | null;
  quietDays: number | null;
};

/**
 * Para una Amante: SOLO los Amados que le han encendido una llama.
 * Los deseos de un Amado no se muestran a nadie a quien él no haya elegido.
 */
export async function flamesForAmante(proId: string): Promise<AmadoFlame[]> {
  const minePromise = getChoices(proId);
  const rows = await q<{
    user_id: string; alias: string; display_name: string; wishes: string[] | null; matched: boolean; created_at: Date;
    conversation_id: string | null; quiet_days: number | null;
  }>(
    `SELECT u.id AS user_id, pr.alias, pr.display_name,
            (SELECT array_agg(ec.experience_id) FROM experience_choices ec WHERE ec.user_id = u.id) AS wishes,
            f.matched_at IS NOT NULL AS matched, f.created_at, c.id AS conversation_id,
            CASE WHEN c.id IS NULL THEN NULL ELSE floor(extract(epoch FROM now() - c.last_message_at) / 86400)::int END AS quiet_days
       FROM flames f
       JOIN users u ON u.id = f.member_id AND u.status = 'active'
       JOIN profiles pr ON pr.user_id = u.id
       LEFT JOIN conversations c ON c.pro_id = f.pro_id AND c.member_id = f.member_id
      WHERE f.pro_id = $1::uuid AND ${NOT_BLOCKED_PAIR}
      ORDER BY f.matched_at IS NOT NULL, f.created_at DESC`,
    [proId],
  );
  const mine = await minePromise;
  return rows.map((r) => ({
    userId: r.user_id, alias: r.alias, displayName: r.display_name,
    // De sus deseos solo viaja lo que coincide con lo que ella ofrece.
    shared: affinity(mine, (r.wishes ?? []).filter((id) => EXPERIENCE_IDS.includes(id))).shared,
    flame: (r.matched ? "match" : "lit") as FlameState,
    litAt: new Date(r.created_at).toISOString(), conversationId: r.conversation_id, quietDays: r.quiet_days,
  }));
}

/** El Amado enciende una llama hacia una Amante. Idempotente. */
export async function lightFlame(memberId: string, proAlias: string): Promise<{ proId: string; fresh: boolean } | null> {
  const pro = await q1<{ id: string }>(
    `SELECT u.id FROM users u JOIN profiles pr ON pr.user_id = u.id
      WHERE pr.alias = $2 AND u.role = 'professional' AND u.status = 'active' AND u.age_verified_at IS NOT NULL AND ${NOT_BLOCKED_PAIR}`,
    [memberId, proAlias],
  );
  if (!pro || pro.id === memberId) return null;
  const row = await q1(`INSERT INTO flames (member_id, pro_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING RETURNING member_id`, [memberId, pro.id]);
  return { proId: pro.id, fresh: !!row };
}

export async function quenchFlame(memberId: string, proAlias: string): Promise<void> {
  await q(
    `DELETE FROM flames f USING profiles pr WHERE pr.user_id = f.pro_id AND pr.alias = $2 AND f.member_id = $1::uuid AND f.matched_at IS NULL`,
    [memberId, proAlias],
  );
}

/** La Amante corresponde: hay match y se abre la conversación. Devuelve el id de conversación. */
export async function answerFlame(proId: string, memberId: string): Promise<string | null> {
  const flame = await q1(
    `UPDATE flames SET matched_at = COALESCE(matched_at, now()) WHERE pro_id = $1::uuid AND member_id = $2::uuid
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = $1::uuid AND b.blocked_id = $2::uuid) OR (b.blocker_id = $2::uuid AND b.blocked_id = $1::uuid))
     RETURNING member_id`,
    [proId, memberId],
  );
  if (!flame) return null;
  const conv = await q1<{ id: string }>(
    `INSERT INTO conversations (pro_id, member_id) VALUES ($1::uuid, $2::uuid)
     ON CONFLICT (pro_id, member_id) DO UPDATE SET last_message_at = conversations.last_message_at RETURNING id`,
    [proId, memberId],
  );
  return conv?.id ?? null;
}

/** Experiencias que comparten las dos personas de una conversación (si el usuario pertenece a ella). */
export async function sharedInConversation(conversationId: string, userId: string): Promise<{ shared: string[]; proId: string; memberId: string } | null> {
  const conv = await q1<{ pro_id: string; member_id: string }>(
    `SELECT pro_id, member_id FROM conversations WHERE id = $1::uuid AND (pro_id = $2::uuid OR member_id = $2::uuid)`,
    [conversationId, userId],
  );
  if (!conv) return null;
  const [a, b] = await Promise.all([getChoices(conv.pro_id), getChoices(conv.member_id)]);
  return { shared: affinity(a, b).shared, proId: conv.pro_id, memberId: conv.member_id };
}

/* ── Memoria de encuentros ──────────────────────────────────── */
export type Encounter = { id: string; title: string; happenedOn: string; experienceId: string | null; myNote: string };

export async function listEncounters(conversationId: string, userId: string): Promise<Encounter[]> {
  const rows = await q<{ id: string; title: string; happened_on: Date | string; experience_id: string | null; my_note: string }>(
    `SELECT e.id, e.title, e.happened_on, e.experience_id,
            CASE WHEN e.pro_id = $2::uuid THEN e.pro_note ELSE e.member_note END AS my_note
       FROM encounters e JOIN conversations c ON c.pro_id = e.pro_id AND c.member_id = e.member_id
      WHERE c.id = $1::uuid AND (c.pro_id = $2::uuid OR c.member_id = $2::uuid)
      ORDER BY e.happened_on DESC, e.created_at DESC LIMIT 50`,
    [conversationId, userId],
  );
  return rows.map((r) => ({
    id: r.id, title: r.title, experienceId: r.experience_id, myNote: r.my_note,
    happenedOn: typeof r.happened_on === "string" ? r.happened_on.slice(0, 10) : new Date(r.happened_on).toISOString().slice(0, 10),
  }));
}

export async function addEncounter(conversationId: string, proId: string, data: { title: string; happenedOn: string; experienceId: string | null; note: string }): Promise<boolean> {
  const row = await q1(
    `INSERT INTO encounters (pro_id, member_id, experience_id, title, happened_on, pro_note)
     SELECT c.pro_id, c.member_id, $3, $4, $5::date, $6 FROM conversations c WHERE c.id = $1::uuid AND c.pro_id = $2::uuid
     RETURNING id`,
    [conversationId, proId, data.experienceId, data.title, data.happenedOn, data.note],
  );
  return !!row;
}

/** Cada parte solo puede escribir SU nota. */
export async function setEncounterNote(encounterId: string, userId: string, note: string): Promise<boolean> {
  const row = await q1(
    `UPDATE encounters SET pro_note = CASE WHEN pro_id = $2::uuid THEN $3 ELSE pro_note END,
                           member_note = CASE WHEN member_id = $2::uuid THEN $3 ELSE member_note END
      WHERE id = $1::uuid AND (pro_id = $2::uuid OR member_id = $2::uuid) RETURNING id`,
    [encounterId, userId, note],
  );
  return !!row;
}

/* ── Reservado ──────────────────────────────────────────────── */
export type VaultGrant = { viewerId: string; alias: string; displayName: string; expiresAt: string | null; active: boolean };
export type VaultItem = { id: string; kind: "photo" | "video"; title: string; mediaSeed: string; createdAt: string; grants: VaultGrant[] };

export async function listVault(ownerId: string): Promise<VaultItem[]> {
  const items = await q<{ id: string; kind: "photo" | "video"; title: string; media_seed: string; created_at: Date }>(
    `SELECT id, kind, title, media_seed, created_at FROM vault_items WHERE owner_id = $1::uuid ORDER BY created_at DESC LIMIT 60`,
    [ownerId],
  );
  const grants = await q<{ item_id: string; viewer_id: string; alias: string; display_name: string; expires_at: Date | null; active: boolean }>(
    `SELECT g.item_id, g.viewer_id, pr.alias, pr.display_name, g.expires_at,
            (g.starts_at <= now() AND (g.expires_at IS NULL OR g.expires_at > now())) AS active
       FROM vault_grants g JOIN vault_items i ON i.id = g.item_id JOIN profiles pr ON pr.user_id = g.viewer_id
      WHERE i.owner_id = $1::uuid ORDER BY g.created_at DESC`,
    [ownerId],
  );
  return items.map((i) => ({
    id: i.id, kind: i.kind, title: i.title, mediaSeed: i.media_seed, createdAt: new Date(i.created_at).toISOString(),
    grants: grants.filter((g) => g.item_id === i.id).map((g) => ({
      viewerId: g.viewer_id, alias: g.alias, displayName: g.display_name, active: g.active,
      expiresAt: g.expires_at ? new Date(g.expires_at).toISOString() : null,
    })),
  }));
}

/** Personas a las que una Amante puede dar permiso: solo sus matches. */
export async function vaultAudience(ownerId: string): Promise<Array<{ userId: string; alias: string; displayName: string }>> {
  const rows = await q<{ user_id: string; alias: string; display_name: string }>(
    `SELECT u.id AS user_id, pr.alias, pr.display_name FROM flames f
       JOIN users u ON u.id = f.member_id AND u.status = 'active' JOIN profiles pr ON pr.user_id = u.id
      WHERE f.pro_id = $1::uuid AND f.matched_at IS NOT NULL AND ${NOT_BLOCKED_PAIR} ORDER BY pr.display_name`,
    [ownerId],
  );
  return rows.map((r) => ({ userId: r.user_id, alias: r.alias, displayName: r.display_name }));
}

export async function createVaultItem(ownerId: string, kind: "photo" | "video", title: string): Promise<string> {
  const row = await q1<{ id: string }>(
    `INSERT INTO vault_items (owner_id, kind, title, media_seed) VALUES ($1::uuid, $2, $3, $4) RETURNING id`,
    [ownerId, kind, title, `vault-${ownerId.slice(-6)}-${Date.now()}`],
  );
  return row!.id;
}

export async function deleteVaultItem(ownerId: string, itemId: string): Promise<void> {
  await q(`DELETE FROM vault_items WHERE id = $1::uuid AND owner_id = $2::uuid`, [itemId, ownerId]);
}

/** Da permiso a un match por un tiempo (horas) o sin fecha de fin. Solo sobre piezas propias y solo a matches. */
export async function grantVault(ownerId: string, itemId: string, viewerId: string, hours: number | null): Promise<boolean> {
  const row = await q1(
    `INSERT INTO vault_grants (item_id, viewer_id, starts_at, expires_at)
     SELECT i.id, f.member_id, now(), CASE WHEN $4::int IS NULL THEN NULL ELSE now() + make_interval(hours => $4::int) END
       FROM vault_items i JOIN flames f ON f.pro_id = i.owner_id AND f.member_id = $3::uuid AND f.matched_at IS NOT NULL
      WHERE i.id = $1::uuid AND i.owner_id = $2::uuid
     ON CONFLICT (item_id, viewer_id) DO UPDATE SET starts_at = now(), expires_at = EXCLUDED.expires_at
     RETURNING item_id`,
    [itemId, ownerId, viewerId, hours],
  );
  return !!row;
}

export async function revokeVault(ownerId: string, itemId: string, viewerId: string): Promise<void> {
  await q(
    `DELETE FROM vault_grants g USING vault_items i WHERE i.id = g.item_id AND i.owner_id = $2::uuid AND g.item_id = $1::uuid AND g.viewer_id = $3::uuid`,
    [itemId, ownerId, viewerId],
  );
}

export type GrantedItem = { id: string; kind: "photo" | "video"; title: string; mediaSeed: string; expiresAt: string | null };

/** Lo que un Amado puede ver de una Amante AHORA: permiso suyo, empezado y sin caducar. */
export async function vaultVisibleTo(viewerId: string, ownerId: string): Promise<GrantedItem[]> {
  const rows = await q<{ id: string; kind: "photo" | "video"; title: string; media_seed: string; expires_at: Date | null }>(
    `SELECT i.id, i.kind, i.title, i.media_seed, g.expires_at
       FROM vault_grants g JOIN vault_items i ON i.id = g.item_id
      WHERE g.viewer_id = $1::uuid AND i.owner_id = $2::uuid
        AND g.starts_at <= now() AND (g.expires_at IS NULL OR g.expires_at > now())
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = $1::uuid AND b.blocked_id = $2::uuid) OR (b.blocker_id = $2::uuid AND b.blocked_id = $1::uuid))
      ORDER BY i.created_at DESC`,
    [viewerId, ownerId],
  );
  return rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, mediaSeed: r.media_seed, expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : null }));
}
