import "server-only";
import { env, paidProvidersEnabled } from "@/lib/env";

/**
 * Higgsfield Content Studio.
 *
 * Contrato verificado el 2026-12-05 en https://open.higgsfield.ai/quick-start :
 *   - Base REST: https://api.higgsfield.ai
 *   - Cabecera: `Authorization: Key <api-key>`
 *   - Envío:  POST /<model-path>            → { request_id, status_url, cancel_url }
 *   - Estado: GET  /requests/<id>/status    → terminal: completed | failed | nsfw | canceled
 *             completed → images[].url  o  video.url
 *   - Cancelar: POST /requests/<id>/cancel
 *
 * NO verificado (docs.higgsfield.ai no era accesible): el esquema de entrada de cada
 * modelo y los webhooks. Por eso la ruta del modelo es configuración
 * (HIGGSFIELD_IMAGE_MODEL_PATH / HIGGSFIELD_VIDEO_MODEL_PATH) y el cuerpo solo envía
 * `prompt` más los parámetros que definas en HIGGSFIELD_*_PARAMS_JSON.
 *
 * Importante: el proveedor termina en estado `nsfw` cuando rechaza contenido.
 * Este estudio sirve para material artístico y editorial permitido, no para explícito.
 */
export type MediaKind = "image" | "video" | "storyboard" | "cover";
export type ProviderStatus = "queued" | "running" | "completed" | "failed" | "rejected" | "canceled";

export function higgsfieldConfigured(kind: MediaKind): boolean {
  // Con el acceso de demostración abierto no se gasta el saldo de nadie, esté o no la clave.
  if (!paidProvidersEnabled || !env.higgsfieldApiKey) return false;
  return kind === "video" ? !!env.higgsfieldVideoModelPath : !!env.higgsfieldImageModelPath;
}

function headers(): HeadersInit {
  return { Authorization: `Key ${env.higgsfieldApiKey}`, "Content-Type": "application/json" };
}

function extraParams(kind: MediaKind): Record<string, unknown> {
  const raw = kind === "video" ? process.env.HIGGSFIELD_VIDEO_PARAMS_JSON : process.env.HIGGSFIELD_IMAGE_PARAMS_JSON;
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function submitGeneration(kind: MediaKind, prompt: string): Promise<{ requestId: string }> {
  const modelPath = (kind === "video" ? env.higgsfieldVideoModelPath : env.higgsfieldImageModelPath)!.replace(/^\//, "");
  const res = await fetch(`${env.higgsfieldBaseUrl}/${modelPath}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ ...extraParams(kind), prompt }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Higgsfield rechazó el envío (HTTP ${res.status})`);
  const data = (await res.json()) as { request_id?: string };
  if (!data.request_id) throw new Error("Higgsfield no devolvió request_id");
  return { requestId: data.request_id };
}

export function mapStatus(status: string | undefined): ProviderStatus {
  switch (status) {
    case "completed":
      return "completed";
    case "failed":
      return "failed";
    case "nsfw":
      return "rejected";
    case "canceled":
      return "canceled";
    case "queued":
      return "queued";
    default:
      return "running";
  }
}

export async function pollGeneration(requestId: string): Promise<{ status: ProviderStatus; url: string | null }> {
  const res = await fetch(`${env.higgsfieldBaseUrl}/requests/${encodeURIComponent(requestId)}/status`, {
    headers: headers(),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Higgsfield no devolvió el estado (HTTP ${res.status})`);
  const data = (await res.json()) as { status?: string; images?: Array<{ url?: string }>; video?: { url?: string } };
  const status = mapStatus(data.status);
  const url = status === "completed" ? (data.video?.url ?? data.images?.[0]?.url ?? null) : null;
  return { status, url };
}
