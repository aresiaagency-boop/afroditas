"use client";

import { useEffect, useId, useRef, useState } from "react";
import { GlassModal } from "@/components/diamond";
import { centerCrop, classifySource, CROP_FORMATS, describeSource, SOURCE_HASH_MAX_BYTES, SOURCE_MAX_BYTES, SOURCE_TEXT_MAX, type SourceCard } from "@/lib/studio/source";

type Derived = { id: string; name: string; url: string; file: string; width: number; height: number };
type Picked = { card: SourceCard; preview: string | null; text: string; derived: Derived[] };

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
const stem = (name: string) => name.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 40) || "pieza";

function toBlobUrl(canvas: HTMLCanvasElement): Promise<string | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ? URL.createObjectURL(b) : null), "image/jpeg", 0.9));
}

/** Recortes para redes a partir de una foto. Todo ocurre en el navegador: la foto no sale del dispositivo. */
async function cropsOf(img: HTMLImageElement, name: string): Promise<Derived[]> {
  const out: Derived[] = [];
  for (const f of CROP_FORMATS) {
    const c = centerCrop(img.naturalWidth, img.naturalHeight, f.ratio);
    // No se agranda una foto pequeña: el recorte sale como mucho al tamaño del formato.
    const scale = Math.min(1, f.width / c.sw);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(c.sw * scale);
    canvas.height = Math.round(c.sh * scale);
    canvas.getContext("2d")?.drawImage(img, c.sx, c.sy, c.sw, c.sh, 0, 0, canvas.width, canvas.height);
    const url = await toBlobUrl(canvas);
    if (url) out.push({ id: f.id, name: f.name, url, file: `${stem(name)}-${f.id}.jpg`, width: canvas.width, height: canvas.height });
  }
  return out;
}

/** Tres fotogramas de un vídeo, para elegir portada. También en el navegador. */
async function framesOf(video: HTMLVideoElement, name: string): Promise<Derived[]> {
  const out: Derived[] = [];
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  if (!duration || !video.videoWidth) return out;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1080 / video.videoWidth);
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  for (const [i, at] of [0.12, 0.5, 0.86].entries()) {
    const seeked = new Promise<boolean>((resolve) => {
      const done = () => resolve(true);
      video.addEventListener("seeked", done, { once: true });
      setTimeout(() => {
        video.removeEventListener("seeked", done);
        resolve(false);
      }, 4000);
    });
    video.currentTime = duration * at;
    if (!(await seeked)) continue;
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const url = await toBlobUrl(canvas);
    if (url) out.push({ id: `portada-${i + 1}`, name: `Portada ${i + 1}`, url, file: `${stem(name)}-portada-${i + 1}.jpg`, width: canvas.width, height: canvas.height });
  }
  return out;
}

function release(p: Picked | null) {
  if (!p) return;
  for (const d of p.derived) URL.revokeObjectURL(d.url);
  if (p.preview && !p.derived.some((d) => d.url === p.preview)) URL.revokeObjectURL(p.preview);
}

