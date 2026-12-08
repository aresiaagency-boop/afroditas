import { AD_CATEGORIES, AD_CATEGORY_IDS, AD_PLACEMENTS, MIN_AUDIENCE, type AdCategoryId, type AdPlacement } from "./catalog.ts";

/**
 * Estudio de mercado de la casa para la publicidad, y la recomendación que sale de él.
 *
 * Trabaja solo con sumas: cuántas cuentas ven publicidad, cuántas han marcado cada interés y cómo ha ido cada
 * categoría. Una cifra por debajo de `MIN_AUDIENCE` no se enseña. No hay nada aquí que hable de una persona.
 *
 * La recomendación es un cálculo con reglas fijas, no un modelo de lenguaje: se dice así en pantalla.
 */
export type MarketFacts = {
  /** Amados sin paquete activo: los únicos que ven publicidad. */
  freeAccounts: number;
  /** Amados con paquete: no ven ninguna. */
  paidAccounts: number;
  /** Cuántas cuentas en modo gratis han marcado cada interés. */
  interests: Partial<Record<AdCategoryId, number>>;
  /** Veces enseñado y pulsado por categoría, últimos 30 días. */
  performance: Partial<Record<AdCategoryId, { impressions: number; clicks: number }>>;
  /** Campañas vivas ahora por categoría. */
  live: Partial<Record<AdCategoryId, number>>;
};

export type MarketRow = {
  category: AdCategoryId;
  name: string;
  /** Cuentas que la han marcado. `null` = menos del mínimo: no se enseña. */
  audience: number | null;
  /** Parte de las cuentas en modo gratis, en tanto por ciento. `null` con la misma regla. */
  share: number | null;
  impressions: number;
  clicks: number;
  /** Pulsaciones por cada 100 veces enseñado. `null` sin datos suficientes. */
  ctr: number | null;
  live: number;
  placement: AdPlacement;
  advice: string;
};

/** Con menos impresiones que estas, el porcentaje de pulsaciones no dice nada. */
export const MIN_IMPRESSIONS_FOR_CTR = 100;

export function marketStudy(f: MarketFacts): { rows: MarketRow[]; best: MarketRow | null; reachable: number | null } {
  const rows = AD_CATEGORY_IDS.map((id): MarketRow => {
    const raw = f.interests[id] ?? 0;
    const audience = raw >= MIN_AUDIENCE ? raw : null;
    const share = audience !== null && f.freeAccounts > 0 ? Math.round((audience / f.freeAccounts) * 100) : null;
    const perf = f.performance[id] ?? { impressions: 0, clicks: 0 };
    const ctr = perf.impressions >= MIN_IMPRESSIONS_FOR_CTR ? Math.round((perf.clicks / perf.impressions) * 1000) / 10 : null;
    const live = f.live[id] ?? 0;
    const placement: AdPlacement = AD_PLACEMENTS.explorar.context.includes(id) ? "explorar" : "feed";
    return { category: id, name: AD_CATEGORIES[id].name, audience, share, impressions: perf.impressions, clicks: perf.clicks, ctr, live, placement, advice: advise({ id, audience, share, ctr, live, placement }) };
  });
  // La mejor apuesta: interés declarado primero, respuesta medida después, y mejor donde aún no hay campaña.
  const ranked = [...rows].sort((a, b) => (b.audience ?? 0) - (a.audience ?? 0) || (b.ctr ?? 0) - (a.ctr ?? 0) || a.live - b.live);
  const best = ranked[0] && (ranked[0].audience !== null || ranked[0].ctr !== null) ? ranked[0] : null;
  return { rows, best, reachable: f.freeAccounts >= MIN_AUDIENCE ? f.freeAccounts : null };
}

function advise(r: { id: AdCategoryId; audience: number | null; share: number | null; ctr: number | null; live: number; placement: AdPlacement }): string {
  const where = `Mejor sitio: ${AD_PLACEMENTS[r.placement].name}${r.placement === "explorar" ? ", donde la sección ya acompaña" : ", por turno"}.`;
  if (!AD_CATEGORIES[r.id].declarable) return `Esta categoría no se puede marcar como interés: sale solo por turno, igual para todas las cuentas sin paquete. ${where}`;
  const parts: string[] = [];
  if (r.audience === null) parts.push(`Menos de ${MIN_AUDIENCE} cuentas la han marcado: todavía no hay público declarado que contar.`);
  else parts.push(`${r.audience} cuentas la han marcado${r.share !== null ? ` (${r.share} % del modo gratis)` : ""}: a ellas les sale primero.`);
  if (r.ctr !== null) parts.push(r.ctr >= 2 ? `Responde bien: ${String(r.ctr).replace(".", ",")} pulsaciones por cada 100.` : `Respuesta baja: ${String(r.ctr).replace(".", ",")} por cada 100. Conviene cambiar el texto antes de repetir.`);
  if (r.live > 0) parts.push(r.live === 1 ? "Ya hay una campaña viva: comparten turno." : `Ya hay ${r.live} campañas vivas: comparten turno.`);
  else if (r.audience !== null) parts.push("No hay ninguna campaña viva: hueco libre.");
  parts.push(where);
  return parts.join(" ");
}
