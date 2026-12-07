"use client";

import { BookOpen, DoorOpen } from "lucide-react";
import { useState, useTransition } from "react";
import { toggleRedside } from "@/app/redoor-actions";
import { useNotify } from "@/components/diamond";
import { REDSIDE_KIND_NAME, redsideIndex, type RedsidePractice } from "@/lib/redside/catalog";
import { sceneFor } from "@/lib/redside/scenes";
import { IntensityMeter } from "./meter";

/**
 * Una fila por práctica. Cerrada: nombre, qué es y cuánto exige.
 * La puerta la marca («la deseo» para el Amado, «estoy dispuesta a hablarla» para la Amante); «Detalle» abre cómo se juega, de dónde viene y los cuidados.
 */
export function RedsidePicker({ practices, selected, asAmante }: { practices: RedsidePractice[]; selected: string[]; asAmante: boolean }) {
  return (
    <ul className="grid gap-2.5">
      {practices.map((p) => (
        <Row key={p.id} practice={p} initial={selected.includes(p.id)} asAmante={asAmante} />
      ))}
    </ul>
  );
}

function Row({ practice: p, initial, asAmante }: { practice: RedsidePractice; initial: boolean; asAmante: boolean }) {
  const notify = useNotify();
  const [on, setOn] = useState(initial);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const panelId = `rs-${p.id}`;
  const scene = sceneFor(p.id);

  const toggle = () => {
    const next = !on;
    setOn(next);
    start(async () => {
      const res = await toggleRedside(p.id, next);
      if (!res.ok) {
        setOn(!next);
        notify({ title: "No se guardó", body: res.error });
      }
    });
  };

  return (
    <li className="ld-xp" data-on={on}>
      <div className="flex items-center gap-2 p-3 sm:gap-4 sm:p-4">
        <span className="data hidden w-6 flex-none text-right text-sm text-[var(--ink-faint)] sm:block" aria-hidden="true">
          {String(p.n).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="display text-xl leading-tight [overflow-wrap:anywhere] sm:text-2xl">{p.name}</h3>
          <p className="mt-0.5 text-sm text-[var(--ink-soft)] [overflow-wrap:anywhere]">{p.line}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-faint)]">
            <span>{REDSIDE_KIND_NAME[p.kind]}</span>
            <IntensityMeter level={p.intensity} />
            <span title="Cuánto exige: intensidad, preparación y cuidado posterior. No es un precio.">
              Índice <span className="data">{redsideIndex(p)}</span>
            </span>
          </p>
        </div>
        <button type="button" className="ld-btn flex-none max-sm:w-[var(--ctl)] max-sm:px-0" data-variant="ghost" data-size="sm" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Detalle</span>
          <span className="sr-only sm:hidden">Detalle</span>
        </button>
        <button type="button" className="ld-xp-toggle" aria-pressed={on} disabled={pending} onClick={toggle} aria-label={`${asAmante ? "Dispuesta a hablar de" : "Deseo"} ${p.name}`}>
          <DoorOpen className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div id={panelId} className="grid gap-4 border-t border-white/10 px-4 pb-5 pt-4 sm:px-6" style={{ animation: "ld-fold-in 0.45s var(--ease-liquid) both" }}>
          {scene && (
            <div className="pal-card p-4" data-scene={p.id}>
              <p className="eyebrow">El guion de rol · {scene.persona}</p>
              <p className="display-italic mt-2 max-w-[58ch] text-xl leading-snug [text-wrap:pretty]">«{scene.opening}»</p>
              <p className="mt-3 max-w-[62ch] leading-relaxed text-[var(--ink-soft)]">{scene.script}</p>
            </div>
          )}
          <div>
            <p className="eyebrow">Cómo se juega</p>
            <p className="mt-2 max-w-[62ch] leading-relaxed">{p.play}</p>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10">
              <dt className="eyebrow">De dónde viene</dt>
              <dd className="mt-1.5 text-[var(--ink-soft)]">{p.root}</dd>
            </div>
            <div className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10">
              <dt className="eyebrow">Cuidados y límites</dt>
              <dd className="mt-1.5 text-[var(--ink-soft)]">{p.care}</dd>
            </div>
            {scene && (
              <div className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10 sm:col-span-2">
                <dt className="eyebrow">Si se rueda, con permiso de cámara</dt>
                <dd className="mt-1.5 text-[var(--ink-soft)]">{scene.shot}</dd>
              </div>
            )}
          </dl>
        </div>
      )}
    </li>
  );
}
