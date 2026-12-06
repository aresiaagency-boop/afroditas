"use client";

import { Sparkles } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { askCupid } from "@/app/redoor-actions";
import { LiquidDiamondButton, PlasmaTextarea } from "@/components/diamond";
import { CUPID_LEVELS, type CupidAdvice } from "@/lib/redside/cupid";
import { IntensityMeter } from "./meter";

/** Cupido: el Amado escribe su idea, marca la intensidad y recibe un enfoque y tres propuestas. Nada se envía solo. */
export function CupidPanel({ ultravip }: { ultravip: boolean }) {
  const [idea, setIdea] = useState("");
  const [level, setLevel] = useState(2);
  const [advice, setAdvice] = useState<CupidAdvice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const current = CUPID_LEVELS.find((l) => l.level === level) ?? CUPID_LEVELS[1]!;

  const ask = () =>
    start(async () => {
      setError(null);
      const res = await askCupid(idea, level);
      if (res.ok) setAdvice(res.advice);
      else {
        setAdvice(null);
        setError(res.error);
      }
    });

  return (
    <div className="grid gap-6">
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
      >
        <PlasmaTextarea
          id="cupid-idea"
          label="Tu idea"
          placeholder="Cuéntalo con tus palabras: qué te apetece, con qué ambiente, quién lleva el ritmo…"
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          maxLength={600}
          rows={4}
          required
        />

        <fieldset>
          <legend className="ld-label">Medidor de intensidad</legend>
          <div className="mt-2 grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Intensidad de la idea">
            {CUPID_LEVELS.map((l) => (
              <label key={l.level} className="ld-xp flex min-h-12 cursor-pointer flex-col items-center justify-center px-1 py-2 text-center" data-on={level === l.level}>
                <input type="radio" name="level" value={l.level} className="sr-only" checked={level === l.level} onChange={() => setLevel(l.level)} />
                <span className="data text-lg leading-none">{l.level}</span>
                <span className="mt-1 text-[0.7rem] leading-tight sm:text-xs">{l.name}</span>
              </label>
            ))}
          </div>
          <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--ink-soft)]" aria-live="polite">
            <IntensityMeter level={level} />
            <span>{current.hint}</span>
          </p>
          {level >= 4 && !ultravip && (
            <p className="mt-2 text-sm text-[var(--ink-faint)]">
              Los niveles 4 y 5 son prácticas de Redoor, la sección ULTRAVIP. Cupido puede orientarte, pero para proponerlas necesitas ese acceso.
            </p>
          )}
        </fieldset>

        {error && (
          <p role="alert" className="text-sm text-[#ff9ad1]">
            {error}
          </p>
        )}
        <LiquidDiamondButton type="submit" variant="primary" disabled={pending || idea.trim().length < 8} className="justify-self-start">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {pending ? "Cupido está pensando…" : "Pedir ideas a Cupido"}
        </LiquidDiamondButton>
      </form>

      {advice && (
        <section aria-labelledby="cupid-out" className="ld-xp grid gap-5 p-5 sm:p-6" style={{ animation: "ld-fold-in 0.45s var(--ease-liquid) both" }}>
          <div>
            <p className="eyebrow">Cupido · asistente de IA · propone, tú decides</p>
            <h2 id="cupid-out" className="display mt-2 text-3xl">
              Cómo enfocarla
            </h2>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--ink-faint)]">
              <IntensityMeter level={advice.level} />
            </p>
            <p className="mt-3 max-w-[62ch]">{advice.focus}</p>
          </div>

          {advice.ideas.length > 0 && (
            <div>
              <h3 className="eyebrow">Tres formas de llevarla a cabo</h3>
              <ul className="mt-2.5 grid gap-2.5">
                {advice.ideas.map((x) => (
                  <li key={x.id} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
                    <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <span className="display text-xl">{x.name}</span>
                      <span className="ld-chip">{x.source === "redside" ? "Las 33 Redside" : "Las 33 experiencias"}</span>
                    </p>
                    <p className="mt-1.5 text-sm text-[var(--ink-soft)]">{x.line}</p>
                    <p className="mt-1.5 text-xs text-[var(--ink-faint)]">{x.why}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {advice.locked && (
            <p className="rounded-2xl bg-white/5 p-4 text-sm ring-1 ring-white/10">
              Las prácticas de este nivel están en <strong>Redoor</strong>, la sección solo para ULTRAVIP. Sin ese acceso Cupido no las enseña.{" "}
              <Link href="/redoor" className="underline underline-offset-4">
                Ver qué es Redoor
              </Link>
            </p>
          )}

          <div>
            <h3 className="eyebrow">Preguntas para afinarla</h3>
            <ul className="mt-2 grid max-w-[62ch] gap-1.5 text-[var(--ink-soft)]">
              {advice.questions.map((qn) => (
                <li key={qn} className="flex gap-2.5">
                  <span aria-hidden="true" className="text-[#ff1493]">·</span>
                  <span>{qn}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="eyebrow">Borrador para abrir la conversación</h3>
            <p className="ld-story mt-2 max-w-[62ch] rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">{advice.draft}</p>
            <p className="mt-1.5 text-xs text-[var(--ink-faint)]">Es un borrador: cópialo, cámbialo y envíalo tú desde Mensajes. Cupido no escribe a nadie.</p>
          </div>

          <p className="rounded-2xl p-4 text-sm ring-1 ring-[#2bff9e]/40" style={{ background: "rgb(43 255 158 / 0.06)" }} data-cupid-agreement>
            <strong className="text-[#b6ffdc]">Acuerdo firmado.</strong> {advice.agreement}
          </p>

          <div className="flex flex-wrap gap-2.5">
            <Link href="/mensajes" className="ld-btn" data-size="sm">
              Ir a Mensajes
            </Link>
            {advice.level >= 3 && (
              <Link href="/redoor" className="ld-btn" data-size="sm">
                {ultravip ? "Proponerlo en Redoor" : "Ver Redoor"}
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
