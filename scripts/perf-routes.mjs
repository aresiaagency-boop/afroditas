// Rutas que mide `npm run perf` y a las que se refieren los presupuestos de eval/perf.jsonl.
// Va aparte de perf.mjs para que tests/perf.test.ts pueda leerlas sin lanzar ninguna medición.

/** Rutas medidas. `gate: true` = sin la cookie de mayoría de edad (primera visita). */
export const ROUTES = [
  { id: "portada", role: "anon", route: "/" },
  { id: "portada-primera-visita", role: "anon", route: "/", gate: true },
  { id: "entrar", role: "anon", route: "/entrar" },
  { id: "feed", role: "member", route: "/feed", scroll: true },
  { id: "explorar", role: "member", route: "/explorar", scroll: true },
  { id: "afinidades", role: "member", route: "/afinidades", scroll: true },
  { id: "llamas", role: "member", route: "/llamas", scroll: true },
  { id: "mensajes", role: "member", route: "/mensajes" },
  { id: "perfil", role: "member", route: "/perfil/valeria.noir", scroll: true },
  { id: "studio", role: "professional", route: "/studio", scroll: true },
];

/** La salud no es una página: solo se mide por HTTP. */
export const HTTP_ONLY = [{ id: "salud", role: "anon", route: "/api/health" }];

/** Métricas que entiende un presupuesto: de `curl` (ttfb_warm_ms, html_kb) y del navegador (el resto). */
export const BUDGET_KEYS = ["ttfb_warm_ms", "html_kb", "lcp_ms", "cls", "js_kb", "tbt_ms", "idle_main_ms"];
