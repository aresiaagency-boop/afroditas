import "server-only";
import { q, q1 } from "@/lib/db";
import { getPlan, PLAN_IDS, PLANS, type PlanId } from "@/lib/billing/plans";
import { leversFor, type Lever } from "@/lib/temples/levers";
import { madridToday } from "@/lib/temples/network";
import { MIN_REVIEWS } from "@/lib/temples/trust";

/**
 * Panel de Dirección: métricas de la PLATAFORMA.
 *
 * Todo lo que sale de aquí es un agregado: por semana, por paquete, por ciudad, por Templo o de toda la casa.
 * Ninguna consulta devuelve una fila por persona, y ninguna cuenta encuentros: la conformidad sale como
 * proporción y solo cuando hay respuestas suficientes para que no señale a nadie.
 */

/** Semanas que se enseñan, contando la que está en curso. */
export const WEEKS = 8;
/** Respuestas mínimas para enseñar la conformidad de una ciudad. */
export const MIN_CITY_ANSWERS = 3;

export type WeekPoint = { week: string; signups: number; active: number; flames: number; matches: number; messages: number };

export type Direction = {
  weeks: WeekPoint[];
  plans: Array<{ id: PlanId; name: string; active: number; monthlyCents: number }>;
  /** Suma de las cuotas mensuales de los paquetes vigentes. No es dinero cobrado: hoy los paquetes se activan a mano. */
  monthlyFeesCents: number;
  /** Conformidad por ciudad (la de la Amante), en porcentaje. Solo ciudades con respuestas suficientes. */
  cityConformity: Array<{ city: string; pct: number }>;
  /** Ciudades con alguna conformidad pero sin las suficientes para enseñarla. */
  citiesWithheld: number;
  /** Conformidad de cada Templo: la media de sus reseñas (higiene, discreción y trato), en porcentaje. */
  templeConformity: Array<{ name: string; city: string; pct: number }>;
  templesWithheld: number;
  /** Mediana de minutos hasta la respuesta a un mensaje, en toda la casa, últimos 90 días. */
  replyMinutes: number | null;
  reports: { open: number; actioned: number; dismissed: number };
  network: { affiliated: number; pending: number; suspended: number; stamps: number; stamps30: number; livePresences: number; upcomingEvents: number; openHelp: number };
  levers: Lever[];
};

