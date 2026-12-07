"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { refreshMediaJobs, requestMedia, type ActionResult } from "@/app/actions";
import { DiamondCard, JewelArt, LiquidDiamondButton, PlasmaSelect, PlasmaTextarea, ShineTitle, useNotify } from "@/components/diamond";
import { SourcePicker } from "@/components/studio/source-picker";
import type { SourceKind } from "@/lib/studio/source";
import { timeAgo } from "@/lib/types";

type Job = {
  id: string; kind: string; prompt: string; provider: string; status: string; resultUrl: string | null; resultSeed: string | null; error: string | null; createdAt: string;
  /** El archivo del que partió, si lo hubo: solo su ficha. */
  source: { kind: SourceKind; name: string; summary: string } | null;
};

const KIND: Record<string, string> = { image: "Imagen", video: "Vídeo vertical", storyboard: "Storyboard", cover: "Portada" };
const STATUS: Record<string, { label: string; tone?: string }> = {
  queued: { label: "En cola", tone: "warn" },
  running: { label: "Generando", tone: "live" },
  completed: { label: "Lista", tone: "ok" },
  failed: { label: "Falló" },
  rejected: { label: "Rechazada por el proveedor" },
  canceled: { label: "Cancelada" },
};

export function ContentStudio({ jobs, now, live }: { jobs: Job[]; now: number; live: boolean }) {
  const router = useRouter();
  const notify = useNotify();
  // Cada pieza enviada vacía el adjunto: al cambiar `sent`, `SourcePicker` se monta de nuevo.
  const [sent, setSent] = useState(0);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await requestMedia(prev, form);
    if (res.ok) setSent((n) => n + 1);
    return res;
  }, null);
  const formRef = useRef<HTMLFormElement>(null);
  const active = jobs.some((j) => j.status === "queued" || j.status === "running");

  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      notify({ title: "Pieza en cola", body: "Te avisamos aquí cuando esté lista." });
    }
  }, [state, notify]);

  // Sondeo corto mientras haya trabajos en curso; la generación nunca mantiene una petición abierta.
  useEffect(() => {
    if (!active) return;
    const t = setInterval(async () => {
      const res = await refreshMediaJobs();
      if (res.ok && res.changed) router.refresh();
    }, 3500);
    return () => clearInterval(t);
  }, [active, router]);

  return (
    <div className="grid gap-6 lg:grid-cols-[24rem_1fr]">
      <DiamondCard className="self-start p-5" plasma="live">
        <form ref={formRef} action={action} className="grid gap-4">
          <ShineTitle as="h2" tone="diosa" className="text-2xl">
            Nueva pieza
          </ShineTitle>
          <PlasmaSelect id="kind" name="kind" label="Formato" defaultValue="cover">
            <option value="cover">Portada</option>
            <option value="image">Imagen artística</option>
            <option value="video">Vídeo vertical</option>
            <option value="storyboard">Storyboard</option>
          </PlasmaSelect>
          <SourcePicker key={sent} />
          <PlasmaTextarea id="prompt" name="prompt" label="Describe la pieza" rows={4} maxLength={1200} required placeholder="Ej.: seda roja sobre mármol negro, luz de vela, plano detalle" />
          <label className="flex items-start gap-3 text-sm text-[var(--ink-soft)]">
            <input type="checkbox" name="rights" required className="mt-0.5 h-4 w-4 flex-none accent-[#ff1493]" />
            <span>Tengo los derechos de imagen y el consentimiento de toda persona que aparezca o se use como referencia.</span>
          </label>
          <p className="text-xs text-[var(--ink-faint)]">
            {live
              ? "El generador (Higgsfield) no acepta contenido explícito. Úsalo para imágenes artísticas y de estilo."
              : "El generador (Higgsfield) no está conectado aquí: verás una portada de ejemplo, no una imagen real."}
          </p>
          {state && !state.ok && <p role="alert" className="text-sm text-[#ff9ad1]">{state.error}</p>}
          <LiquidDiamondButton type="submit" variant="primary" disabled={pending}>
            {pending ? "Enviando…" : "Generar"}
          </LiquidDiamondButton>
        </form>
      </DiamondCard>

      <section aria-labelledby="jobs-h">
        <ShineTitle as="h2" id="jobs-h" tone="diosa" className="text-3xl">
          Tu biblioteca
        </ShineTitle>
        {jobs.length === 0 ? (
          <p className="py-8 text-[var(--ink-soft)]">Aún no has generado nada. Describe tu primera pieza en «Nueva pieza» y pulsa «Generar».</p>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-live="polite">
            {jobs.map((j) => (
              <li key={j.id} className="overflow-hidden rounded-3xl ring-1 ring-white/10">
                <div className="relative aspect-[4/5]">
                  {j.status === "completed" && j.resultUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- URL firmada del proveedor, dominio no fijo
                    <img src={j.resultUrl} alt={j.prompt} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <JewelArt seed={j.resultSeed ?? `pending-${j.id}`} className={`h-full w-full ${j.status === "completed" ? "" : "opacity-30 blur-md"}`} label={j.status === "completed" ? j.prompt : undefined} />
                  )}
                  <span className="ld-chip absolute left-3 top-3" data-tone={STATUS[j.status]?.tone}>
                    {j.status === "running" && <span className="ld-pulse" aria-hidden="true" />}
                    {STATUS[j.status]?.label ?? j.status}
                  </span>
                  {j.provider === "simulation" && <span className="ld-chip absolute right-3 top-3" data-tone="warn">Simulación</span>}
                </div>
                <div className="p-4">
                  <p className="eyebrow">
                    {KIND[j.kind] ?? j.kind} · {timeAgo(j.createdAt, now)}
                  </p>
                  {j.source && (
                    <p className="mt-1.5 text-xs text-[var(--ink-faint)] [overflow-wrap:anywhere]" data-job-source={j.source.kind}>
                      A partir de tu archivo: {j.source.name} · {j.source.summary}
                    </p>
                  )}
                  <p className="mt-1.5 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{j.prompt}</p>
                  {j.error && <p className="mt-1.5 text-sm text-[#ff9ad1]">{j.error}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
