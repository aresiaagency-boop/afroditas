"use client";

import { useActionState, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import { askMorganAction, payMorganShareAction, saveMorganSettingsAction, setMorganActiveAction } from "@/app/morgan-actions";
import { PlasmaInput, useNotify } from "@/components/diamond";

/** La Amante pregunta a Morgan. La respuesta es una propuesta y dice si viene de la simulación. */
export function AskMorgan() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<{ text: string; simulated: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ask = () =>
    start(async () => {
      setError(null);
      const res = await askMorganAction(question);
      if (res.ok) setAnswer({ text: res.output, simulated: res.simulated });
      else setError(res.error);
    });
  return (
    <div className="grid gap-3" data-morgan-ask>
      <PlasmaInput id="morgan-q" label="Pregunta a Morgan" hint="Por ejemplo: ¿qué plan me conviene publicar esta semana?" maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)} />
      <p>
        <button type="button" className="ld-btn" data-size="sm" disabled={pending || question.trim().length < 3} onClick={ask}>
          {pending ? "Morgan está calculando…" : "Preguntar"}
        </button>
      </p>
      {error && (
        <p role="alert" className="text-sm text-[#ff9ad1]">
          {error}
        </p>
      )}
      {answer && (
        <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10" role="status" data-morgan-answer={answer.simulated ? "simulation" : "openai"}>
          <p className="whitespace-pre-line text-sm [overflow-wrap:anywhere]">{answer.text}</p>
          <p className="mt-3 text-xs text-[var(--ink-faint)]">Morgan es una IA. Propone; no cambia precios ni mueve dinero. Lo fiscal, con tu gestoría.</p>
        </div>
      )}
    </div>
  );
}

export type SplitValues = { ceo: string; solo: string; team: string; collab: string; partner: string; company: string; cost: string; partnerLabel: string };

/** El reparto, en porcentajes. Solo lo escribe el Director General. */
export function SplitForm({ values }: { values: SplitValues }) {
  const notify = useNotify();
  const [v, setV] = useState(values);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await saveMorganSettingsAction(prev, form);
    if (res.ok) notify({ title: "Reparto guardado" });
    return res;
  }, null);
  const field = (key: keyof SplitValues, label: string, hint?: string) => (
    <PlasmaInput id={`split-${key}`} name={key} label={label} hint={hint} inputMode={key === "partnerLabel" ? "text" : "decimal"} value={v[key]} onChange={(e) => setV((d) => ({ ...d, [key]: e.target.value }))} required />
  );
  return (
    <form action={action} className="grid gap-3.5 sm:grid-cols-2" data-split-form>
      {field("cost", "Costes directos y de cobro (%)", "Estimación sobre el ingreso. Con la gestoría.")}
      {field("ceo", "Reserva del Director General (%)", "Sobre el neto de todo.")}
      {field("solo", "Amante que llega sola (%)", "Sobre el resto, de su gestión.")}
      {field("team", "Amante de un colaborador (%)")}
      {field("collab", "Su colaborador (%)")}
      {field("partner", "Socio (%)", "Sobre el resto.")}
      {field("partnerLabel", "Nombre del socio")}
      {field("company", "La sociedad (%)", "Sobre el resto.")}
      <div className="grid gap-3 sm:col-span-2">
        {state && !state.ok && (
          <p role="alert" className="text-sm text-[#ff9ad1]">
            {state.error}
          </p>
        )}
        <button type="submit" className="ld-btn justify-self-start" data-size="sm" disabled={pending}>
          {pending ? "Guardando…" : "Guardar reparto"}
        </button>
      </div>
    </form>
  );
}

export function MorganSwitch({ active }: { active: boolean }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="ld-btn"
      data-size="sm"
      data-variant={active ? "ghost" : undefined}
      disabled={pending}
      data-morgan-switch={active ? "on" : "off"}
      onClick={() =>
        start(async () => {
          const res = await setMorganActiveAction(!active);
          notify(res.ok ? { title: active ? "Morgan deja de repartir" : "Morgan reparte desde ahora" } : { title: "No se pudo", body: res.error });
        })
      }
    >
      {active ? "Dejar de repartir" : "Empezar a repartir"}
    </button>
  );
}

export function PayShare({ role, id, name }: { role: "amante" | "colaborador"; id: string; name: string }) {
  const notify = useNotify();
  const [reference, setReference] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
      <PlasmaInput id={`pay-${role}-${id}`} label={`Referencia del pago a ${name}`} maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
      <button
        type="button"
        className="ld-btn"
        data-size="sm"
        disabled={pending || reference.trim().length < 3}
        onClick={() =>
          start(async () => {
            const res = await payMorganShareAction(role, id, reference);
            notify(res.ok ? { title: "Pago apuntado" } : { title: "No se pudo", body: res.error });
          })
        }
      >
        Marcar pagado
      </button>
    </div>
  );
}
