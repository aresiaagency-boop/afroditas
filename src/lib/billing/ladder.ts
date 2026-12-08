import { MEMBER_PLANS, type Plan, type PlanId } from "./plans.ts";

/**
 * La escalera de paquetes de un Amado, de arriba abajo.
 *
 * Decisión de la dueña (2026-12-08): la casa invita siempre primero a El Portal Rojo y, si no es el momento,
 * ofrece los demás paquetes desde el más alto hasta el mínimo. Nunca al revés.
 *
 * Lo que la escalera NO hace: no promete nada que el paquete no dé (cada frase sale de lo que incluye en
 * `plans.ts`), no pone precio a un encuentro y no enseña cuenta atrás ni urgencia inventada.
 */
export const LADDER: readonly Plan[] = [...MEMBER_PLANS].sort((a, b) => b.rank - a.rank);

/** Por qué subir a cada peldaño, en una frase. Todo lo que dice está en `includes` del paquete. */
export const LADDER_PITCH: Record<Exclude<PlanId, "diosa-gestion">, string> = {
  "portal-rojo": "El único paquete que abre Las 33 Redside: tú propones, ella dispone y todo queda en un acuerdo firmado por los dos.",
  "macho-alfa": "Llamas sin límite y tu llama la primera de la fila.",
  ultra: "Hasta 15 llamas al mes, chispas para empezar a hablar y la red de Templos.",
  oro: "Para empezar: perfiles verificados, tus 33 experiencias y 5 llamas al mes.",
};

export type Ladder = {
  /** El peldaño más alto que aún no tiene. Si existe, es siempre El Portal Rojo. */
  top: Plan;
  /** Los demás peldaños por encima del suyo, del más alto al más bajo. */
  rest: Plan[];
};

/**
 * Lo que la casa le ofrece a un Amado según el paquete que tiene (`null` = modo gratis).
 * Con El Portal Rojo no queda nada que ofrecer.
 */
export function ladderFor(current: Plan | null): Ladder | null {
  const rank = current && current.audience === "member" ? current.rank : 0;
  const above = LADDER.filter((p) => p.rank > rank);
  const [top, ...rest] = above;
  return top ? { top, rest } : null;
}
