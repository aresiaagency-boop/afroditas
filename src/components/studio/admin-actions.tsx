"use client";

import { useTransition } from "react";
import { resolveReport, setUserStatus, verifyProfessional, type ActionResult } from "@/app/actions";
import { grantUltravip } from "@/app/redoor-actions";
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

export function UserButtons({ id, status, canVerify, ultravip }: { id: string; status: string; canVerify: boolean; /** `undefined` si la cuenta no es de un Amado. */ ultravip?: boolean }) {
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
      {ultravip !== undefined && (
        <button
          className="ld-btn"
          data-size="sm"
          disabled={pending}
          onClick={() => act(() => grantUltravip(id, ultravip ? null : 30), ultravip ? "Acceso ULTRAVIP retirado" : "ULTRAVIP durante 30 días")}
        >
          {ultravip ? "Quitar ULTRAVIP" : "ULTRAVIP 30 días"}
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
