"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import { announcePresenceAction, askHelpAction, giveConformityAction, removePresenceAction, reviewTempleAction, stampPassportAction } from "@/app/temple-actions";
import { LiquidDiamondButton, PlasmaInput, PlasmaSelect, PlasmaTextarea, useNotify } from "@/components/diamond";

const Problem = ({ state }: { state: ActionResult | null }) =>
  state && !state.ok ? (
    <p role="alert" className="text-sm text-[#ff9ad1]">
      {state.error}
    </p>
  ) : null;

type TempleOption = { slug: string; name: string; city: string };

/** «Estoy en…»: la Amante elige Templo y fechas. No hay más campos: no se anuncia a nadie más. */
export function PresenceForm({ temples, today, maxDays }: { temples: TempleOption[]; today: string; maxDays: number }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(announcePresenceAction, null);
  const notify = useNotify();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      notify({ title: "Presencia anunciada", body: "Ya sales en la ficha de ese Templo. La quitas cuando quieras." });
    }
  }, [state, notify]);
  return (
    <form ref={ref} action={action} className="grid gap-4 sm:grid-cols-2">
      <PlasmaSelect id="pf-temple" name="temple" label="En qué Templo" className="sm:col-span-2" defaultValue={temples[0]?.slug}>
        {temples.map((t) => (
          <option key={t.slug} value={t.slug}>
            {t.name} · {t.city}
          </option>
        ))}
      </PlasmaSelect>
      <PlasmaInput id="pf-from" name="startsOn" label="Desde" type="date" defaultValue={today} required />
      <PlasmaInput id="pf-to" name="endsOn" label="Hasta" type="date" min={today} required hint={`Como mucho ${maxDays} días.`} />
      <div className="grid gap-3 sm:col-span-2">
        <Problem state={state} />
        <LiquidDiamondButton type="submit" variant="primary" disabled={pending || temples.length === 0} className="justify-self-start">
          {pending ? "Anunciando…" : "Anunciar que estoy"}
        </LiquidDiamondButton>
      </div>
    </form>
  );
}

export function RemovePresenceButton({ presenceId, templeName }: { presenceId: string; templeName: string }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="ld-btn"
      data-variant="ghost"
      data-size="sm"
      disabled={pending}
      aria-label={`Quitar mi presencia en ${templeName}`}
      onClick={() =>
        start(async () => {
          const res = await removePresenceAction(presenceId);
          notify(res.ok ? { title: "Presencia quitada", body: templeName } : { title: "No se pudo quitar", body: res.error });
        })
      }
    >
      Quitar
    </button>
  );
}

/** El Amado sella su pasaporte con el código que le dicen en la recepción. */
export function StampForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(stampPassportAction.bind(null, slug), null);
  const notify = useNotify();
  useEffect(() => {
    if (state?.ok) notify({ title: "Pasaporte sellado", body: "Un sello más en tu pasaporte de Templos." });
  }, [state, notify]);
  return (
    <form action={action} className="grid gap-3 sm:max-w-sm">
      <PlasmaInput id={`st-${slug}`} name="code" label="Código de recepción" placeholder="Te lo dicen en la entrada" autoComplete="off" autoCapitalize="characters" maxLength={40} required />
      <Problem state={state} />
      <LiquidDiamondButton type="submit" variant="primary" disabled={pending} className="justify-self-start">
        {pending ? "Sellando…" : "Sellar mi pasaporte"}
      </LiquidDiamondButton>
    </form>
  );
}

const STARS = [5, 4, 3, 2, 1] as const;
const STAR_WORD: Record<number, string> = { 5: "5 · Excelente", 4: "4 · Bien", 3: "3 · Normal", 2: "2 · Flojo", 1: "1 · Mal" };

