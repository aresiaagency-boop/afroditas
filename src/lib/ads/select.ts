import { AD_PLACEMENTS, type AdCategoryId, type AdPlacement, type AdReason } from "./catalog.ts";

/**
 * Qué anuncio se enseña. Función pura, sin base de datos.
 *
 * Solo recibe tres cosas: las campañas vivas, los intereses que la persona marcó ella misma y la sección de la pantalla.
 * No recibe, y por tanto no puede usar, sus experiencias, sus llamas, sus mensajes ni a quién sigue.
 */
export type AdCandidate = { id: string; category: AdCategoryId; shown: number };

export type AdChoice<T extends AdCandidate> = { ad: T; reason: AdReason };

/** Un número estable a partir de un texto, para repartir turnos sin azar (el mismo día, el mismo orden). */
function turn(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function pickAd<T extends AdCandidate>(
  candidates: readonly T[],
  opts: { interests: readonly string[]; placement: AdPlacement; seed: string },
): AdChoice<T> | null {
  if (candidates.length === 0) return null;
  const context = AD_PLACEMENTS[opts.placement].context;
  const scored = candidates.map((ad) => {
    const reason: AdReason = opts.interests.includes(ad.category) ? "interest" : context.includes(ad.category) ? "context" : "rotation";
    return { ad, reason, score: reason === "interest" ? 2 : reason === "context" ? 1 : 0 };
  });
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      // A igualdad, la que menos se ha enseñado: todas las campañas tienen su turno.
      a.ad.shown - b.ad.shown ||
      turn(opts.seed + a.ad.id) - turn(opts.seed + b.ad.id),
  );
  const { ad, reason } = scored[0]!;
  return { ad, reason };
}
