"use client";

import { useTransition } from "react";
import { resolveReport, setUserStatus, verifyProfessional, type ActionResult } from "@/app/actions";
import { dismissPlanRequest, grantPlan } from "@/app/billing-actions";
import { getPlan, MEMBER_PLANS } from "@/lib/billing/plans";
import { useNotify } from "@/components/diamond";

function useAct() {
  const notify = useNotify();
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<ActionResult>, ok: string) =>
    start(async () => {
      const res = await fn();
      notify(res.ok ? { title: ok } : { title: "No se pudo completar", body: res.error });
    });
  return { pending, act };
}

export function ReportButtons({ id }: { id: string }) {
  const { pending, act } = useAct();
  return (
    <div className="flex flex-wrap gap-2">
      <button className="ld-btn ld-plasma" data-variant="primary" data-size="sm" disabled={pending} onClick={() => act(() => resolveReport(id, "actioned"), "Contenido retirado y caso cerrado")}>
        <span className="relative">Retirar</span>
      </button>
      <button className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending} onClick={() => act(() => resolveReport(id, "dismissed"), "Caso desestimado")}>
        Desestimar
      </button>
    </div>
  );
}

export function UserButtons({ id, status, canVerify, role, plan }: { id: string; status: string; canVerify: boolean; role: string; /** Paquete vigente, si lo tiene. */ plan: string | null }) {
  const { pending, act } = useAct();
  return (
    <div className="-mr-4 flex flex-wrap justify-end gap-2">
      {canVerify && (
        <button
          className="ld-btn"
          data-size="sm"
          disabled={pending}
          onClick={() => {
            if (window.confirm("¿Confirmas que has comprobado su edad e identidad con documentación, fuera de esta pantalla?")) act(() => verifyProfessional(id), "Perfil verificado");
          }}
        >
          Verificar
        </button>
      )}
      {role === "member" && (
        <select
          className="ld-btn"
          data-size="sm"
          aria-label="Paquete del Amado"
          disabled={pending}
          value={plan ?? ""}
          onChange={(e) => {
            const next = e.target.value || null;
            act(() => grantPlan(id, next), next ? `${getPlan(next)?.name ?? "Paquete"} activo durante 30 días` : "Paquete retirado");
          }}
        >
          <option value="">Sin paquete</option>
          {MEMBER_PLANS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      {role === "professional" && (
        <button className="ld-btn" data-size="sm" disabled={pending} onClick={() => act(() => grantPlan(id, plan ? null : "diosa-gestion"), plan ? "Cuota retirada" : "Diosa Gestión activa durante 30 días")}>
          {plan ? "Quitar cuota" : "Activar cuota"}
        </button>
      )}
      {status === "active" ? (
        <button className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending} onClick={() => act(() => setUserStatus(id, "suspended"), "Cuenta suspendida")}>
          Suspender
        </button>
      ) : (
        <button className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending} onClick={() => act(() => setUserStatus(id, "active"), "Cuenta reactivada")}>
          Reactivar
        </button>
      )}
    </div>
  );
}

export function PlanRequestButtons({ requestId, userId, plan }: { requestId: string; userId: string; plan: string }) {
  const { pending, act } = useAct();
  return (
    <div className="ld-actions">
      <button className="ld-btn ld-plasma" data-variant="primary" data-size="sm" disabled={pending} onClick={() => act(() => grantPlan(userId, plan), "Paquete activo durante 30 días")}>
        <span className="relative">Activar 30 días</span>
      </button>
      <button className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending} onClick={() => act(() => dismissPlanRequest(requestId), "Solicitud descartada")}>
        Descartar
      </button>
    </div>
  );
}
