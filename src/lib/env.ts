import "server-only";

/**
 * Registro de conexiones (ver INTEGRATIONS.md y .env.example).
 * Todo acceso a variables de entorno pasa por aquí: si falta una conexión,
 * el módulo correspondiente cae a su adaptador de SIMULACIÓN, siempre etiquetado.
 */
function opt(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export const env = {
  databaseUrl: opt("DATABASE_URL"),
  redisUrl: opt("REDIS_URL"),
  authSecret: opt("AUTH_SECRET"),
  tokenEncryptionKey: opt("TOKEN_ENCRYPTION_KEY"),
  webhookSigningSecret: opt("WEBHOOK_SIGNING_SECRET"),
  appUrl: opt("APP_URL") ?? (opt("VERCEL_URL") ? `https://${opt("VERCEL_URL")}` : undefined),
  allowDemoLogin: opt("ALLOW_DEMO_LOGIN") === "true",

  googleClientId: opt("GOOGLE_CLIENT_ID"),
  googleClientSecret: opt("GOOGLE_CLIENT_SECRET"),
  adminEmails: (opt("ADMIN_EMAILS") ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),

  openaiApiKey: opt("OPENAI_API_KEY"),
  openaiReasoningModel: opt("OPENAI_REASONING_MODEL"),
  openaiFastModel: opt("OPENAI_FAST_MODEL"),
  aiMonthlyBudgetMicroUsd: Number(opt("AI_MONTHLY_BUDGET_MICROUSD") ?? 5_000_000),

  higgsfieldApiKey: opt("HIGGSFIELD_API_KEY"),
  higgsfieldBaseUrl: opt("HIGGSFIELD_API_BASE_URL") ?? "https://api.higgsfield.ai",
  higgsfieldImageModelPath: opt("HIGGSFIELD_IMAGE_MODEL_PATH"),
  higgsfieldVideoModelPath: opt("HIGGSFIELD_VIDEO_MODEL_PATH"),

  n8nWebhookBaseUrl: opt("N8N_WEBHOOK_BASE_URL"),
  evolutionBaseUrl: opt("EVOLUTION_API_BASE_URL"),
  evolutionInstanceId: opt("EVOLUTION_INSTANCE_ID"),
  evolutionApiKey: opt("EVOLUTION_API_KEY"),
  vidiqIntegrationUrl: opt("VIDIQ_INTEGRATION_URL"),

  // Facturación: los datos del emisor no van en el código (el repositorio es público).
  billingIssuerName: opt("BILLING_ISSUER_NAME"),
  billingIssuerNif: opt("BILLING_ISSUER_NIF"),
  billingIssuerAddress: opt("BILLING_ISSUER_ADDRESS"),
  billingIssuerRegistry: opt("BILLING_ISSUER_REGISTRY"),
  billingIssuerEmail: opt("BILLING_ISSUER_EMAIL"),
  billingIssuerRepresentative: opt("BILLING_ISSUER_REPRESENTATIVE"),
  billingIssuerIban: opt("BILLING_ISSUER_IBAN"),
  // Identificador de acreedor SEPA: lo asigna el banco al contratar la emisión de adeudos.
  sepaCreditorId: opt("SEPA_CREDITOR_ID"),
  // TPV virtual (Redsys) del banco: con él se cobra con Bizum y con tarjeta. Sin estas tres claves no se ofrece.
  redsysMerchantCode: opt("REDSYS_MERCHANT_CODE"),
  redsysTerminal: opt("REDSYS_TERMINAL") ?? "1",
  redsysSecretKey: opt("REDSYS_SECRET_KEY"),
  redsysEnv: opt("REDSYS_ENV") === "live" ? "live" : "test",
  redsysBizum: opt("REDSYS_BIZUM") === "true",

  metaAppId: opt("META_APP_ID"),
  tiktokClientKey: opt("TIKTOK_CLIENT_KEY"),
  pinterestAppId: opt("PINTEREST_APP_ID"),
} as const;

/** Sin PostgreSQL configurado la app corre con datos ficticios en memoria. */
export const isSimulation = !env.databaseUrl;

/** El acceso de demostración solo existe en simulación o si se habilita a propósito. */
export const demoLoginEnabled = isSimulation || env.allowDemoLogin;

/**
 * Los motores que cuestan dinero (OpenAI, Higgsfield, WhatsApp por Evolution) solo se usan cuando el acceso de
 * demostración está cerrado. Con las cuentas de ejemplo abiertas cualquiera entra sin identificarse: aunque la
 * clave esté puesta, no se llama a nadie y se responde con el adaptador de simulación.
 */
export const paidProvidersEnabled = !demoLoginEnabled;

/**
 * Secreto de sesión. En simulación se usa uno fijo y público porque no hay datos
 * reales que proteger y las instancias serverless deben compartirlo.
 * Con base de datos real, AUTH_SECRET es obligatorio.
 */
export function sessionSecret(): Uint8Array {
  if (env.authSecret) return new TextEncoder().encode(env.authSecret);
  if (isSimulation) return new TextEncoder().encode("afroditas-simulation-only-not-a-secret");
  throw new Error("AUTH_SECRET es obligatorio cuando DATABASE_URL está configurado.");
}
