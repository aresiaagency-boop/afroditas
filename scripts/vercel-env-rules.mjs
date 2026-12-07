// Reglas de la auditoría de variables de entorno de Vercel. Trabajan solo con NOMBRES, entornos y tipo:
// aquí nunca entra el valor de una variable.

/** Sin estas, la app no sale de la demostración en producción. */
export const REQUIRED_PRODUCTION = ["DATABASE_URL", "AUTH_SECRET", "TOKEN_ENCRYPTION_KEY", "WEBHOOK_SIGNING_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "APP_URL", "ADMIN_EMAILS"];

/** Grupos que solo sirven enteros: con una parte puesta y otra no, la integración no arranca. */
export const GROUPS = [
  { name: "Higgsfield (estudio audiovisual)", all: ["HIGGSFIELD_API_KEY"], any: ["HIGGSFIELD_IMAGE_MODEL_PATH", "HIGGSFIELD_VIDEO_MODEL_PATH"] },
  { name: "OpenAI (agentes)", all: ["OPENAI_API_KEY", "OPENAI_FAST_MODEL", "OPENAI_REASONING_MODEL"], any: [] },
  { name: "Evolution API (WhatsApp)", all: ["EVOLUTION_API_BASE_URL", "EVOLUTION_API_KEY", "EVOLUTION_INSTANCE_ID"], any: [] },
  { name: "TPV virtual (Redsys)", all: ["REDSYS_MERCHANT_CODE", "REDSYS_SECRET_KEY"], any: [] },
  { name: "Datos de facturación", all: ["BILLING_ISSUER_NAME", "BILLING_ISSUER_NIF", "BILLING_ISSUER_ADDRESS"], any: [] },
  { name: "Google OAuth", all: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"], any: [] },
];

/** Claves de motores que cuestan dinero: fuera de producción solo amplían quién puede gastarlas. */
export const PAID_KEYS = ["HIGGSFIELD_API_KEY", "OPENAI_API_KEY", "EVOLUTION_API_KEY", "REDSYS_SECRET_KEY"];
/** Secretos que firman o cifran: producción y vistas previas no deberían compartir el mismo. */
export const SIGNING_SECRETS = ["AUTH_SECRET", "TOKEN_ENCRYPTION_KEY", "WEBHOOK_SIGNING_SECRET"];
const LOOKS_SECRET = /(SECRET|_KEY$|TOKEN|PASSWORD|DATABASE_URL|REDIS_URL|_IBAN$)/;
/** Variables que pone la propia plataforma o la herramienta de build: no son del proyecto. */
const PLATFORM = /^(VERCEL(_|$)|NEXT_|NODE_|TURBO_|CI$|NX_|BLOB_)/;

/**
 * @param {Array<{name: string, targets: string[], type: string}>} rows  Lo que devuelve la API de Vercel, sin valores.
 * @param {string[]} known  Nombres que el código lee.
 * @returns {Array<{level: "falta"|"riesgo"|"aviso"|"bien", text: string}>}
 */
export function auditEnv(rows, known) {
  const out = [];
  const inTarget = (name, target) => rows.some((r) => r.name === name && r.targets.includes(target));
  const say = (level, text) => out.push({ level, text });

  const missing = REQUIRED_PRODUCTION.filter((k) => !inTarget(k, "production"));
  if (missing.length) say("falta", `Faltan en producción: ${missing.join(", ")}. Sin ellas la web sigue en demostración.`);
  else say("bien", "Producción tiene todas las variables obligatorias.");

  for (const g of GROUPS) {
    const have = g.all.filter((k) => inTarget(k, "production"));
    const anyHave = g.any.filter((k) => inTarget(k, "production"));
    const started = have.length > 0 || anyHave.length > 0;
    if (!started) continue;
    const lacks = g.all.filter((k) => !have.includes(k));
    const needsAny = g.any.length > 0 && anyHave.length === 0;
    if (lacks.length || needsAny) say("falta", `${g.name} está a medias: ${[lacks.length ? `falta ${lacks.join(", ")}` : "", needsAny ? `falta una de ${g.any.join(" o ")}` : ""].filter(Boolean).join("; ")}. Así no arranca.`);
    else say("bien", `${g.name}: completo.`);
  }

  for (const r of rows) {
    if (LOOKS_SECRET.test(r.name) && r.type === "plain") say("riesgo", `${r.name} (${r.targets.join("+")}) está guardada en claro: cualquiera con acceso al proyecto la lee. Cámbiala a «Sensitive».`);
  }
  for (const k of PAID_KEYS) {
    const extra = rows.filter((r) => r.name === k).flatMap((r) => r.targets).filter((t) => t !== "production");
    if (extra.length) say("riesgo", `${k} también está en ${[...new Set(extra)].join(" y ")}: una vista previa o un entorno local pueden gastar ese saldo. Déjala solo en producción.`);
  }
  for (const k of SIGNING_SECRETS) {
    if (rows.some((r) => r.name === k && r.targets.includes("production") && r.targets.includes("preview"))) say("aviso", `${k} es la misma en producción y en vistas previas: una vista previa firma o descifra como producción. Mejor una distinta para cada una.`);
  }
  const unknown = [...new Set(rows.map((r) => r.name))].filter((k) => !known.includes(k) && !PLATFORM.test(k));
  if (unknown.length) say("aviso", `El código no lee estas variables: ${unknown.join(", ")}. Sobran o están mal escritas.`);
  return out;
}

/** Nombres de variables que lee un texto de código: `opt("X")`, `req("X")` y `process.env.X`. */
export function namesIn(source) {
  return [...source.matchAll(/(?:opt|req)\("([A-Z][A-Z0-9_]+)"\)|process\.env\.([A-Z][A-Z0-9_]+)|process\.env\[["']([A-Z][A-Z0-9_]+)["']\]/g)].map((m) => m[1] ?? m[2] ?? m[3]);
}