/** Reseña de un Templo: higiene, discreción y trato. Sin texto libre: nadie queda descrito. */
export function ReviewForm({ slug, mine }: { slug: string; mine: { hygiene: number; discretion: number; treatment: number } | null }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(reviewTempleAction.bind(null, slug), null);
  const notify = useNotify();
  useEffect(() => {
    if (state?.ok) notify({ title: "Reseña guardada", body: "Cuenta junto con las demás. Nadie ve la tuya." });
  }, [state, notify]);
  const field = (name: "hygiene" | "discretion" | "treatment", label: string) => (
    <PlasmaSelect id={`rv-${slug}-${name}`} name={name} label={label} defaultValue={String(mine?.[name] ?? 5)}>
      {STARS.map((n) => (
        <option key={n} value={n}>
          {STAR_WORD[n]}
        </option>
      ))}
    </PlasmaSelect>
  );
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-3" data-review-form={slug}>
      {field("hygiene", "Higiene")}
      {field("discretion", "Discreción")}
      {field("treatment", "Trato")}
      <div className="grid gap-3 sm:col-span-3">
        <Problem state={state} />
        <LiquidDiamondButton type="submit" variant="primary" size="sm" disabled={pending} className="justify-self-start">
          {pending ? "Guardando…" : mine ? "Cambiar mi reseña" : "Guardar mi reseña"}
        </LiquidDiamondButton>
      </div>
    </form>
  );
}

/**
 * Ayuda confidencial. Escribe a moderación y no deja nada en la pantalla: ni historial, ni aviso.
 * El mensaje de «enviado» se va al recargar.
 */
export function HelpForm({ temples }: { temples: TempleOption[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(askHelpAction, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="grid gap-4">
      <PlasmaTextarea id="hp-message" name="message" label="Qué pasa" placeholder="Con tus palabras. Basta una frase." maxLength={2000} rows={4} required />
      <PlasmaSelect id="hp-temple" name="temple" label="Tiene que ver con un Templo (opcional)" defaultValue="">
        <option value="">No, o prefiero no decirlo</option>
        {temples.map((t) => (
          <option key={t.slug} value={t.slug}>
            {t.name} · {t.city}
          </option>
        ))}
      </PlasmaSelect>
      <label className="ld-check text-sm">
        <input type="checkbox" name="urgent" />
        <span>Es urgente.</span>
      </label>
      <Problem state={state} />
      {state?.ok && (
        <p role="status" className="ld-chip" data-wrap data-tone="ok" data-help-sent>
          Enviado. Ha llegado a la bandeja de moderación y aquí no queda copia. Si hay peligro ahora mismo, llama al 112.
        </p>
      )}
      <LiquidDiamondButton type="submit" variant="primary" disabled={pending} className="justify-self-start">
        {pending ? "Enviando…" : "Pedir ayuda a moderación"}
      </LiquidDiamondButton>
    </form>
  );
}

const QUESTIONS = [
  ["asAgreed", "Fue como acordamos"],
  ["respectful", "Hubo respeto"],
  ["punctual", "Puntualidad"],
] as const;

/** Conformidad de un encuentro: tres respuestas de sí o no, una sola vez. La otra persona no las ve. */
export function ConformityForm({ encounterId, conversationId }: { encounterId: string; conversationId: string }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  const [answers, setAnswers] = useState<Record<string, boolean | undefined>>({});
  const ready = QUESTIONS.every(([key]) => answers[key] !== undefined);
  return (
    <div className="mt-3 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10" data-conformity="pending">
      <p className="eyebrow">Conformidad · solo la ves tú</p>
      <div className="mt-1 grid gap-x-4 sm:grid-cols-3">
        {QUESTIONS.map(([key, label]) => (
          <fieldset key={key}>
            <legend className="pt-2 text-sm font-semibold">{label}</legend>
            <div className="flex gap-5">
              {([true, false] as const).map((value) => (
                <label key={String(value)} className="ld-check text-sm">
                  <input type="radio" name={`${encounterId}-${key}`} checked={answers[key] === value} onChange={() => setAnswers((a) => ({ ...a, [key]: value }))} />
                  <span>{value ? "Sí" : "No"}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <LiquidDiamondButton
        type="button"
        size="sm"
        className="mt-2"
        disabled={pending || !ready}
        onClick={() =>
          start(async () => {
            const res = await giveConformityAction(encounterId, conversationId, { asAgreed: !!answers.asAgreed, respectful: !!answers.respectful, punctual: !!answers.punctual });
            notify(res.ok ? { title: "Conformidad guardada", body: "Cuenta en su puntuación de confianza, junto con las demás." } : { title: "No se pudo guardar", body: res.error });
          })
        }
      >
        Confirmar el encuentro
      </LiquidDiamondButton>
      <p className="mt-2 text-xs text-[var(--ink-faint)]">Se confirma una vez y no se cambia. La otra persona no ve tus respuestas.</p>
    </div>
  );
}
