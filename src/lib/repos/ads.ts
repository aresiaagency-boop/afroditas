import "server-only";
import { q, q1 } from "@/lib/db";
import { DECLARABLE_IDS, getAdCategory, MAX_CAMPAIGN_DAYS, MAX_INTERESTS, MAX_OPEN_REQUESTS, type AdCategoryId, type AdPlacement, type AdReason } from "@/lib/ads/catalog";
import type { MarketFacts } from "@/lib/ads/market";
import { pickAd } from "@/lib/ads/select";

/**
 * Publicidad en el modo gratis.
 *
 * Lo que este repositorio NO lee, y un test lo vigila: experiencias, Redside, llamas, mensajes, seguimientos ni
 * suscripciones. Para elegir un anuncio solo entran la sección de la pantalla y `ad_interests`, que escribe la
 * propia persona. No hay tabla que diga quién vio o pulsó un anuncio: `ad_stats` guarda sumas por día.
 */

/** Ve publicidad quien es Amado y no tiene ningún paquete activo. Nadie más. */
export async function seesAds(viewer: { id: string; role: string }): Promise<boolean> {
  if (viewer.role !== "member") return false;
  const row = await q1<{ free: boolean }>(
    `SELECT NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = $1::uuid AND m.status = 'active' AND m.current_period_end > now()) AS free`,
    [viewer.id],
  );
  return row?.free ?? false;
}

/** Una campaña que se enseña ahora mismo: activa, dentro de sus fechas y sin haber llegado a su tope. */
const LIVE = `c.status = 'active' AND c.starts_at <= now() AND c.ends_at > now()
  AND (c.impression_cap IS NULL OR c.impression_cap > coalesce((SELECT sum(s.impressions) FROM ad_stats s WHERE s.campaign_id = c.id), 0))`;

export type ServedAd = { id: string; advertiser: string; category: AdCategoryId; headline: string; body: string; cta: string; reason: AdReason; placement: AdPlacement };

/**
 * El anuncio que le toca a esta persona en esta sección, o `null` si no ve publicidad o no hay campañas.
 * Suma una impresión a la campaña (no a la persona).
 */
export async function serveAd(viewer: { id: string; role: string }, placement: AdPlacement): Promise<ServedAd | null> {
  if (!(await seesAds(viewer))) return null;
  const [live, interests] = await Promise.all([
    q<{ id: string; advertiser: string; category: AdCategoryId; headline: string; body: string; cta: string; shown: number }>(
      `SELECT c.id, c.advertiser, c.category, c.headline, c.body, c.cta,
              coalesce((SELECT sum(s.impressions) FROM ad_stats s WHERE s.campaign_id = c.id), 0)::int AS shown
         FROM ad_campaigns c WHERE ${LIVE} ORDER BY c.created_at LIMIT 50`,
    ),
    getAdInterests(viewer.id),
  ]);
  // El turno cambia cada día y por sección, no por persona.
  const choice = pickAd(live, { interests, placement, seed: `${new Date().toISOString().slice(0, 10)}:${placement}` });
  if (!choice) return null;
  await q(
    `INSERT INTO ad_stats (campaign_id, day, impressions) VALUES ($1::uuid, current_date, 1)
     ON CONFLICT (campaign_id, day) DO UPDATE SET impressions = ad_stats.impressions + 1`,
    [choice.ad.id],
  );
  const { id, advertiser, category, headline, body, cta } = choice.ad;
  return { id, advertiser, category, headline, body, cta, reason: choice.reason, placement };
}

/** Alguien ha pulsado el anuncio: suma una pulsación a la campaña y devuelve a dónde va. Solo si sigue viva. */
export async function clickAd(campaignId: string): Promise<string | null> {
  const row = await q1<{ url: string }>(`SELECT c.url FROM ad_campaigns c WHERE c.id = $1::uuid AND ${LIVE}`, [campaignId]);
  if (!row) return null;
  await q(
    `INSERT INTO ad_stats (campaign_id, day, clicks) VALUES ($1::uuid, current_date, 1)
     ON CONFLICT (campaign_id, day) DO UPDATE SET clicks = ad_stats.clicks + 1`,
    [campaignId],
  );
  return row.url;
}

