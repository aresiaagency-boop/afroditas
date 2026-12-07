// Tipos de `perf-routes.mjs` para el test que vigila `eval/perf.jsonl`.
export type PerfRoute = { id: string; role: "anon" | "member" | "professional"; route: string; gate?: boolean; scroll?: boolean };
export declare const ROUTES: PerfRoute[];
export declare const HTTP_ONLY: PerfRoute[];
export declare const BUDGET_KEYS: string[];
