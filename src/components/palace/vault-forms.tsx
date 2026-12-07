"use client";

import { useActionState, useEffect, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import {
  answerCamera, answerEverything, askCamera, askEverything, closePiece, giftPiece, openPiece, revokeVaultConvention, signVaultConvention, stopCamera, withdrawPiece,
} from "@/app/palace-actions";
import { PlasmaSelect, useNotify } from "@/components/diamond";

type Person = { alias: string; displayName: string };

const Problem = ({ state }: { state: ActionResult | null }) =>
  state && !state.ok ? (
    <p role="alert" className="text-sm text-[#ff9ad1]">
      {state.error}
    </p>
  ) : null;

/** Botón que ejecuta una acción del palacio y avisa del resultado. `confirm` pregunta antes. */
function Act({ run, done, children, confirm, variant = "ghost", cls = "ld-btn" }: {
  run: () => Promise<ActionResult>; done: string; children: React.ReactNode; confirm?: string; variant?: "ghost" | "glass"; cls?: string;
}) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={cls}
      data-variant={cls === "ld-btn" && variant === "ghost" ? "ghost" : undefined}
      data-size={cls === "ld-btn" ? "sm" : undefined}
      disabled={pending}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const res = await run();
          notify(res.ok ? { title: done } : { title: "No se pudo", body: res.error });
        });
      }}
    >
      {children}
    </button>
  );
}

