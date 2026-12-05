import "server-only";
import { env, isSimulation } from "@/lib/env";

export type IntegrationState = "conectada" | "simulación" | "deshabilitada";
export type IntegrationStatus = { key: string; name: string; role: string; state: IntegrationState; detail: string };

/** Estado de cada motor según las variables presentes. No hace llamadas de red. */
export function integrationStatuses(): IntegrationStatus[] {
  const s = (ok: boolean, detailOk: string, detailNo: string, off = false): Pick<IntegrationStatus, "state" | "detail"> =>
    ok ? { state: "conectada", detail: detailOk } : { state: off ? "deshabilitada" : "simulación", detail: detailNo };

  return [
    { key: "postgres", name: "PostgreSQL", role: "Base de datos principal (EasyPanel)", ...s(!isSimulation, "DATABASE_URL configurada", "Sin DATABASE_URL: datos ficticios en memoria (PGlite)") },
    { key: "redis", name: "Redis", role: "Colas, límites de frecuencia y workers", ...s(!!env.redisUrl, "REDIS_URL configurada", "Sin REDIS_URL: límites en memoria por instancia") },
    { key: "google", name: "Google OAuth", role: "Inicio de sesión (OpenID Connect)", ...s(!!env.googleClientId && !!env.googleClientSecret, "Cliente OAuth configurado", "Sin credenciales: solo acceso de demostración") },
    { key: "n8n", name: "n8n", role: "Orquestador de eventos", ...s(!!env.n8nWebhookBaseUrl && !!env.webhookSigningSecret, "Webhook firmado configurado", "Sin URL o secreto de firma: los eventos se quedan en el outbox") },
    { key: "openai", name: "OpenAI", role: "Agentes de IA", ...s(!!env.openaiApiKey && !!env.openaiFastModel && !!env.openaiReasoningModel, "Clave y modelos configurados", "Sin clave o modelos: respuestas de plantilla") },
    { key: "higgsfield", name: "Higgsfield", role: "Estudio audiovisual", ...s(!!env.higgsfieldApiKey && !!(env.higgsfieldImageModelPath || env.higgsfieldVideoModelPath), "Clave y ruta de modelo configuradas", "Sin clave o ruta de modelo: portadas procedurales") },
    { key: "evolution", name: "Evolution API", role: "WhatsApp de soporte y seguridad", ...s(!!env.evolutionBaseUrl && !!env.evolutionApiKey && !!env.evolutionInstanceId, "Instancia configurada", "Sin instancia: los avisos no salen de la app") },
    { key: "vidiq", name: "vidIQ", role: "Tendencias editoriales", ...s(!!env.vidiqIntegrationUrl, "Integración configurada", "Sin API autorizada: usar importación manual de informes", true) },
    { key: "meta", name: "Instagram / Facebook", role: "Publicación autorizada", ...s(!!env.metaAppId, "App de Meta configurada", "Sin app de Meta: conexión deshabilitada", true) },
    { key: "tiktok", name: "TikTok", role: "Publicación autorizada", ...s(!!env.tiktokClientKey, "Cliente configurado", "Sin cliente: conexión deshabilitada", true) },
    { key: "pinterest", name: "Pinterest", role: "Publicación autorizada", ...s(!!env.pinterestAppId, "App configurada", "Sin app: conexión deshabilitada", true) },
  ];
}
