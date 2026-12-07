import "server-only";
import { q, q1 } from "@/lib/db";
import type { SourceKind } from "@/lib/studio/source";

export type LiveSnapshot = {
  at: string;
  contacts: { total: number; newThisWeek: number };
  messages: { unread: number; threads: Array<{ id: string; name: string; alias: string; body: string; at: string; unread: number }> };
  requests: Array<{ id: string; name: string; alias: string; service: string | null; preferredAt: string | null; note: string; at: string }>;
  agenda: Array<{ id: string; title: string; startsAt: string; endsAt: string; place: string; status: string; amountCents: number }>;
  earnings: {
    todayCents: number; weekCents: number; monthCents: number; pendingCents: number;
    bySource: Array<{ source: string; cents: number }>;
    daily: Array<{ day: string; cents: number }>;
  };
  audience: { followers: number; subscribers: number; reactions7d: number };
  flames: { pending: number; matches: number; offered: number };
};

export async function getLiveSnapshot(proId: string): Promise<LiveSnapshot> {
  const [contacts, unread, threads, requests, agenda, totals, bySource, daily, audience] = await Promise.all([
    q1<{ total: number; fresh: number }>(
      `WITH c AS (
         SELECT member_id AS uid, min(last_message_at) AS first_at FROM conversations WHERE pro_id = $1::uuid GROUP BY member_id
         UNION ALL
         SELECT member_id, min(created_at) FROM contact_requests WHERE pro_id = $1::uuid GROUP BY member_id
       ), d AS (SELECT uid, min(first_at) AS first_at FROM c GROUP BY uid)
       SELECT count(*)::int AS total, count(*) FILTER (WHERE first_at > now() - interval '7 days')::int AS fresh FROM d`,
      [proId],
    ),
    q1<{ n: number }>(
      `SELECT count(*)::int AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id
        WHERE c.pro_id = $1::uuid AND m.sender_id <> $1::uuid AND m.read_at IS NULL`,
      [proId],
    ),
    q<{ id: string; display_name: string; alias: string; body: string | null; last_message_at: Date; unread: number }>(
      `SELECT c.id, pr.display_name, pr.alias, c.last_message_at,
              (SELECT m.body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS body,
              (SELECT count(*)::int FROM messages m WHERE m.conversation_id = c.id AND m.sender_id <> $1::uuid AND m.read_at IS NULL) AS unread
         FROM conversations c JOIN profiles pr ON pr.user_id = c.member_id
        WHERE c.pro_id = $1::uuid ORDER BY c.last_message_at DESC LIMIT 6`,
      [proId],
    ),
    q<{ id: string; display_name: string; alias: string; service: string | null; preferred_at: Date | null; note: string; created_at: Date }>(
      `SELECT r.id, pr.display_name, pr.alias, s.name AS service, r.preferred_at, r.note, r.created_at
         FROM contact_requests r JOIN profiles pr ON pr.user_id = r.member_id LEFT JOIN services s ON s.id = r.service_id
        WHERE r.pro_id = $1::uuid AND r.status = 'new' ORDER BY r.created_at DESC LIMIT 8`,
      [proId],
    ),
    q<{ id: string; title: string; starts_at: Date; ends_at: Date; place_note: string; status: string; amount_cents: number }>(
      `SELECT id, title, starts_at, ends_at, place_note, status, amount_cents FROM appointments
        WHERE pro_id = $1::uuid AND ends_at > now() AND status IN ('pending','confirmed')
        ORDER BY starts_at LIMIT 8`,
      [proId],
    ),
    q1<{ today: number; week: number; month: number; pending: number }>(
      `SELECT
         coalesce(sum(amount_cents) FILTER (WHERE occurred_at > date_trunc('day', now())), 0)::int AS today,
         coalesce(sum(amount_cents) FILTER (WHERE occurred_at > now() - interval '7 days'), 0)::int AS week,
         coalesce(sum(amount_cents) FILTER (WHERE occurred_at > now() - interval '30 days'), 0)::int AS month,
         (SELECT coalesce(sum(amount_cents), 0)::int FROM appointments WHERE pro_id = $1::uuid AND status IN ('pending','confirmed') AND ends_at > now()) AS pending
       FROM earnings WHERE pro_id = $1::uuid`,
      [proId],
    ),
    q<{ source: string; cents: number }>(
      `SELECT source, sum(amount_cents)::int AS cents FROM earnings
        WHERE pro_id = $1::uuid AND occurred_at > now() - interval '30 days' GROUP BY source ORDER BY cents DESC`,
      [proId],
    ),
    q<{ day: string; cents: number }>(
      `SELECT to_char(d.day, 'YYYY-MM-DD') AS day, coalesce(sum(e.amount_cents), 0)::int AS cents
         FROM generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') AS d(day)
         LEFT JOIN earnings e ON e.pro_id = $1::uuid AND date_trunc('day', e.occurred_at) = d.day
        GROUP BY d.day ORDER BY d.day`,
      [proId],
    ),
    q1<{ followers: number; subscribers: number; reactions: number }>(
      `SELECT (SELECT count(*)::int FROM follows WHERE followee_id = $1::uuid) AS followers,
              (SELECT count(*)::int FROM subscriptions WHERE pro_id = $1::uuid AND status = 'active') AS subscribers,
              (SELECT count(*)::int FROM reactions r JOIN posts p ON p.id = r.post_id WHERE p.author_id = $1::uuid AND r.created_at > now() - interval '7 days') AS reactions`,
      [proId],
    ),
  ]);

  const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
  const flames = await q1<{ pending: number; matches: number; offered: number }>(
    `SELECT (SELECT count(*)::int FROM flames f JOIN users u ON u.id = f.member_id AND u.status = 'active' WHERE f.pro_id = $1::uuid AND f.matched_at IS NULL) AS pending,
            (SELECT count(*)::int FROM flames f WHERE f.pro_id = $1::uuid AND f.matched_at IS NOT NULL) AS matches,
            (SELECT count(*)::int FROM experience_choices WHERE user_id = $1::uuid) AS offered`,
    [proId],
  );

  return {
    at: new Date().toISOString(),
    flames: { pending: flames?.pending ?? 0, matches: flames?.matches ?? 0, offered: flames?.offered ?? 0 },
    contacts: { total: contacts?.total ?? 0, newThisWeek: contacts?.fresh ?? 0 },
    messages: {
      unread: unread?.n ?? 0,
      threads: threads.map((t) => ({ id: t.id, name: t.display_name, alias: t.alias, body: t.body ?? "", at: iso(t.last_message_at)!, unread: t.unread })),
    },
    requests: requests.map((r) => ({ id: r.id, name: r.display_name, alias: r.alias, service: r.service, preferredAt: iso(r.preferred_at), note: r.note, at: iso(r.created_at)! })),
    agenda: agenda.map((a) => ({ id: a.id, title: a.title, startsAt: iso(a.starts_at)!, endsAt: iso(a.ends_at)!, place: a.place_note, status: a.status, amountCents: a.amount_cents })),
    earnings: {
      todayCents: totals?.today ?? 0, weekCents: totals?.week ?? 0, monthCents: totals?.month ?? 0, pendingCents: totals?.pending ?? 0,
      bySource, daily,
    },
    audience: { followers: audience?.followers ?? 0, subscribers: audience?.subscribers ?? 0, reactions7d: audience?.reactions ?? 0 },
  };
}