/* ── Convenio ───────────────────────────────────────────────── */
export function ConventionSign({ draft }: { draft: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(signVaultConvention, null);
  return (
    <form action={action} className="grid gap-3.5">
      <pre className="pal-card max-h-80 overflow-auto whitespace-pre-wrap p-4 font-sans text-sm leading-relaxed text-[var(--ink-soft)]" tabIndex={0} aria-label="Texto del convenio">
        {draft}
      </pre>
      <label className="ld-check text-sm">
        <input type="checkbox" name="read" required />
        <span>He leído el convenio entero.</span>
      </label>
      <label className="ld-check text-sm">
        <input type="checkbox" name="free" required />
        <span>Firmo porque quiero, y sé que puedo retirarlo cuando quiera.</span>
      </label>
      <Problem state={state} />
      <button type="submit" className="pal-key justify-self-start" disabled={pending}>
        {pending ? "Firmando…" : "Firmo el convenio"}
      </button>
    </form>
  );
}

export function ConventionRevoke() {
  return (
    <Act run={revokeVaultConvention} done="Convenio retirado" confirm="Retirar el convenio retira con él todas tus piezas y cierra los permisos de cámara. No se puede deshacer. ¿Retirarlo?">
      Retirar el convenio
    </Act>
  );
}

/* ── Cámara ─────────────────────────────────────────────────── */
export function AskCameraForm({ partners }: { partners: Person[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(askCamera, null);
  const notify = useNotify();
  useEffect(() => {
    if (state?.ok) notify({ title: "Petición enviada", body: "La cámara se enciende solo si ella lo concede." });
  }, [state, notify]);
  return (
    <form action={action} className="grid gap-3.5">
      <div className="grid gap-3.5 sm:grid-cols-2">
        <PlasmaSelect id="cam-to" name="to" label="Con quién">
          {partners.map((p) => (
            <option key={p.alias} value={p.alias}>
              {p.displayName}
            </option>
          ))}
        </PlasmaSelect>
        <PlasmaSelect id="cam-hours" name="hours" label="Durante" defaultValue="6">
          <option value="2">2 horas</option>
          <option value="6">6 horas</option>
          <option value="12">12 horas</option>
        </PlasmaSelect>
      </div>
      <label className="ld-check text-sm">
        <input type="checkbox" name="appear" required />
        <span>Acepto aparecer en lo que se grabe. La pieza será de ella, y yo podré retirarla cuando quiera.</span>
      </label>
      <Problem state={state} />
      <button type="submit" className="pal-key justify-self-start" disabled={pending}>
        {pending ? "Enviando…" : "Pedir la cámara"}
      </button>
    </form>
  );
}

export function PermitDecide({ id }: { id: string }) {
  return (
    <span className="ld-actions">
      <Act run={() => answerCamera(id, true)} done="Cámara concedida" cls="pal-key">
        Conceder
      </Act>
      <Act run={() => answerCamera(id, false)} done="Has dicho que no">
        Hoy no
      </Act>
    </span>
  );
}

export function PermitStop({ id }: { id: string }) {
  return (
    <Act run={() => stopCamera(id)} done="Permiso cerrado">
      Cerrar el permiso
    </Act>
  );
}

/* ── Bóveda ─────────────────────────────────────────────────── */
export function OpenPieceForm({ mediaId, audience }: { mediaId: string; audience: Person[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(openPiece.bind(null, mediaId), null);
  const notify = useNotify();
  useEffect(() => {
    if (state?.ok) notify({ title: "Pieza abierta", body: "Se cierra sola el día que has elegido." });
  }, [state, notify]);
  if (audience.length === 0) return <p className="text-sm text-[var(--ink-faint)]">Ahora mismo no tienes a nadie dentro del palacio a quien abrírsela.</p>;
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <PlasmaSelect id={`open-to-${mediaId}`} name="to" label="Abrir a">
        {audience.map((p) => (
          <option key={p.alias} value={p.alias}>
            {p.displayName}
          </option>
        ))}
      </PlasmaSelect>
      <PlasmaSelect id={`open-days-${mediaId}`} name="days" label="Durante" defaultValue="7">
        <option value="1">1 día</option>
        <option value="3">3 días</option>
        <option value="7">7 días</option>
        <option value="30">30 días</option>
      </PlasmaSelect>
      <button type="submit" className="pal-key" disabled={pending}>
        {pending ? "Abriendo…" : "Abrir"}
      </button>
      <div className="sm:col-span-3">
        <Problem state={state} />
      </div>
    </form>
  );
}

export function GrantButtons({ mediaId, alias, gifted }: { mediaId: string; alias: string; gifted: boolean }) {
  return (
    <span className="ld-actions">
      {!gifted && (
        <Act run={() => giftPiece(mediaId, alias)} done="Pieza regalada" confirm="Regalarla significa que tú se la das. Solo tú puedes hacerlo. ¿Regalarla?">
          Regalar
        </Act>
      )}
      <Act run={() => closePiece(mediaId, alias)} done="Acceso cerrado">
        Cerrar acceso
      </Act>
    </span>
  );
}

export function WithdrawPieceButton({ mediaId }: { mediaId: string }) {
  return (
    <Act run={() => withdrawPiece(mediaId)} done="Pieza retirada" confirm="Retirar la pieza la quita de la vista de todos y borra su archivo. No se puede deshacer. ¿Retirarla?">
      Retirar la pieza
    </Act>
  );
}

export function AskEverythingForm({ partners }: { partners: Person[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(askEverything, null);
  const notify = useNotify();
  useEffect(() => {
    if (state?.ok) notify({ title: "Se lo has pedido", body: "Solo ella puede regalarlo." });
  }, [state, notify]);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
      <PlasmaSelect id="all-to" name="to" label="Pedírselo a">
        {partners.map((p) => (
          <option key={p.alias} value={p.alias}>
            {p.displayName}
          </option>
        ))}
      </PlasmaSelect>
      <button type="submit" className="ld-btn" data-size="sm" disabled={pending}>
        {pending ? "Enviando…" : "Pedir una copia de lo nuestro"}
      </button>
      <div className="sm:col-span-2">
        <Problem state={state} />
      </div>
    </form>
  );
}

export function RequestDecide({ id }: { id: string }) {
  return (
    <span className="ld-actions">
      <Act run={() => answerEverything(id, true)} done="Se lo has regalado" cls="pal-key">
        Regalárselo
      </Act>
      <Act run={() => answerEverything(id, false)} done="Has preferido guardarlo">
        Esta vez no
      </Act>
    </span>
  );
}
