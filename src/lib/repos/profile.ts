import "server-only";
import { q1 } from "@/lib/db";
import type { PathFacts } from "@/lib/redside/path";
import type { Universe } from "@/lib/types";

/**
 * El perfil que escribe la propia Amante, y los hechos de su camino en El Portal Rojo.
 * Todo va por `user_id = sesión`: nadie edita ni lee aquí el perfil de otra.
 */
export type OwnProfile = { displayName: string; bio: string; motto: string; story: string; city: string; universe: Universe | null; tags: string[]; languages: string[] };

export async function getOwnProfile(userId: string): Promise<OwnProfile | null> {
  const r = await q1<{ display_name: string; bio: string; motto: string; story: string; city: string; universe: Universe | null; tags: string[] | null; languages: string[] | null }>(
    `SELECT display_name, bio, motto, story, city, universe, tags, languages FROM profiles WHERE user_id = $1::uuid`,
    [userId],
  );
  return r ? { displayName: r.display_name, bio: r.bio, motto: r.motto, story: r.story, city: r.city, universe: r.universe, tags: r.tags ?? [], languages: r.languages ?? [] } : null;
}

export async function saveOwnProfile(userId: string, p: OwnProfile): Promise<boolean> {
  return !!(await q1(
    `UPDATE profiles SET display_name = $2, bio = $3, motto = $4, story = $5, city = $6, universe = $7, tags = $8::text[], languages = $9::text[]
      WHERE user_id = $1::uuid AND EXISTS (SELECT 1 FROM users u WHERE u.id = $1::uuid AND u.role = 'professional' AND u.status = 'active')
      RETURNING user_id`,
    [userId, p.displayName, p.bio, p.motto, p.story, p.city, p.universe, p.tags, p.languages],
  ));
}

/**
 * Los hechos de los que sale el camino de una Amante en El Portal Rojo. Una sola consulta, y solo cuenta cosas
 * suyas: nunca encuentros, ni citas, ni lo que ha ganado.
 */
export async function portalPathFacts(proId: string): Promise<PathFacts> {
  const r = await q1<{ verified: boolean; story_chars: number; in_portal: boolean; redside: number; convention: boolean; pieces: number; plans: number; referrals: number }>(
    `SELECT (u.age_verified_at IS NOT NULL) AS verified,
            char_length(p.story)::int AS story_chars,
            EXISTS (SELECT 1 FROM consents c WHERE c.user_id = u.id AND c.kind = 'redoor' AND c.revoked_at IS NULL) AS in_portal,
            (SELECT count(*)::int FROM redside_choices rc WHERE rc.user_id = u.id) AS redside,
            EXISTS (SELECT 1 FROM red_conventions cv WHERE cv.pro_id = u.id AND cv.revoked_at IS NULL) AS convention,
            (SELECT count(*)::int FROM red_media m WHERE m.pro_id = u.id AND m.status = 'active') AS pieces,
            (SELECT count(*)::int FROM pleasure_plans pl WHERE pl.pro_id = u.id AND pl.status = 'active') AS plans,
            (SELECT count(*)::int FROM referrals rf WHERE rf.pro_id = u.id AND rf.plan = 'portal-rojo') AS referrals
       FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = $1::uuid`,
    [proId],
  );
  return {
    verified: !!r?.verified, storyChars: r?.story_chars ?? 0, inPortal: !!r?.in_portal, redside: r?.redside ?? 0, convention: !!r?.convention,
    pieces: r?.pieces ?? 0, plans: r?.plans ?? 0, portalReferrals: r?.referrals ?? 0,
  };
}