export async function getAgentTasks(proId: string) {
  return q<{ id: string; agent: string; title: string; output: string; status: string; provider: string; created_at: Date }>(
    `SELECT id, agent, title, output, status, provider, created_at FROM agent_tasks WHERE pro_id = $1::uuid ORDER BY created_at DESC LIMIT 30`,
    [proId],
  );
}

export async function getMediaJobs(ownerId: string) {
  return q<{
    id: string; kind: string; prompt: string; provider: string; status: string; result_url: string | null; result_seed: string | null; error: string | null; created_at: Date;
    source_kind: SourceKind | null; source_name: string | null; source_bytes: string | number | null; source_width: number | null; source_height: number | null; source_seconds: number | null;
  }>(
    `SELECT id, kind, prompt, provider, status, result_url, result_seed, error, created_at, source_kind, source_name, source_bytes, source_width, source_height, source_seconds
       FROM media_jobs WHERE owner_id = $1::uuid ORDER BY created_at DESC LIMIT 20`,
    [ownerId],
  );
}

export async function getSocialConnections(userId: string) {
  return q<{ provider: string; status: string; handle: string | null; expires_at: Date | null }>(
    `SELECT provider, status, handle, expires_at FROM social_connections WHERE user_id = $1::uuid ORDER BY provider`,
    [userId],
  );
}

export async function getAiUsageThisMonth(userId: string) {
  return q1<{ calls: number; input_tokens: number; output_tokens: number; cost: number }>(
    `SELECT count(*)::int AS calls, coalesce(sum(input_tokens),0)::int AS input_tokens, coalesce(sum(output_tokens),0)::int AS output_tokens, coalesce(sum(cost_microusd),0)::int AS cost
       FROM ai_usage WHERE user_id = $1::uuid AND created_at > date_trunc('month', now())`,
    [userId],
  );
}
