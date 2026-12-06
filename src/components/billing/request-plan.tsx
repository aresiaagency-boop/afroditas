"use client";

import { useTransition } from "react";
import { requestPlan } from "@/app/billing-actions";
import { useNotify } from "@/components/diamond";

/** Pedir un paquete. No cobra: avisa a la casa, que lo activa cuando confirma el pago. */
export function RequestPlanButton({ planId, planName, disabled }: { planId: string; planName: string; disabled?: boolean }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="ld-btn w-full"
      disabled={disabled || pending}
      onClick={() =>
        start(async () => {
          const res = await requestPlan(planId);
          notify(res.ok ? { title: "Solicitud enviada", body: `La casa te avisará cuando ${planName} esté activo.` } : { title: "No se pudo pedir", body: res.error });
        })
      }
    >
      {pending ? "Enviando…" : `Pedir ${planName}`}
    </button>
  );
}
