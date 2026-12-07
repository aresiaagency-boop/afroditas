import "server-only";
import { q, q1 } from "@/lib/db";

export type ConversationSummary = {
  id: string; otherAlias: string; otherName: string; lastBody: string; lastAt: string; unread: number; otherIsPro: boolean;
};

export async function listConversations(userId: string): Promise<ConversationSummary[]> {
  const rows = await q<{ id: string; alias: string; display_name: string; last_body: string | null; last_message_at: Date; unread: number; other_is_pro: boolean }>(
    `SELECT c.id, pr.alias, pr.display_name, c.last_message_at,
            (c.pro_id <> $1::uuid) AS other_is_pro,
            (SELECT m.body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_body,
            (SELECT count(*)::int FROM messages m WHERE m.conversation_id = c.id AND m.sender_id <> $1::uuid AND m.read_at IS NULL) AS unread
       FROM conversations c
       JOIN profiles pr ON pr.user_id = CASE WHEN c.pro_id = $1::uuid THEN c.member_id ELSE c.pro_id END
      WHERE c.pro_id = $1::uuid OR c.member_id = $1::uuid
      ORDER BY c.last_message_at DESC LIMIT 60`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id, otherAlias: r.alias, otherName: r.display_name, lastBody: r.last_body ?? "", lastAt: new Date(r.last_message_at).toISOString(),
    unread: r.unread, otherIsPro: r.other_is_pro,
  }));
}

/** Devuelve la conversación solo si el usuario participa en ella (anti-IDOR). */
export async function getConversation(conversationId: string, userId: string) {
  const conv = await q1<{ id: string; pro_id: string; member_id: string; alias: string; display_name: string }>(
    `SELECT c.id, c.pro_id, c.member_id, pr.alias, pr.display_name
       FROM conversations c
       JOIN profiles pr ON pr.user_id = CASE WHEN c.pro_id = $2::uuid THEN c.member_id ELSE c.pro_id END
      WHERE c.id = $1::uuid AND (c.pro_id = $2::uuid OR c.member_id = $2::uuid)`,
    [conversationId, userId],
  );
  if (!conv) return null;
  // Leer los mensajes y marcarlos como leídos no dependen uno de otro (la lectura no trae `read_at`): van a la vez.
  const [messages] = await Promise.all([
    q<{ id: string; sender_id: string; body: string; ai_drafted: boolean; created_at: Date }>(
      `SELECT id, sender_id, body, ai_drafted, created_at FROM messages WHERE conversation_id = $1::uuid ORDER BY created_at ASC LIMIT 200`,
      [conversationId],
    ),
    q(`UPDATE messages SET read_at = now() WHERE conversation_id = $1::uuid AND sender_id <> $2::uuid AND read_at IS NULL`, [conversationId, userId]),
  ]);
  return {
    id: conv.id,
    proId: conv.pro_id,
    memberId: conv.member_id,
    other: { alias: conv.alias, displayName: conv.display_name },
    messages: messages.map((m) => ({ id: m.id, mine: m.sender_id === userId, body: m.body, aiDrafted: m.ai_drafted, createdAt: new Date(m.created_at).toISOString() })),
  };
}

export async function sendMessage(conversationId: string, senderId: string, body: string, aiDrafted = false): Promise<boolean> {
  const row = await q1<{ id: string }>(
    `INSERT INTO messages (conversation_id, sender_id, body, ai_drafted)
     SELECT c.id, $2::uuid, $3, $4::boolean FROM conversations c
      WHERE c.id = $1::uuid AND (c.pro_id = $2::uuid OR c.member_id = $2::uuid)
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = c.pro_id AND b.blocked_id = c.member_id) OR (b.blocker_id = c.member_id AND b.blocked_id = c.pro_id))
     RETURNING id`,
    [conversationId, senderId, body, aiDrafted],
  );
  if (!row) return false;
  await q(`UPDATE conversations SET last_message_at = now() WHERE id = $1::uuid`, [conversationId]);
  return true;
}

/** Un miembro abre conversación con una profesional. Devuelve el id (existente o nuevo). */
export async function openConversation(memberId: string, proAlias: string): Promise<string | null> {
  const pro = await q1<{ user_id: string }>(
    `SELECT pr.user_id FROM profiles pr JOIN users u ON u.id = pr.user_id
      WHERE pr.alias = $1 AND u.role = 'professional' AND u.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = pr.user_id AND b.blocked_id = $2::uuid) OR (b.blocker_id = $2::uuid AND b.blocked_id = pr.user_id))`,
    [proAlias, memberId],
  );
  if (!pro || pro.user_id === memberId) return null;
  const row = await q1<{ id: string }>(
    `INSERT INTO conversations (pro_id, member_id) VALUES ($1::uuid, $2::uuid)
     ON CONFLICT (pro_id, member_id) DO UPDATE SET last_message_at = conversations.last_message_at
     RETURNING id`,
    [pro.user_id, memberId],
  );
  return row?.id ?? null;
}