// ───────── Intereses que marca la propia persona ─────────

export async function getAdInterests(userId: string): Promise<AdCategoryId[]> {
  const rows = await q<{ category: AdCategoryId }>(`SELECT category FROM ad_interests WHERE user_id = $1::uuid ORDER BY category`, [userId]);
  return rows.map((r) => r.category);
}

/** Deja exactamente estos intereses (vacío = ninguno). Solo categorías que se pueden marcar. */
export async function setAdInterests(userId: string, categories: readonly string[]): Promise<AdCategoryId[]> {
  const clean = [...new Set(categories)].filter((c): c is AdCategoryId => (DECLARABLE_IDS as string[]).includes(c)).slice(0, MAX_INTERESTS);
  await q(`DELETE FROM ad_interests WHERE user_id = $1::uuid AND NOT (category = ANY($2::text[]))`, [userId, clean]);
  if (clean.length) {
    await q(`INSERT INTO ad_interests (user_id, category) SELECT $1::uuid, c FROM unnest($2::text[]) AS c ON CONFLICT DO NOTHING`, [userId, clean]);
  }
  return clean;
}

// ───────── Campañas: las pide una empresa, las decide Dirección ─────────

export type CampaignInput = { advertiser: string; contact: string; category: AdCategoryId; headline: string; body: string; cta: string; url: string };

/** Deja una solicitud para que Dirección la revise. Devuelve `null` si ya hay demasiadas esperando. */
export async function requestCampaign(input: CampaignInput): Promise<string | null> {
  const row = await q1<{ id: string }>(
    `INSERT INTO ad_campaigns (advertiser, contact, category, headline, body, cta, url)
     SELECT $1, $2, $3, $4, $5, $6, $7
      WHERE (SELECT count(*) FROM ad_campaigns WHERE status = 'requested') < $8::int
     RETURNING id`,
    [input.advertiser, input.contact, input.category, input.headline, input.body, input.cta, input.url, MAX_OPEN_REQUESTS],
  );
  return row?.id ?? null;
}

export type Campaign = {
  id: string;
  advertiser: string;
  contact: string;
  category: AdCategoryId;
  categoryName: string;
  headline: string;
  body: string;
  cta: string;
  url: string;
  status: "requested" | "active" | "paused" | "ended" | "rejected";
  /** Se está enseñando ahora mismo. */
  live: boolean;
  startsAt: string | null;
  endsAt: string | null;
  priceCents: number;
  impressionCap: number | null;
  reviewNote: string | null;
  impressions: number;
  clicks: number;
  createdAt: string;
};

export async function listCampaigns(): Promise<Campaign[]> {
  const rows = await q<{
    id: string; advertiser: string; contact: string; category: AdCategoryId; headline: string; body: string; cta: string; url: string;
    status: Campaign["status"]; live: boolean; starts_at: Date | null; ends_at: Date | null; price_cents: number; impression_cap: number | null;
    review_note: string | null; impressions: number; clicks: number; created_at: Date;
  }>(
    `SELECT c.id, c.advertiser, c.contact, c.category, c.headline, c.body, c.cta, c.url,
            CASE WHEN c.status = 'active' AND c.ends_at <= now() THEN 'ended' ELSE c.status END AS status,
            (${LIVE}) AS live, c.starts_at, c.ends_at, c.price_cents, c.impression_cap, c.review_note,
            coalesce(t.impressions, 0)::int AS impressions, coalesce(t.clicks, 0)::int AS clicks, c.created_at
       FROM ad_campaigns c
       LEFT JOIN (SELECT campaign_id, sum(impressions) AS impressions, sum(clicks) AS clicks FROM ad_stats GROUP BY campaign_id) t ON t.campaign_id = c.id
      ORDER BY (c.status = 'requested') DESC, c.created_at DESC LIMIT 200`,
  );
  const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
  return rows.map((r) => ({
    id: r.id, advertiser: r.advertiser, contact: r.contact, category: r.category, categoryName: getAdCategory(r.category)?.name ?? r.category,
    headline: r.headline, body: r.body, cta: r.cta, url: r.url, status: r.status, live: r.live, startsAt: iso(r.starts_at), endsAt: iso(r.ends_at),
    priceCents: r.price_cents, impressionCap: r.impression_cap, reviewNote: r.review_note, impressions: r.impressions, clicks: r.clicks, createdAt: iso(r.created_at)!,
  }));
}

