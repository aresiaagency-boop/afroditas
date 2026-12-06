import "server-only";
import { q, q1 } from "@/lib/db";

export async function getAdminOverview() {
  const [counts, reports, users, audit, outbox, ai] = await Promise.all([
    q1<{ pros: number; members: number; posts: number; pending: number; open_reports: number; unverified: number }>(
      `SELECT (SELECT count(*)::int FROM users WHERE role = 'professional' AND status = 'active') AS pros,
              (SELECT count(*)::int FROM users WHERE role = 'member' AND status = 'active') AS members,
              (SELECT count(*)::int FROM posts WHERE status = 'published') AS posts,
              (SELECT count(*)::int FROM posts WHERE status = 'pending_review') AS pending,
              (SELECT count(*)::int FROM reports WHERE status = 'open') AS open_reports,
              (SELECT count(*)::int FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.role = 'professional' AND NOT p.verified) AS unverified`,
    ),
    q<{ id: string; target_type: string; reason: string; detail: string; status: string; created_at: Date; reporter: string }>(
      `SELECT r.id, r.target_type, r.reason, r.detail, r.status, r.created_at, pr.alias AS reporter
         FROM reports r JOIN profiles pr ON pr.user_id = r.reporter_id
        ORDER BY (r.status = 'open') DESC, (r.reason IN ('minor_suspected','coercion','non_consensual')) DESC, r.created_at DESC LIMIT 30`,
    ),
    q<{ id: string; alias: string; display_name: string; role: string; status: string; verified: boolean; age_verified: boolean; plan: string | null; created_at: Date }>(
      `SELECT u.id, p.alias, p.display_name, u.role, u.status, p.verified, (u.age_verified_at IS NOT NULL) AS age_verified,
              (SELECT m.plan FROM memberships m WHERE m.user_id = u.id AND m.status = 'active' AND m.current_period_end > now()) AS plan, u.created_at
         FROM users u JOIN profiles p ON p.user_id = u.id ORDER BY (u.role = 'professional') DESC, p.alias LIMIT 60`,
    ),
    q<{ id: string; action: string; target: string; created_at: Date; actor: string | null }>(
      `SELECT a.id, a.action, a.target, a.created_at, pr.alias AS actor
         FROM audit_log a LEFT JOIN profiles pr ON pr.user_id = a.actor_id ORDER BY a.created_at DESC LIMIT 25`,
    ),
    q<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM events_outbox GROUP BY status`),
    q1<{ calls: number; tokens: number; cost: number }>(
      `SELECT count(*)::int AS calls, coalesce(sum(input_tokens + output_tokens),0)::int AS tokens, coalesce(sum(cost_microusd),0)::int AS cost
         FROM ai_usage WHERE created_at > date_trunc('month', now())`,
    ),
  ]);
  return { counts, reports, users, audit, outbox, ai };
}

export async function audit(actorId: string | null, action: string, target: string, meta: Record<string, unknown> = {}) {
  await q(`INSERT INTO audit_log (actor_id, action, target, meta) VALUES ($1::uuid, $2, $3, $4::jsonb)`, [actorId, action, target, JSON.stringify(meta)]);
}
