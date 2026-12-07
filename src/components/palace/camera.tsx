"use client";

import { Camera, CircleStop, RefreshCw, Video } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveRedRecording } from "@/app/palace-actions";
import { PlasmaInput, PlasmaSelect, useNotify } from "@/components/diamond";
import s from "./palace.module.css";

export type CameraContext = { permitId: string | null; label: string };

const MAX_SECONDS = 180;
const MIMES = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
/** Por encima de este tamaño no se calcula la huella en el navegador: se quedaría sin memoria. */
const HASH_LIMIT = 250 * 1024 * 1024;

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

async function sha256(blob: Blob): Promise<string | null> {
  if (blob.size > HASH_LIMIT || !window.crypto?.subtle) return null;
  const digest = await window.crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * La cámara del palacio. Graba con la cámara del dispositivo, enseña lo grabado y guarda la ficha de la pieza.
 * `contexts` son las situaciones en las que esta persona puede grabar ahora: a solas (solo la Amante) o bajo un
 * permiso de cámara vivo. Sin ninguna, no hay botón.
 */
export function RedCamera({ contexts, practices, note }: { contexts: CameraContext[]; practices: Array<{ id: string; name: string }>; note: string }) {
  const notify = useNotify();
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<"off" | "ready" | "recording" | "review">("off");
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [elapsed, setElapsed] = useState(0);
  const [take, setTake] = useState<{ blob: Blob; url: string; seconds: number } | null>(null);
  const [problem, setProblem] = useState("");
  const [saving, startSave] = useTransition();
  const [context, setContext] = useState(contexts[0]?.permitId ?? "");

  const release = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (live.current) live.current.srcObject = null;
  };
  // Al salir de la sala la cámara se apaga siempre.
  useEffect(() => () => release(), []);
  useEffect(() => () => void (take && URL.revokeObjectURL(take.url)), [take]);

  useEffect(() => {
    if (phase !== "recording") return;
    const t = window.setInterval(() => {
      const sec = Math.floor((Date.now() - startedAt.current) / 1000);
      setElapsed(sec);
      if (sec >= MAX_SECONDS) recorder.current?.stop();
    }, 250);
    return () => window.clearInterval(t);
  }, [phase]);

  async function open(side: "environment" | "user") {
    setProblem("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setProblem("Este navegador no puede grabar desde la página. Prueba con Chrome, Safari o Firefox actualizados.");
      return;
    }
    release();
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: side, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: true });
      stream.current = media;
      setFacing(side);
      setPhase("ready");
      if (live.current) {
        live.current.srcObject = media;
        void live.current.play().catch(() => undefined);
      }
    } catch {
      setProblem("No se pudo abrir la cámara. Revisa que le has dado permiso de cámara y micrófono a esta página.");
      setPhase("off");
    }
  }

  function start() {
    const media = stream.current;
    if (!media) return;
    const mimeType = MIMES.find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(media, mimeType ? { mimeType } : undefined);
    chunks.current = [];
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.current.push(e.data);
    rec.onstop = () => {
      const seconds = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
      const blob = new Blob(chunks.current, { type: rec.mimeType || "video/webm" });
      release();
      setTake({ blob, url: URL.createObjectURL(blob), seconds });
      setPhase("review");
    };
    recorder.current = rec;
    startedAt.current = Date.now();
    setElapsed(0);
    rec.start(1000);
    setPhase("recording");
  }

  function discard() {
    setTake(null);
    setPhase("off");
  }

  function save(form: FormData) {
    if (!take) return;
    const title = String(form.get("title") ?? "");
    const persona = String(form.get("persona") ?? "");
    const practiceId = String(form.get("practice") ?? "") || null;
    startSave(async () => {
      const res = await saveRedRecording({
        permitId: context || null,
        title,
        persona,
        practiceId,
        durationS: take.seconds,
        bytes: take.blob.size,
        mime: (take.blob.type.split(";")[0] || "video/webm").toLowerCase(),
        sha256: await sha256(take.blob),
      });
      if (res.ok) {
        notify({ title: "Pieza guardada en La Bóveda Roja", body: "Ella decide quién la ve y cuántos días." });
        discard();
      } else notify({ title: "No se guardó", body: res.error });
    });
  }

  if (contexts.length === 0) return null;
  return (
    <div className="grid gap-4" data-red-camera={phase}>
      <p className="max-w-[62ch] text-sm text-[var(--ink-faint)]">{note}</p>
      {problem && (
        <p role="alert" className="text-sm text-[#ff9ad1]">
          {problem}
        </p>
      )}

      {phase !== "off" && (
        <div className={s.viewfinder}>
          {phase === "review" && take ? (
            <video key={take.url} src={take.url} controls playsInline aria-label="Lo que acabas de grabar" />
          ) : (
            <video ref={live} muted playsInline aria-label="Lo que ve la cámara" />
          )}
          {phase === "recording" && (
            <span className={s.rec} role="status">
              Grabando <span className="data">{clock(elapsed)}</span>
            </span>
          )}
        </div>
      )}

      {phase === "off" && (
        <div className="ld-actions">
          <button type="button" className="pal-key" onClick={() => void open("environment")}>
            <Camera className="h-4 w-4" aria-hidden="true" />
            Abrir la cámara
          </button>
        </div>
      )}
      {phase === "ready" && (
        <div className="ld-actions">
          <button type="button" className="pal-key" onClick={start}>
            <Video className="h-4 w-4" aria-hidden="true" />
            Grabar
          </button>
          <button type="button" className="ld-btn" data-size="sm" onClick={() => void open(facing === "user" ? "environment" : "user")}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Cambiar de cámara
          </button>
          <button type="button" className="ld-btn" data-variant="ghost" data-size="sm" onClick={() => (release(), setPhase("off"))}>
            Apagar
          </button>
        </div>
      )}
      {phase === "recording" && (
        <div className="ld-actions">
          <button type="button" className="pal-key" onClick={() => recorder.current?.stop()}>
            <CircleStop className="h-4 w-4" aria-hidden="true" />
            Parar
          </button>
          <span className="self-center text-sm text-[var(--ink-faint)]">Se para sola a los {MAX_SECONDS / 60} minutos.</span>
        </div>
      )}

      {phase === "review" && take && (
        <form action={save} className="grid gap-4">
          <p className="text-sm text-[var(--ink-soft)]">
            <span className="data">{clock(take.seconds)}</span> · <span className="data">{(take.blob.size / 1_048_576).toFixed(1)} MB</span>. Vedlo los dos antes de guardarlo.
          </p>
          {contexts.length > 1 && (
            <PlasmaSelect id="cam-context" label="Qué has grabado" value={context} onChange={(e) => setContext(e.target.value)}>
              {contexts.map((c) => (
                <option key={c.permitId ?? "solo"} value={c.permitId ?? ""}>
                  {c.label}
                </option>
              ))}
            </PlasmaSelect>
          )}
          <PlasmaInput id="cam-title" name="title" label="Título de la pieza" placeholder="La reina y su trono" maxLength={120} required />
          <PlasmaInput id="cam-persona" name="persona" label="Personaje (opcional)" placeholder="La señora de la casa" maxLength={80} />
          <PlasmaSelect id="cam-practice" name="practice" label="Práctica (opcional)" defaultValue="">
            <option value="">Ninguna en concreto</option>
            {practices.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </PlasmaSelect>
          <div className="ld-actions">
            <button type="submit" className="pal-key" disabled={saving}>
              {saving ? "Guardando…" : "Guardar en La Bóveda Roja"}
            </button>
            <button type="button" className="ld-btn" data-variant="ghost" data-size="sm" onClick={discard} disabled={saving}>
              Borrar la toma
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
