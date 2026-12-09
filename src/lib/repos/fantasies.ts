import "server-only";
import { q, q1 } from "@/lib/db";

/**
 * El muro de fantasías. En el muro solo sale el texto y el apodo: nunca el alias ni el identificador de la cuenta.
 * Una fantasía retirada o rechazada no la vuelve a ver nadie más que quien la escribió.
 */
export const MAX_PENDING = 3;
export const NICKNAME_RE = /^[A-Za-z0-9_.áéíóúüñÁÉÍÓÚÜÑ-]{3,24}$/;

export async function getNickname(userId: string): Promise<string | null> {
  return (await q1<{ nickname: string | null }>(`SELECT nickname FROM profiles WHERE user_id = $1::uuid`, [userId]))?.nickname ?? null;
}

/** Pone o cambia el apodo. `taken`: ya lo usa otra persona. */
export async function setNickname(userId: string, nickname: string): Promise<"ok" | "taken"> {
  const other = await q1(`SELECT 1 AS x FROM profiles WHERE lower(nickname) = lower($2) AND user_id <> $1::uuid`, [userId, nickname]);
  if (other) return "taken";
  await q(`UPDATE profiles SET nickname = $2 WHERE user_id = $1::uuid`, [userId, nickname]);
  return "ok";
}

export type WallItem = { id: string; nickname: string; body: string; publishedAt: string };

/** Lo publicado, lo más nuevo primero. */
export async function listWall(limit = 60): Promise<WallItem[]> {
  const rows = await q<{ id: string; nickname: string; body: string; reviewed_at: Date }>(
    `SELECT f.id, pr.nickname, f.body, f.reviewed_at FROM fantasies f
       JOIN profiles pr ON pr.user_id = f.member_id AND pr.nickname IS NOT NULL
       JOIN users u ON u.id = f.member_id AND u.status = 'active'
      WHERE f.status = 'published' ORDER BY f.reviewed_at DESC LIMIT $1::int`,
    [limit],
  );
  return rows.map((r) => ({ id: r.id, nickname: r.nickname, body: r.body, publishedAt: new Date(r.reviewed_at).toISOString() }));
}

export async function wallCount(): Promise<number> {
  return (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM fantasies f JOIN profiles pr ON pr.user_id = f.member_id AND pr.nickname IS NOT NULL WHERE f.status = 'published'`))?.n ?? 0;
}

export type OwnFantasy = { id: string; body: string; status: "pending" | "published" | "rejected" | "withdrawn"; reviewNote: string | null };

export async function listOwn(memberId: string): Promise<OwnFantasy[]> {
  const rows = await q<{ id: string; body: string; status: OwnFantasy["status"]; review_note: string | null }>(
    `SELECT id, body, status, review_note FROM fantasies WHERE member_id = $1::uuid AND status <> 'withdrawn' ORDER BY created_at DESC LIMIT 20`,
    [memberId],
  );
  return rows.map((r) => ({ id: r.id, body: r.body, status: r.status, reviewNote: r.review_note }));
}

/** Deja una fantasía a la espera de revisión. Exige apodo y no más de `MAX_PENDING` esperando. */
export async function shareFantasy(memberId: string, body: string): Promise<"ok" | "nickname" | "limit"> {
  if (!(await getNickname(memberId))) return "nickname";
  const row = await q1(
    `INSERT INTO fantasies (member_id, body) SELECT $1::uuid, $2
      WHERE (SELECT count(*) FROM fantasies WHERE member_id = $1::uuid AND status = 'pending') < $3::int RETURNING id`,
    [memberId, body, MAX_PENDING],
  );
  return row ? "ok" : "limit";
}

/** La retira quien la escribió, esté como esté. Deja de verse en el acto. */
export async function withdrawFantasy(memberId: string, id: string): Promise<boolean> {
  return !!(await q1(`UPDATE fantasies SET status = 'withdrawn' WHERE id = $2::uuid AND member_id = $1::uuid AND status <> 'withdrawn' RETURNING id`, [memberId, id]));
}

export type PendingFantasy = { id: string; nickname: string; body: string };

export async function listPending(): Promise<PendingFantasy[]> {
  return q<PendingFantasy>(
    `SELECT f.id, coalesce(pr.nickname, '—') AS nickname, f.body FROM fantasies f JOIN profiles pr ON pr.user_id = f.member_id WHERE f.status = 'pending' ORDER BY f.created_at LIMIT 50`,
  );
}

export async function reviewFantasy(adminId: string, id: string, publish: boolean, note: string | null): Promise<string | null> {
  const row = await q1<{ member_id: string }>(
    `UPDATE fantasies SET status = $3, review_note = $4, reviewed_by = $1::uuid, reviewed_at = now() WHERE id = $2::uuid AND status = 'pending' RETURNING member_id`,
    [adminId, id, publish ? "published" : "rejected", note],
  );
  return row?.member_id ?? null;
}
