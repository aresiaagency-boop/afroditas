// Tipos de `layout-rules.mjs` para el test que vigila `eval/layout.jsonl`.
export type LayoutRole = "anon" | "member" | "member-oro" | "professional" | "admin";
export declare const ROLES: LayoutRole[];
export declare const RULES: Record<string, string>;
export declare const VIEWPORTS: Record<string, { width: number; height: number; touch: boolean; only?: string[] }>;
export declare const EXTRA_AUDIT_ROUTES: Partial<Record<LayoutRole, string[]>>;
export declare const CHAT_ROUTE: string;
export declare const MODALS: Array<{ role: LayoutRole; route: string; open: string }>;
export declare const INTENTIONAL: Array<{ rule: string; sub?: string; el: string; other?: string; why: string }>;
export declare const BUILT_IN_EXCEPTIONS: Array<{ rule: string; sub?: string; why: string }>;
export declare function screenshotRoutes(): Promise<Record<LayoutRole, string[]>>;
