import "server-only";
import { q, q1 } from "@/lib/db";
import { decodeCursor, encodeCursor } from "@/lib/security/cursor";
import type { FeedPage, FeedPost, ProfileCard, Service, Universe, Visibility } from "@/lib/types";

type PostRow = {
  id: string; kind: FeedPost["kind"]; caption: string; visibility: Visibility; rating: FeedPost["rating"]; media_seed: string; media_url: string | null;
  created_at: Date; cursor_t: string; alias: string; display_name: string; verified: boolean; city: string;
  reactions: number; comments: number; reacted: boolean; saved: boolean; unlocked: boolean;
};

const POST_SELECT = `
  p.id, p.kind, p.caption, p.visibility, p.rating, p.media_seed, p.media_url, p.created_at,
  to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_t,
  pr.alias, pr.display_name, pr.verified, pr.city,
  (SELECT count(*)::int FROM reactions r WHERE r.post_id = p.id) AS reactions,
  (SELECT count(*)::int FROM comments c WHERE c.post_id = p.id AND c.status = 'visible') AS comments,
  EXISTS (SELECT 1 FROM reactions r WHERE r.post_id = p.id AND r.user_id = $1::uuid) AS reacted,
  EXISTS (SELECT 1 FROM collection_items ci JOIN collections co ON co.id = ci.collection_id
           WHERE ci.post_id = p.id AND co.owner_id = $1::uuid) AS saved,
  (p.visibility = 'public' OR p.author_id = $1::uuid OR $2::boolean
    OR (p.visibility = 'followers' AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $1::uuid AND f.followee_id = p.author_id))
    OR (p.visibility IN ('followers','subscribers') AND EXISTS (SELECT 1 FROM subscriptions s WHERE s.member_id = $1::uuid AND s.pro_id = p.author_id AND s.status = 'active'))
  ) AS unlocked`;

const NOT_BLOCKED = `NOT EXISTS (SELECT 1 FROM blocks b
  WHERE (b.blocker_id = $1::uuid AND b.blocked_id = p.author_id)
     OR (b.blocker_id = p.author_id AND b.blocked_id = $1::uuid))`;

/**
 * Una Amante no es visible para terceros hasta que moderación verifica su edad.
 * Ella misma y administración sí la ven. Google no acredita la mayoría de edad.
 */
const listed = (userCol: string, viewerParam: string) => `NOT EXISTS (SELECT 1 FROM users lu
  WHERE lu.id = ${userCol} AND lu.role = 'professional' AND lu.age_verified_at IS NULL AND lu.id <> ${viewerParam}::uuid
    AND NOT EXISTS (SELECT 1 FROM users la WHERE la.id = ${viewerParam}::uuid AND la.role = 'admin'))`;

/**
 * La imagen de una publicación. Hoy la casa no tiene almacén de medios: solo se sirven las imágenes de ejemplo
 * que van con la aplicación (`public/demo`). Cualquier otra dirección se ignora y se pinta la portada generada.
 */
export function demoMedia(url: string | null | undefined): string | null {
  return url && /^\/demo\/[a-z0-9-]+\.webp$/.test(url) ? url : null;
}

function toPost(r: PostRow): FeedPost {
  return {
    id: r.id,
    kind: r.kind,
    // El contenido restringido no sale del servidor: ni medio ni texto completo.
    caption: r.unlocked ? r.caption : "",
    visibility: r.visibility,
    mediaSeed: r.unlocked ? r.media_seed : "locked",
    rating: r.rating,
    mediaUrl: r.unlocked ? demoMedia(r.media_url) : null,
    createdAt: new Date(r.created_at).toISOString(),
    author: { alias: r.alias, displayName: r.display_name, verified: r.verified, city: r.city },
    reactions: r.reactions,
    comments: r.comments,
    reacted: r.reacted,
    saved: r.saved,
    unlocked: r.unlocked,
  };
}

export async function getFeed(viewer: { id: string; role: string }, rawCursor?: string | null, limit = 8): Promise<FeedPage> {
  const cursor = decodeCursor(rawCursor);
  const take = Math.min(Math.max(limit, 1), 24);
  const rows = await q<PostRow>(
    `SELECT ${POST_SELECT}
       FROM posts p JOIN profiles pr ON pr.user_id = p.author_id
      WHERE p.status = 'published' AND p.kind IN ('photo','reel') AND ${NOT_BLOCKED} AND ${listed("p.author_id", "$1")}
        AND ($3::timestamptz IS NULL OR (p.created_at, p.id) < ($3::timestamptz, $4::uuid))
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT $5::int`,
    [viewer.id, viewer.role === "admin", cursor?.t ?? null, cursor?.id ?? null, take + 1],
  );
  const page = rows.slice(0, take);
  const last = page[page.length - 1];
  return {
    posts: page.map(toPost),
    nextCursor: rows.length > take && last ? encodeCursor({ t: last.cursor_t, id: last.id }) : null,
  };
}

