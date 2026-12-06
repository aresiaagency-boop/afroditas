/**
 * Nombres de cookie y el estado de visitante que la interfaz puede leer sin ir al servidor.
 * Este módulo no es `server-only`: lo usan también la puerta de edad y el guion en línea del `<head>`.
 */
export const SESSION_COOKIE = "afr_session";
export const ADULT_COOKIE = "afr_adult";
/** Treinta días. */
export const ADULT_MAX_AGE = 60 * 60 * 24 * 30;
/**
 * Pista de «hay sesión», legible desde el navegador. No lleva ningún dato ni da acceso a nada:
 * la sesión es `afr_session` (httpOnly) y el servidor la comprueba en cada petición. Solo sirve para
 * que una página estática elija entre «Entrar» e «Ir al feed» sin esperar al servidor.
 */
export const SESSION_HINT_COOKIE = "afr_in";

/**
 * Guion en línea del `<head>`: antes del primer pintado deja en `<html>` lo que dicen las cookies
 * (`data-adult="1"`, `data-in="1"`). Con eso la portada puede ser estática y aun así no enseñar la
 * puerta de edad a quien ya la aceptó, ni parpadear al elegir los rótulos.
 */
export const VISITOR_STATE_SCRIPT = `(function(){var c=document.cookie,d=document.documentElement,h=function(n){return new RegExp("(?:^|; )"+n+"=1(?:;|$)").test(c)};if(h("${ADULT_COOKIE}"))d.dataset.adult="1";if(h("${SESSION_HINT_COOKIE}"))d.dataset.in="1"})()`;