/** Dirección activa una solicitud: empieza ahora y dura `days` días, al precio acordado. */
export async function activateCampaign(id: string, adminId: string, terms: { priceCents: number; days: number; impressionCap: number | null }): Promise<boolean> {
  const days = Math.round(terms.days);
  if (!Number.isFinite(days) || days < 1 || days > MAX_CAMPAIGN_DAYS) return false;
  return !!(await q1(
    `UPDATE ad_campaigns SET status = 'active', starts_at = now(), ends_at = now() + make_interval(days => $3::int),
            price_cents = $4::int, impression_cap = $5::int, reviewed_by = $2::uuid, reviewed_at = now(), review_note = NULL, updated_at = now()
      WHERE id = $1::uuid AND status = 'requested' RETURNING id`,
    [id, adminId, days, terms.priceCents, terms.impressionCap],
  ));
}

export async function rejectCampaign(id: string, adminId: string, note: string): Promise<boolean> {
  return !!(await q1(
    `UPDATE ad_campaigns SET status = 'rejected', review_note = $3, reviewed_by = $2::uuid, reviewed_at = now(), updated_at = now()
      WHERE id = $1::uuid AND status = 'requested' RETURNING id`,
    [id, adminId, note],
  ));
}

/** Parar, reanudar o terminar una campaña ya revisada. Terminar no tiene vuelta atrás. */
export async function moveCampaign(id: string, to: "paused" | "active" | "ended"): Promise<boolean> {
  const from = to === "paused" ? ["active"] : to === "active" ? ["paused"] : ["active", "paused"];
  return !!(await q1(
    `UPDATE ad_campaigns SET status = $2, updated_at = now()
      WHERE id = $1::uuid AND status = ANY($3::text[]) AND ($2 <> 'active' OR ends_at > now()) RETURNING id`,
    [id, to, from],
  ));
}

// ───────── Estudio de mercado: solo sumas ─────────

export async function marketFacts(): Promise<MarketFacts> {
  const FREE = `u.role = 'member' AND u.status = 'active'
    AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id AND m.status = 'active' AND m.current_period_end > now())`;
  const [accounts, interests, performance, live] = await Promise.all([
    q1<{ free: number; total: number }>(
      `SELECT count(*) FILTER (WHERE ${FREE})::int AS free, count(*)::int AS total FROM users u WHERE u.role = 'member' AND u.status = 'active'`,
    ),
    q<{ category: AdCategoryId; n: number }>(
      `SELECT i.category, count(*)::int AS n FROM ad_interests i JOIN users u ON u.id = i.user_id WHERE ${FREE} GROUP BY i.category`,
    ),
    q<{ category: AdCategoryId; impressions: number; clicks: number }>(
      `SELECT c.category, sum(s.impressions)::int AS impressions, sum(s.clicks)::int AS clicks
         FROM ad_stats s JOIN ad_campaigns c ON c.id = s.campaign_id
        WHERE s.day > current_date - 30 GROUP BY c.category`,
    ),
    q<{ category: AdCategoryId; n: number }>(`SELECT c.category, count(*)::int AS n FROM ad_campaigns c WHERE ${LIVE} GROUP BY c.category`),
  ]);
  const free = accounts?.free ?? 0;
  return {
    freeAccounts: free,
    paidAccounts: (accounts?.total ?? 0) - free,
    interests: Object.fromEntries(interests.map((r) => [r.category, r.n])),
    performance: Object.fromEntries(performance.map((r) => [r.category, { impressions: r.impressions, clicks: r.clicks }])),
    live: Object.fromEntries(live.map((r) => [r.category, r.n])),
  };
}