export async function getDirection(): Promise<Direction> {
  const today = madridToday();
  const [weeks, plans, cities, temples, reply, counts] = await Promise.all([
    q<{ week: Date; signups: number; active: number; flames: number; matches: number; messages: number }>(
      `WITH w AS (SELECT date_trunc('week', now()) - make_interval(weeks => g) AS start FROM generate_series(0, $1::int - 1) g)
       SELECT w.start AS week,
              (SELECT count(*)::int FROM users u WHERE u.role <> 'admin' AND u.created_at >= w.start AND u.created_at < w.start + interval '7 days') AS signups,
              (SELECT count(DISTINCT a.uid)::int FROM (
                  SELECT m.sender_id AS uid FROM messages m WHERE m.created_at >= w.start AND m.created_at < w.start + interval '7 days'
                  UNION ALL SELECT f.member_id FROM flames f WHERE f.created_at >= w.start AND f.created_at < w.start + interval '7 days'
                  UNION ALL SELECT f.pro_id FROM flames f WHERE f.matched_at >= w.start AND f.matched_at < w.start + interval '7 days'
                  UNION ALL SELECT p.author_id FROM posts p WHERE p.created_at >= w.start AND p.created_at < w.start + interval '7 days'
                  UNION ALL SELECT r.user_id FROM reactions r WHERE r.created_at >= w.start AND r.created_at < w.start + interval '7 days') a) AS active,
              (SELECT count(*)::int FROM flames f WHERE f.created_at >= w.start AND f.created_at < w.start + interval '7 days') AS flames,
              (SELECT count(*)::int FROM flames f WHERE f.matched_at >= w.start AND f.matched_at < w.start + interval '7 days') AS matches,
              (SELECT count(*)::int FROM messages m WHERE m.created_at >= w.start AND m.created_at < w.start + interval '7 days') AS messages
         FROM w ORDER BY w.start`,
      [WEEKS],
    ),
    q<{ plan: string; n: number }>(`SELECT plan, count(*)::int AS n FROM memberships WHERE status = 'active' AND current_period_end > now() GROUP BY plan`),
    // La proporción de respuestas afirmativas, por ciudad de la Amante. Las ciudades con pocas respuestas se retienen aquí, en la consulta.
    q<{ city: string; pct: number | null }>(
      `SELECT pr.city, CASE WHEN count(*) >= $1::int THEN avg((c.as_agreed::int + c.respectful::int + c.punctual::int) / 3.0)::float8 * 100 END AS pct
         FROM conformities c JOIN encounters e ON e.id = c.encounter_id JOIN profiles pr ON pr.user_id = e.pro_id
        WHERE pr.city <> '' GROUP BY pr.city ORDER BY pr.city`,
      [MIN_CITY_ANSWERS],
    ),
    q<{ name: string; city: string; status: "pending" | "affiliated" | "suspended"; has_hours: boolean; has_spaces: boolean; has_rules: boolean; upcoming: number; review_pct: number | null; attended_help: number }>(
      `SELECT t.name, t.city, t.status, (t.hours <> '') AS has_hours, (cardinality(t.spaces) > 0) AS has_spaces, (t.house_rules <> '') AS has_rules,
              (SELECT count(*)::int FROM temple_events e WHERE e.temple_id = t.id AND e.starts_at > now()) AS upcoming,
              (SELECT CASE WHEN count(*) >= $1::int THEN (avg((r.hygiene + r.discretion + r.treatment) / 3.0)::float8 - 1) / 4 * 100 END FROM temple_reviews r WHERE r.temple_id = t.id) AS review_pct,
              (SELECT count(*)::int FROM help_requests h WHERE h.temple_id = t.id AND h.status = 'attended') AS attended_help
         FROM temples t ORDER BY t.city, t.name LIMIT 300`,
      [MIN_REVIEWS],
    ),
    q1<{ minutes: number | null }>(
      `SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY t.mins)::float8 AS minutes FROM (
         SELECT m.sender_id, cv.pro_id, lag(m.sender_id) OVER w AS prev, extract(epoch FROM m.created_at - lag(m.created_at) OVER w) / 60 AS mins
           FROM messages m JOIN conversations cv ON cv.id = m.conversation_id
          WHERE m.created_at > now() - interval '90 days'
         WINDOW w AS (PARTITION BY m.conversation_id ORDER BY m.created_at, m.id)) t
        WHERE t.sender_id = t.pro_id AND t.prev IS NOT NULL AND t.prev <> t.pro_id`,
    ),
    q1<{
      open_reports: number; actioned: number; dismissed: number; stamps: number; stamps30: number; live_presences: number; upcoming_events: number;
      open_help: number; plan_requests: number; unverified: number;
    }>(
      `SELECT (SELECT count(*)::int FROM reports WHERE status = 'open') AS open_reports,
              (SELECT count(*)::int FROM reports WHERE status = 'actioned') AS actioned,
              (SELECT count(*)::int FROM reports WHERE status = 'dismissed') AS dismissed,
              (SELECT count(*)::int FROM temple_stamps) AS stamps,
              (SELECT count(*)::int FROM temple_stamps WHERE stamped_on > $1::date - 30) AS stamps30,
              (SELECT count(*)::int FROM temple_presence p JOIN temples t ON t.id = p.temple_id AND t.status = 'affiliated' WHERE p.ends_on >= $1::date) AS live_presences,
              (SELECT count(*)::int FROM temple_events e JOIN temples t ON t.id = e.temple_id AND t.status = 'affiliated' WHERE e.starts_at > now()) AS upcoming_events,
              (SELECT count(*)::int FROM help_requests WHERE status = 'open') AS open_help,
              (SELECT count(*)::int FROM membership_requests WHERE status = 'open') AS plan_requests,
              (SELECT count(*)::int FROM users WHERE role = 'professional' AND status = 'active' AND age_verified_at IS NULL) AS unverified`,
      [today],
    ),
  ]);

  const byPlan = new Map(plans.map((p) => [p.plan, p.n]));
  const planRows = PLAN_IDS.filter((id) => !!getPlan(id)).map((id) => ({ id, name: PLANS[id].name, active: byPlan.get(id) ?? 0, monthlyCents: (byPlan.get(id) ?? 0) * PLANS[id].monthlyCents }));
  const cityConformity = cities.filter((c) => c.pct !== null).map((c) => ({ city: c.city, pct: Number(c.pct) }));
  const live = temples.filter((t) => t.status === "affiliated");
  const templeConformity = live.filter((t) => t.review_pct !== null).map((t) => ({ name: t.name, city: t.city, pct: Number(t.review_pct) }));
  const replyMinutes = reply?.minutes == null ? null : Number(reply.minutes);
  const c = counts!;

  return {
    weeks: weeks.map((w) => ({ week: new Date(w.week).toISOString(), signups: w.signups, active: w.active, flames: w.flames, matches: w.matches, messages: w.messages })),
    plans: planRows,
    monthlyFeesCents: planRows.reduce((n, p) => n + p.monthlyCents, 0),
    cityConformity,
    citiesWithheld: cities.length - cityConformity.length,
    templeConformity,
    templesWithheld: live.length - templeConformity.length,
    replyMinutes,
    reports: { open: c.open_reports, actioned: c.actioned, dismissed: c.dismissed },
    network: {
      affiliated: live.length, pending: temples.filter((t) => t.status === "pending").length, suspended: temples.filter((t) => t.status === "suspended").length,
      stamps: c.stamps, stamps30: c.stamps30, livePresences: c.live_presences, upcomingEvents: c.upcoming_events, openHelp: c.open_help,
    },
    levers: leversFor({
      openHelp: c.open_help, openReports: c.open_reports, openPlanRequests: c.plan_requests, unverifiedAmantes: c.unverified, replyMinutes, cityConformity,
      temples: temples.map((t) => ({
        name: t.name, city: t.city, status: t.status, hasHours: t.has_hours, hasSpaces: t.has_spaces, hasRules: t.has_rules,
        upcomingEvents: t.upcoming, reviewPct: t.review_pct === null ? null : Number(t.review_pct), attendedHelp: t.attended_help,
      })),
    }),
  };
}