export async function getStories(viewerId: string) {
  return q<{ id: string; alias: string; display_name: string; caption: string; media_seed: string }>(
    `SELECT DISTINCT ON (p.author_id) p.id, pr.alias, pr.display_name, p.caption, p.media_seed
       FROM posts p JOIN profiles pr ON pr.user_id = p.author_id
      WHERE p.kind = 'story' AND p.status = 'published' AND p.expires_at > now() AND ${NOT_BLOCKED} AND ${listed("p.author_id", "$1")}
      ORDER BY p.author_id, p.created_at DESC`,
    [viewerId],
  );
}

export async function getPostsByAuthor(viewer: { id: string; role: string }, authorId: string): Promise<FeedPost[]> {
  const rows = await q<PostRow>(
    `SELECT ${POST_SELECT}
       FROM posts p JOIN profiles pr ON pr.user_id = p.author_id
      WHERE p.author_id = $3::uuid AND p.status = 'published' AND p.kind IN ('photo','reel')
      ORDER BY p.created_at DESC LIMIT 30`,
    [viewer.id, viewer.role === "admin", authorId],
  );
  return rows.map(toPost);
}

export async function getSavedPosts(viewer: { id: string; role: string }, collectionId: string): Promise<FeedPost[]> {
  const rows = await q<PostRow>(
    `SELECT ${POST_SELECT}
       FROM collection_items ci
       JOIN collections col ON col.id = ci.collection_id AND col.owner_id = $1::uuid
       JOIN posts p ON p.id = ci.post_id AND p.status = 'published'
       JOIN profiles pr ON pr.user_id = p.author_id
      WHERE ci.collection_id = $3::uuid
      ORDER BY ci.created_at DESC`,
    [viewer.id, viewer.role === "admin", collectionId],
  );
  return rows.map(toPost);
}

export async function getCollections(ownerId: string) {
  return q<{ id: string; name: string; items: number; cover_seed: string | null }>(
    `SELECT c.id, c.name,
            (SELECT count(*)::int FROM collection_items ci WHERE ci.collection_id = c.id) AS items,
            (SELECT p.media_seed FROM collection_items ci JOIN posts p ON p.id = ci.post_id
              WHERE ci.collection_id = c.id AND p.visibility = 'public' ORDER BY ci.created_at DESC LIMIT 1) AS cover_seed
       FROM collections c WHERE c.owner_id = $1::uuid ORDER BY c.created_at`,
    [ownerId],
  );
}

type ProfileRow = {
  user_id: string; alias: string; display_name: string; bio: string; city: string; universe: Universe | null;
  tags: string[]; languages: string[]; verified: boolean; available_now: boolean; from_cents: number | null;
};
const PROFILE_SELECT = `pr.user_id, pr.alias, pr.display_name, pr.bio, pr.city, pr.universe, pr.tags, pr.languages,
  pr.verified, pr.available_now,
  (SELECT min(s.price_cents)::int FROM services s WHERE s.pro_id = pr.user_id) AS from_cents`;

function toProfile(r: ProfileRow): ProfileCard {
  return {
    userId: r.user_id, alias: r.alias, displayName: r.display_name, bio: r.bio, city: r.city, universe: r.universe,
    tags: r.tags ?? [], languages: r.languages ?? [], verified: r.verified, availableNow: r.available_now, fromCents: r.from_cents,
  };
}

export async function searchProfessionals(viewerId: string, opts: { q?: string; universe?: string; availableNow?: boolean }): Promise<ProfileCard[]> {
  const term = (opts.q ?? "").trim().toLowerCase().slice(0, 60);
  const like = `%${term.replace(/[%_\\]/g, "\\$&")}%`;
  const rows = await q<ProfileRow>(
    `SELECT ${PROFILE_SELECT}
       FROM profiles pr JOIN users u ON u.id = pr.user_id
      WHERE u.role = 'professional' AND u.status = 'active' AND ${listed("pr.user_id", "$1")}
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = $1::uuid AND b.blocked_id = pr.user_id) OR (b.blocker_id = pr.user_id AND b.blocked_id = $1::uuid))
        AND ($2::text = '' OR lower(pr.alias) LIKE $3 OR lower(pr.display_name) LIKE $3 OR lower(pr.city) LIKE $3
             OR EXISTS (SELECT 1 FROM unnest(pr.tags) t WHERE lower(t) LIKE $3))
        AND ($4::text IS NULL OR pr.universe = $4::text)
        AND (NOT $5::boolean OR pr.available_now)
      ORDER BY pr.available_now DESC, pr.verified DESC, pr.display_name
      LIMIT 40`,
    [viewerId, term, like, opts.universe ?? null, !!opts.availableNow],
  );
  return rows.map(toProfile);
}

