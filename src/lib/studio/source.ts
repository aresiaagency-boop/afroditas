/**
 * El archivo del que parte una pieza del Estudio de contenido.
 *
 * Hoy la casa no tiene almacén de medios: el archivo NO se sube. El navegador lo lee en el propio dispositivo y
 * solo manda su ficha (nombre, tipo, tamaño, medidas, duración y huella). Con ella:
 *  - un texto corto (un guion, una lista de ideas) viaja dentro de la descripción y el generador sí lo usa;
 *  - de una foto o un vídeo, el generador recibe solo el encuadre de partida; los recortes y las portadas para
 *    redes se hacen en el navegador, sin que el archivo salga de él.
 * Nada de esto promete lo que no pasa: lo dice el cuadro de información de la pantalla.
 */
export type SourceKind = "foto" | "video" | "audio" | "texto" | "archivo";
export type SourceCard = { kind: SourceKind; name: string; mime: string; bytes: number; sha256: string | null; width: number | null; height: number | null; seconds: number | null };

/** Texto de un guion adjunto que cabe en la descripción de la pieza. */
export const SOURCE_TEXT_MAX = 2500;
/** Hasta este tamaño se calcula la huella del archivo en el navegador. Por encima, tardaría demasiado. */
export const SOURCE_HASH_MAX_BYTES = 64 * 1024 * 1024;
export const SOURCE_MAX_BYTES = 4 * 1024 * 1024 * 1024;

const TEXT_EXT = /\.(txt|md|markdown|srt|vtt|csv|json|rtf)$/i;
const AUDIO_EXT = /\.(mp3|m4a|wav|ogg|aac|flac)$/i;
const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv|avi)$/i;
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp|tiff?)$/i;

/** Qué es el archivo, por su tipo y, si el navegador no lo dice, por su extensión. Lo que no se reconoce es «archivo». */
export function classifySource(name: string, mime: string): SourceKind {
  const m = mime.toLowerCase();
  if (m.startsWith("image/") || (!m && IMAGE_EXT.test(name))) return "foto";
  if (m.startsWith("video/") || (!m && VIDEO_EXT.test(name))) return "video";
  if (m.startsWith("audio/") || (!m && AUDIO_EXT.test(name))) return "audio";
  if (m.startsWith("text/") || m === "application/json" || TEXT_EXT.test(name)) return "texto";
  return "archivo";
}

export const SOURCE_LABEL: Record<SourceKind, string> = { foto: "Foto", video: "Vídeo", audio: "Audio", texto: "Texto", archivo: "Archivo" };

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let v = bytes / 1024;
  let u = 0;
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024;
    u++;
  }
  return `${v.toLocaleString("es-ES", { maximumFractionDigits: v < 10 ? 1 : 0 })} ${units[u]}`;
}

export function orientation(width: number | null, height: number | null): "vertical" | "horizontal" | "cuadrado" | null {
  if (!width || !height) return null;
  const r = width / height;
  return r > 1.05 ? "horizontal" : r < 0.95 ? "vertical" : "cuadrado";
}

/** Una línea para la ficha: «Vídeo vertical · 14 s · 1080×1920 · 8,2 MB». */
export function describeSource(s: Pick<SourceCard, "kind" | "bytes" | "width" | "height" | "seconds">): string {
  const o = orientation(s.width, s.height);
  return [
    `${SOURCE_LABEL[s.kind]}${o ? ` ${o}` : ""}`,
    s.seconds != null && (s.kind === "video" || s.kind === "audio") ? (s.seconds >= 60 ? `${Math.floor(s.seconds / 60)} min ${s.seconds % 60} s` : `${s.seconds} s`) : null,
    s.width && s.height ? `${s.width}×${s.height}` : null,
    formatBytes(s.bytes),
  ].filter(Boolean).join(" · ");
}

/** Lo único del archivo que recibe el generador cuando no es un texto: el encuadre de partida. */
export function sourceBrief(s: Pick<SourceCard, "kind" | "width" | "height">): string {
  const o = orientation(s.width, s.height);
  return o && (s.kind === "foto" || s.kind === "video") ? `Encuadre de partida: ${o}.` : "";
}

/** La descripción que se guarda y se envía: lo que ella pide, el encuadre y, si adjuntó un texto, su guion. */
export function composePrompt(prompt: string, source: SourceCard | null, sourceText: string): string {
  const parts = [prompt.trim()];
  if (source) {
    const brief = sourceBrief(source);
    if (brief) parts.push(brief);
    const text = sourceText.trim();
    if (source.kind === "texto" && text) parts.push(`Guion adjunto:\n${text.slice(0, SOURCE_TEXT_MAX)}`);
  }
  return parts.join("\n\n");
}

/** Formatos de red para los recortes que se hacen en el navegador a partir de una foto. */
export const CROP_FORMATS = [
  { id: "historia", name: "Historia y reel", ratio: 9 / 16, width: 1080, height: 1920 },
  { id: "feed", name: "Publicación", ratio: 4 / 5, width: 1080, height: 1350 },
  { id: "cuadrado", name: "Cuadrado", ratio: 1, width: 1080, height: 1080 },
] as const;

/** Recorte centrado de una imagen de `sw`×`sh` a la proporción pedida: qué trozo del original se usa. */
export function centerCrop(sw: number, sh: number, ratio: number): { sx: number; sy: number; sw: number; sh: number } {
  const current = sw / sh;
  if (current > ratio) {
    const w = Math.round(sh * ratio);
    return { sx: Math.round((sw - w) / 2), sy: 0, sw: w, sh };
  }
  const h = Math.round(sw / ratio);
  return { sx: 0, sy: Math.round((sh - h) / 2), sw, sh: h };
}
