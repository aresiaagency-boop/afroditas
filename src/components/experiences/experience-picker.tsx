"use client";

import { BookOpen, Flame, ScrollText } from "lucide-react";
import { useState, useTransition } from "react";
import { loadExperienceDetail, toggleExperience } from "@/app/experience-actions";
import type { ExperienceDetail } from "@/lib/experiences/catalog";
import { useNotify } from "@/components/diamond";
import { FAMILY_NAME, INTENSITY_NAME, type ExperienceCard } from "@/lib/experiences/catalog";

/**
 * Una fila por experiencia. Cerrada: número, nombre y una línea.
 * El botón de llama la marca; «Relato» (Amado) o «Guía» (Amante) despliega su versión.
 */
export function ExperiencePicker({ cards, selected, voice }: { cards: ExperienceCard[]; selected: string[]; voice: "relato" | "guia" }) {
  return (
    <ul className="grid gap-2.5">
      {cards.map((c) => (
        <Row key={c.id} card={c} initial={selected.includes(c.id)} voice={voice} />
      ))}
    </ul>
  );
}

function Row({ card, initial, voice }: { card: ExperienceCard; initial: boolean; voice: "relato" | "guia" }) {
  const notify = useNotify();
  const [on, setOn] = useState(initial);
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<ExperienceDetail | null>(null);
  const [pending, start] = useTransition();
  const panelId = `xp-${card.id}`;

  const toggle = () => {
    const next = !on;
    setOn(next);
    start(async () => {
      const res = await toggleExperience(card.id, next);
      if (!res.ok) {
        setOn(!next);
        notify({ title: "No se guardó", body: res.error });
      }
    });
  };

  const expand = () => {
    const next = !open;
    setOpen(next);
    if (next && !detail) {
      start(async () => {
        const res = await loadExperienceDetail(card.id);
        if (res.ok) setDetail(res.detail);
        else {
          setOpen(false);
          notify({ title: "No se pudo abrir", body: res.error });
        }
      });
    }
  };

  const Icon = voice === "guia" ? ScrollText : BookOpen;
  return (
    <li className="ld-xp" data-on={on}>
      {/* En móvil el número se oculta y los botones se aprietan: el nombre necesita el ancho para no partirse. */}
      <div className="flex items-center gap-2 p-3 sm:gap-4 sm:p-4">
        <span className="data hidden w-6 flex-none text-right text-sm text-[var(--ink-faint)] sm:block" aria-hidden="true">
          {String(card.n).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="display text-xl leading-tight sm:text-2xl">{card.name}</h3>
          <p className="mt-0.5 text-sm text-[var(--ink-soft)]">{card.line}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-faint)]">
            <span>{FAMILY_NAME[card.family]}</span>
            <span>{card.span}</span>
            <span className="inline-flex items-center gap-1" aria-label={`Intensidad: ${INTENSITY_NAME[card.intensity]}`}>
              {[1, 2, 3].map((i) => (
                <span key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: i <= card.intensity ? "#ff2800" : "rgb(255 244 252 / 0.2)" }} aria-hidden="true" />
              ))}
              <span className="ml-1">{INTENSITY_NAME[card.intensity]}</span>
            </span>
          </p>
        </div>
        <button type="button" className="ld-btn flex-none max-sm:w-[var(--ctl)] max-sm:px-0" data-variant="ghost" data-size="sm" aria-expanded={open} aria-controls={panelId} onClick={expand}>
          <Icon className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">{voice === "guia" ? "Guía" : "Relato"}</span>
          <span className="sr-only sm:hidden">{voice === "guia" ? "Guía" : "Relato"}</span>
        </button>
        <button
          type="button"
          className="ld-xp-toggle"
          aria-pressed={on}
          disabled={pending}
          onClick={toggle}
          aria-label={`${voice === "guia" ? "Ofrezco" : "Deseo"} ${card.name}`}
        >
          <Flame className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div id={panelId} className="border-t border-white/10 px-4 pb-5 pt-4 sm:px-6" style={{ animation: "ld-fold-in 0.45s var(--ease-liquid) both" }}>
          {!detail ? (
            <p className="text-sm text-[var(--ink-soft)]" role="status">
              Abriendo…
            </p>
          ) : (
            <div className="grid gap-4">
              {detail.voice === "relato" ? (
                <div>
                  <p className="eyebrow">Relato para ti</p>
                  <p className="ld-story mt-2 max-w-[62ch] text-[1.05rem] leading-relaxed">{detail.story}</p>
                </div>
              ) : (
                <div>
                  <p className="eyebrow">Guía para ti</p>
                  <ol className="mt-2 grid max-w-[62ch] gap-2">
                    {detail.guide?.map((step, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="data mt-0.5 flex-none text-sm text-[#ff1493]">{i + 1}</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10">
                  <dt className="eyebrow">Raíz histórica</dt>
                  <dd className="mt-1.5 text-[var(--ink-soft)]">{detail.root}</dd>
                </div>
                <div className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10">
                  <dt className="eyebrow">Cuidado</dt>
                  <dd className="mt-1.5 text-[var(--ink-soft)]">{detail.care}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