async function inspect(file: File): Promise<Picked> {
  const kind = classifySource(file.name, file.type);
  const card: SourceCard = { kind, name: file.name.slice(0, 160), mime: file.type.slice(0, 120), bytes: file.size, sha256: null, width: null, height: null, seconds: null };
  let preview: string | null = null;
  let text = "";
  let derived: Derived[] = [];
  if (file.size <= SOURCE_HASH_MAX_BYTES && crypto.subtle) {
    try {
      card.sha256 = hex(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
    } catch {
      // Sin huella: la ficha sigue sirviendo.
    }
  }
  if (kind === "foto") {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const ok = await new Promise<boolean>((resolve) => {
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
    if (ok && img.naturalWidth) {
      card.width = img.naturalWidth;
      card.height = img.naturalHeight;
      preview = url;
      derived = await cropsOf(img, file.name);
    } else URL.revokeObjectURL(url); // un formato que este navegador no pinta (por ejemplo HEIC): queda solo la ficha
  } else if (kind === "video" || kind === "audio") {
    const url = URL.createObjectURL(file);
    const media = document.createElement(kind === "video" ? "video" : "audio");
    media.preload = "auto";
    media.muted = true;
    const ok = await new Promise<boolean>((resolve) => {
      media.addEventListener("loadeddata", () => resolve(true), { once: true });
      media.addEventListener("error", () => resolve(false), { once: true });
      setTimeout(() => resolve(false), 8000);
      media.src = url;
    });
    if (ok && Number.isFinite(media.duration)) card.seconds = Math.round(media.duration);
    if (ok && media instanceof HTMLVideoElement && media.videoWidth) {
      card.width = media.videoWidth;
      card.height = media.videoHeight;
      derived = await framesOf(media, file.name);
      preview = derived[0]?.url ?? null;
    }
    media.removeAttribute("src");
    media.load();
    URL.revokeObjectURL(url);
  } else if (kind === "texto") {
    text = (await file.slice(0, SOURCE_TEXT_MAX * 4).text()).replace(/\u0000/g, "").slice(0, SOURCE_TEXT_MAX);
  }
  return { card, preview, text, derived };
}

/**
 * «Parte de un archivo tuyo»: adjuntar una foto, un vídeo, un audio, un texto o cualquier otro archivo.
 * El archivo no se sube: aquí se lee su ficha, se sacan recortes o portadas y, si es un texto, su guion.
 */
export function SourcePicker() {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [info, setInfo] = useState(false);

  const clear = () => {
    setPicked((p) => {
      release(p);
      return null;
    });
    setProblem(null);
    if (input.current) input.current.value = "";
  };
  // Al desmontarse (por ejemplo, al enviar la pieza: el estudio lo monta de nuevo, vacío) se sueltan las vistas previas.
  const current = useRef<Picked | null>(null);
  useEffect(() => {
    current.current = picked;
  }, [picked]);
  useEffect(() => () => release(current.current), []);

  const onFile = async (file: File | undefined) => {
    clear();
    if (!file) return;
    if (file.size === 0) return setProblem("Ese archivo está vacío.");
    if (file.size > SOURCE_MAX_BYTES) return setProblem("Ese archivo pesa más de 4 GB. Elige uno más pequeño.");
    setBusy(true);
    try {
      setPicked(await inspect(file));
    } catch {
      setProblem("No he podido leer ese archivo. Prueba con otro.");
    } finally {
      setBusy(false);
    }
  };

  const c = picked?.card;
  return (
    <div className="grid gap-3" data-source-picker={c?.kind ?? "vacio"}>
      <div className="flex items-center justify-between gap-3">
        <label className="ld-label !mb-0" htmlFor={inputId}>
          Parte de un archivo tuyo <span className="font-normal text-[var(--ink-faint)]">(opcional)</span>
        </label>
        <button type="button" className="ld-info" aria-label="Información: qué puedes adjuntar y qué pasa con tu archivo" aria-haspopup="dialog" onClick={() => setInfo(true)} data-source-info>
          <span aria-hidden="true">i</span>
        </button>
      </div>
      <input
        ref={input}
        id={inputId}
        type="file"
        accept="image/*,video/*,audio/*,text/*,.srt,.vtt,.md,.json,.pdf,.doc,.docx,*/*"
        onChange={(e) => void onFile(e.target.files?.[0])}
        className="block w-full max-w-full text-sm text-[var(--ink-soft)] file:mr-3 file:min-h-[var(--ctl)] file:rounded-full file:border-0 file:bg-white/10 file:px-4 file:text-[var(--ink)]"
      />
      {busy && (
        <p role="status" className="text-sm text-[var(--ink-soft)]">
          Leyendo tu archivo aquí, en tu dispositivo…
        </p>
      )}
      {problem && (
        <p role="alert" className="text-sm text-[#ff9ad1]">
          {problem}
        </p>
      )}
      {picked && c && (
        <div className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10" data-source-card={c.kind}>
          <div className="flex items-start gap-3">
            {picked.preview && (
              // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:), no pasa por ningún servidor
              <img src={picked.preview} alt="" className="size-16 flex-none rounded-xl object-cover ring-1 ring-white/15" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-semibold [overflow-wrap:anywhere]">{c.name}</p>
              <p className="mt-0.5 text-sm text-[var(--ink-soft)]" data-source-summary>
                {describeSource(c)}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-faint)]">
                {c.kind === "texto"
                  ? picked.text
                    ? `Su texto (${picked.text.length} caracteres) irá con tu descripción, como guion.`
                    : "No he encontrado texto dentro."
                  : c.kind === "foto" || c.kind === "video"
                    ? "No se sube. El generador recibe tu descripción y el encuadre de este archivo."
                    : "No se sube. Queda su ficha junto a la pieza, como referencia tuya."}
              </p>
            </div>
          </div>
          {picked.derived.length > 0 && (
            <div className="mt-3">
              <p className="eyebrow">{c.kind === "foto" ? "Recortes listos para tus redes" : "Portadas sacadas de tu vídeo"}</p>
              <ul className="mt-2 grid grid-cols-3 gap-2" data-source-derived>
                {picked.derived.map((d) => (
                  <li key={d.id} className="grid gap-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- recorte local (blob:) */}
                    <img src={d.url} alt={`${d.name}, ${d.width}×${d.height}`} className="aspect-[4/5] w-full rounded-xl bg-black/40 object-contain ring-1 ring-white/10" />
                    <a href={d.url} download={d.file} className="ld-btn !whitespace-normal text-center" data-variant="ghost" data-size="sm">
                      {d.name}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-[var(--ink-faint)]">Pulsa uno para guardarlo. Se han hecho en tu dispositivo.</p>
            </div>
          )}
          <button type="button" className="ld-btn mt-3" data-variant="ghost" data-size="sm" onClick={clear}>
            Quitar el archivo
          </button>
          {/* La ficha viaja con la pieza. El archivo, no. */}
          <input type="hidden" name="sourceName" value={c.name} />
          <input type="hidden" name="sourceMime" value={c.mime} />
          <input type="hidden" name="sourceBytes" value={c.bytes} />
          <input type="hidden" name="sourceSha256" value={c.sha256 ?? ""} />
          <input type="hidden" name="sourceWidth" value={c.width ?? ""} />
          <input type="hidden" name="sourceHeight" value={c.height ?? ""} />
          <input type="hidden" name="sourceSeconds" value={c.seconds ?? ""} />
          {c.kind === "texto" && <input type="hidden" name="sourceText" value={picked.text} />}
        </div>
      )}

      <GlassModal open={info} onClose={() => setInfo(false)} title="Partir de un archivo tuyo">
        <div className="grid gap-4 text-[var(--ink-soft)]" data-source-info-dialog>
          <div>
            <h3 className="ld-info-h">Qué puedes adjuntar</h3>
            <p className="mt-1.5">Una foto, un vídeo, un audio, un texto con tu guion o tus ideas, o cualquier otro archivo. Uno por pieza, de hasta 4 GB.</p>
          </div>
          <div>
            <h3 className="ld-info-h">Qué sacas de él hoy</h3>
            <ul className="mt-1.5 grid list-disc gap-1.5 pl-5">
              <li>
                <strong className="text-[var(--ink)]">De una foto:</strong> tres recortes listos para historia y reel, publicación y cuadrado. Los guardas con un toque.
              </li>
              <li>
                <strong className="text-[var(--ink)]">De un vídeo:</strong> tres fotogramas para elegir portada, y su duración y encuadre en la ficha.
              </li>
              <li>
                <strong className="text-[var(--ink)]">De un texto:</strong> su contenido viaja con tu descripción y el generador lo usa como guion.
              </li>
              <li>
                <strong className="text-[var(--ink)]">De cualquier otro archivo:</strong> su ficha queda junto a la pieza, como referencia tuya.
              </li>
            </ul>
          </div>
          <div>
            <h3 className="ld-info-h">Dónde está tu archivo</h3>
            <p className="mt-1.5">
              En tu dispositivo. No se sube: se lee aquí mismo y a la casa solo llega su ficha (nombre, tipo, tamaño, medidas, duración y una huella). Por eso el generador
              todavía no retoca tu foto ni monta tu vídeo: trabaja con tu descripción. Eso llegará cuando la casa tenga un almacén privado de medios.
            </p>
          </div>
          <div>
            <h3 className="ld-info-h">Lo que no se adjunta</h3>
            <p className="mt-1.5">Nada donde salga otra persona sin su permiso, y nada con menores. El generador de imágenes no acepta contenido explícito.</p>
          </div>
          <button type="button" className="ld-btn justify-self-start" onClick={() => setInfo(false)}>
            Entendido
          </button>
        </div>
      </GlassModal>
    </div>
  );
}
