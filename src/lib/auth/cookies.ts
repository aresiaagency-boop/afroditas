/**
 * Nombres de cookie. Este módulo no es `server-only`: lo usan también la puerta de edad (cliente),
 * el guion en línea del `<head>` y `next.config.ts`.
 */
export const SESSION_COOKIE = "afr_session";
export const ADULT_COOKIE = "afr_adult";
/** Pase de El Portal Rojo: se obtiene al volver a identificarse en la puerta del palacio. */
export const PORTAL_COOKIE = "afr_portal";
/** Pase de «Tus Finanzas»: se obtiene al volver a identificarse en la puerta del panel de dinero de la Amante. */
export const FINANCE_COOKIE = "afr_finanzas";
/** Treinta días. */
export const ADULT_MAX_AGE = 60 * 60 * 24 * 30;

/**
 * Guion en línea del `<head>`: antes del primer pintado deja en `<html data-adult="1">` si la cookie de
 * mayoría de edad está puesta. Con eso la portada puede ser estática y aun así no enseñar la puerta de
 * edad a quien ya la aceptó.
 */
export const VISITOR_STATE_SCRIPT = `if(/(?:^|; )${ADULT_COOKIE}=1(?:;|$)/.test(document.cookie))document.documentElement.dataset.adult="1"`;
