"use client";

import { useActionState, useEffect, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import { answerRecommendation, markCommissionPaid, recommendPlan } from "@/app/commission-actions";
import { LiquidDiamondButton, PlasmaSelect, useNotify } from "@/components/diamond";

/** La Amante recomienda un paquete a un Amado con match. */
export function RecommendForm({ people, plans }: { people: Array<{ alias: string; displayName: string }>; plans: Array<{ id: string; label: string }> }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(recommendPlan, null);
  const notify = useNotify();
  useEffect(() => {
    if (state?.ok) notify({ title: "Recomendación enviada", body: "Ahora tiene que confirmar que fuiste tú." });
  }, [state, notify]);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <PlasmaSelect id="rf-to" name="to" label="A quién" defaultValue={people[0]?.alias}>
        {people.map((p) => (
          <option key={p.alias} value={p.alias}>
            {p.displayName}
          </option>
        ))}
      </PlasmaSelect>
      <PlasmaSelect id="rf-plan" name="plan" label="Qué paquete" defaultValue={plans[1]?.id ?? plans[0]?.id}>
        {plans.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </PlasmaSelect>
      {state && !state.ok && (
        <p role="alert" className="text-sm text-[#ff9ad1] sm:col-span-2">
          {state.error}
        </p>
      )}
      <LiquidDiamondButton type="submit" variant="primary" disabled={pending || people.length === 0} className="justify-self-start sm:col-span-2">
        {pending ? "Enviando…" : "Recomendar"}
      </LiquidDiamondButton>
    </form>
  );
}

/** El Amado dice si fue ella quien se lo recomendó. */
export function AnswerButtons({ referralId }: { referralId: string }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  const answer = (confirm: boolean) =>
    start(async () => {
      const res = await answerRecommendation(referralId, confirm);
      notify(res.ok ? { title: confirm ? "Confirmado" : "Descartada" } : { title: "No se pudo guardar", body: res.error });
    });
  return (
    <div className="ld-actions">
      <button type="button" className="ld-btn ld-plasma" data-variant="primary" data-size="sm" disabled={pending} onClick={() => answer(true)}>
        <span className="relative">Sí, fue ella</span>
      </button>
      <button type="button" className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending} onClick={() => answer(false)}>
        No fue ella
      </button>
    </div>
  );
}

/** Administración paga una comisión y apunta la referencia. */
export function PayCommissionButton({ commissionId, label }: { commissionId: string; label: string }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="ld-btn ld-plasma"
      data-variant="primary"
      data-size="sm"
      disabled={pending}
      onClick={() => {
        const reference = window.prompt(`Referencia del pago de ${label} (por ejemplo, la de la transferencia):`);
        if (!reference) return;
        start(async () => {
          const res = await markCommissionPaid(commissionId, reference);
          notify(res.ok ? { title: "Comisión pagada", body: label } : { title: "No se pudo pagar", body: res.error });
        });
      }}
    >
      <span className="relative">Marcar pagada</span>
    </button>
  );
}
