/**
 * Comisión de Templo: lo que AFRODITAS paga a un club por la actividad en la plataforma de las Amantes de su casa.
 *
 *  - La paga la casa, de su parte. A la Amante no se le descuenta nada: lo que ella cobra no cambia.
 *  - Es un porcentaje del precio sin IVA, con dos topes: nunca más del 10 % y nunca más que la parte de la casa.
 *  - Solo nace de un plan de placer liquidado (contenido a distancia) o de la cuota mensual de la Amante.
 *    No hay comisión sobre un encuentro: la plataforma no los cobra ni los cuenta.
 *  - El club ve el total de cada mes, no el detalle de nadie.
 */
export const TEMPLE_COMMISSION_BPS = 1000;
export const MAX_TEMPLE_COMMISSION_BPS = 1000;
/** Una comisión se puede pagar pasados estos días: los mismos que espera la liquidación de la Amante. */
export const TEMPLE_COMMISSION_HOLD_DAYS = 14;

/** La comisión de una operación: el porcentaje de la base, sin pasar nunca de la parte de la casa. */
export function templeCommission(baseCents: number, houseCents: number, bps: number = TEMPLE_COMMISSION_BPS): number {
  if (!Number.isInteger(baseCents) || baseCents <= 0 || !Number.isInteger(houseCents) || houseCents <= 0) return 0;
  const rate = Math.min(Math.max(bps, 0), MAX_TEMPLE_COMMISSION_BPS);
  return Math.min(Math.floor((baseCents * rate) / 10000), houseCents);
}