export async function getProfileByAlias(alias: string, viewerId: string) {
  const row = await q1<ProfileRow & { role: string; is_private: boolean; motto: string; story: string; followers: number; following: number; posts: number; is_following: boolean; is_subscribed: boolean; blocked: boolean }>(
    `SELECT ${PROFILE_SELECT}, u.role, pr.is_private, pr.motto, pr.story,
            (SELECT count(*)::int FROM follows f WHERE f.followee_id = pr.user_id) AS followers,
            (SELECT count(*)::int FROM follows f WHERE f.follower_id = pr.user_id) AS following,
            (SELECT count(*)::int FROM posts p WHERE p.author_id = pr.user_id AND p.status = 'published' AND p.kind <> 'story') AS posts,
            EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $2::uuid AND f.followee_id = pr.user_id) AS is_following,
            EXISTS (SELECT 1 FROM subscriptions s WHERE s.member_id = $2::uuid AND s.pro_id = pr.user_id AND s.status = 'active') AS is_subscribed,
            EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = $2::uuid AND b.blocked_id = pr.user_id) OR (b.blocker_id = pr.user_id AND b.blocked_id = $2::uuid)) AS blocked
       FROM profiles pr JOIN users u ON u.id = pr.user_id
      WHERE pr.alias = $1 AND u.status = 'active' AND u.role <> 'temple' AND ${listed("pr.user_id", "$2")}`,
    [alias.toLowerCase(), viewerId],
  );
  if (!row || row.blocked) return null;
  return {
    ...toProfile(row),
    role: row.role,
    isPrivate: row.is_private,
    motto: row.motto,
    story: row.story,
    followers: row.followers,
    following: row.following,
    posts: row.posts,
    isFollowing: row.is_following,
    isSubscribed: row.is_subscribed,
  };
}

export async function getServices(proId: string): Promise<Service[]> {
  const rows = await q<{ id: string; name: string; description: string; duration_min: number; price_cents: number; currency: string }>(
    `SELECT id, name, description, duration_min, price_cents, currency FROM services WHERE pro_id = $1::uuid ORDER BY position`,
    [proId],
  );
  return rows.map((r) => ({ id: r.id, name: r.name, description: r.description, durationMin: r.duration_min, priceCents: r.price_cents, currency: r.currency }));
}

export async function getComments(postId: string, viewer: { id: string; role: string }) {
  // Solo se listan comentarios de publicaciones que el espectador puede ver.
  return q<{ id: string; body: string; created_at: Date; alias: string; display_name: string }>(
    `SELECT c.id, c.body, c.created_at, pr.alias, pr.display_name
       FROM comments c JOIN profiles pr ON pr.user_id = c.author_id JOIN posts p ON p.id = c.post_id
      WHERE c.post_id = $3::uuid AND c.status = 'visible'
        AND (p.visibility = 'public' OR p.author_id = $1::uuid OR $2::boolean
          OR (p.visibility = 'followers' AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $1::uuid AND f.followee_id = p.author_id))
          OR (p.visibility IN ('followers','subscribers') AND EXISTS (SELECT 1 FROM subscriptions s WHERE s.member_id = $1::uuid AND s.pro_id = p.author_id AND s.status = 'active')))
      ORDER BY c.created_at DESC LIMIT 50`,
    [viewer.id, viewer.role === "admin", postId],
  );
}

/** ¿Puede este espectador ver (y por tanto reaccionar/comentar/guardar) la publicación? */
export async function canViewPost(postId: string, viewer: { id: string; role: string }): Promise<boolean> {
  const row = await q1<{ ok: boolean }>(
    `SELECT (p.visibility = 'public' OR p.author_id = $1::uuid OR $2::boolean
          OR (p.visibility = 'followers' AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $1::uuid AND f.followee_id = p.author_id))
          OR (p.visibility IN ('followers','subscribers') AND EXISTS (SELECT 1 FROM subscriptions s WHERE s.member_id = $1::uuid AND s.pro_id = p.author_id AND s.status = 'active'))) AS ok
       FROM posts p WHERE p.id = $3::uuid AND p.status = 'published' AND ${NOT_BLOCKED}`,
    [viewer.id, viewer.role === "admin", postId],
  );
  return !!row?.ok;
}

export async function getNotifications(userId: string) {
  return q<{ id: string; kind: string; title: string; body: string; href: string | null; read_at: Date | null; created_at: Date }>(
    `SELECT id, kind, title, body, href, read_at, created_at FROM notifications WHERE user_id = $1::uuid ORDER BY created_at DESC LIMIT 40`,
    [userId],
  );
}

export async function countUnread(userId: string): Promise<{ notifications: number; messages: number }> {
  const row = await q1<{ n: number; m: number }>(
    `SELECT (SELECT count(*)::int FROM notifications WHERE user_id = $1::uuid AND read_at IS NULL) AS n,
            (SELECT count(*)::int FROM messages m JOIN conversations c ON c.id = m.conversation_id
              WHERE (c.pro_id = $1::uuid OR c.member_id = $1::uuid) AND m.sender_id <> $1::uuid AND m.read_at IS NULL) AS m`,
    [userId],
  );
  return { notifications: row?.n ?? 0, messages: row?.m ?? 0 };
}
