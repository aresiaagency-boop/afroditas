"use client";

import { useTransition } from "react";
import { moderateRedMedia, renameRedMedia } from "@/app/palace-actions";
import { useNotify } from "@/components/diamond";

/** Lo que Dirección puede hacer con una pieza de La Bóveda Roja: cambiarle el título, ocultarla, devolverla o borrarla. */
export function RedMediaButtons({ id, title, status }: { id: string; title: string; status: "active" | "hidden" | "withdrawn" }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  const run = (job: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) =>
    start(async () => {
      const res = await job();
      notify(res.ok ? { title: done, body: title } : { title: "No se pudo", body: res.error });
    });
  return (
    <span className="ld-actions">
      {status !== "withdrawn" && (
        <button
          type="button"
          className="ld-btn"
          data-variant="ghost"
          data-size="sm"
          disabled={pending}
          onClick={() => {
            const next = window.prompt("Título nuevo de la pieza:", title);
            if (!next || next === title) return;
            const form = new FormData();
            form.set("title", next);
            run(() => renameRedMedia(id, null, form), "Título cambiado");
          }}
        >
          Editar título
        </button>
      )}
      {status === "active" && (
        <button
          type="button"
          className="ld-btn"
          data-variant="ghost"
          data-size="sm"
          disabled={pending}
          onClick={() => {
            const reason = window.prompt("Motivo para ocultarla (ella lo va a leer):");
            if (!reason) return;
            run(() => moderateRedMedia(id, "hide", reason), "Pieza oculta");
          }}
        >
          Ocultar
        </button>
      )}
      {status === "hidden" && (
        <button type="button" className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending} onClick={() => run(() => moderateRedMedia(id, "restore", ""), "Pieza restaurada")}>
          Restaurar
        </button>
      )}
      <button
        type="button"
        className="ld-btn"
        data-variant="ghost"
        data-size="sm"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(`Borrar «${title}» para siempre. No se puede deshacer. ¿Borrarla?`)) return;
          run(() => moderateRedMedia(id, "delete", "Borrada por dirección."), "Pieza borrada");
        }}
      >
        Borrar
      </button>
    </span>
  );
}
