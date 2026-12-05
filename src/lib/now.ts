import "server-only";

/**
 * Instante de la petición, para Server Components. Se calcula en el servidor en cada
 * render dinámico y se pasa a los componentes cliente como prop, de modo que servidor
 * y cliente pinten los mismos tiempos relativos (sin desajuste de hidratación).
 */
export function requestNow(): number {
  return Date.now();
}
