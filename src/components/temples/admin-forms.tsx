"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import {
  affiliateTempleAction, createEventAction, createTempleAction, deleteEventAction, handleHelpAction, setReceptionCodeAction, suspendTempleAction, updateTempleAction,
} from "@/app/temple-actions";
import { LiquidDiamondButton, PlasmaInput, PlasmaSelect, PlasmaTextarea, useNotify } from "@/components/diamond";
import { EVENT_RANK_LABEL, EVENT_RANKS } from "@/lib/temples/network";

const Problem = ({ state }: { state: ActionResult | null }) =>
  state && !state.ok ? (
    <p role="alert" className="text-sm text-[#ff9ad1]">
      {state.error}
    </p>
  ) : null;

export type TempleFormValues = { id: string; name: string; city: string; zone: string; description: string; hours: string; spaces: string[]; houseRules: string; contact: string };

/** Alta o edición de la ficha de un Templo. Sin `temple`, crea uno nuevo (nace pendiente). */
export function TempleForm({ temple }: { temple?: TempleFormValues }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(temple ? updateTempleAction.bind(null, temple.id) : createTempleAction, null);
  const notify = useNotify();
  const ref = useRef<HTMLFormElement>(null);
  const k = temple?.id ?? "nuevo";
  useEffect(() => {
    if (!state?.ok) return;
    notify({ title: temple ? "Ficha guardada" : "Templo dado de alta", body: temple ? undefined : "Nace pendiente: no aparece para nadie hasta que se afilia." });
    if (!temple) ref.current?.reset();
  }, [state, notify, temple]);
  return (
    <form ref={ref} action={action} className="grid gap-4 sm:grid-cols-2">
      <PlasmaInput id={`tf-name-${k}`} name="name" label="Nombre" defaultValue={temple?.name} maxLength={80} required />
      <PlasmaInput id={`tf-city-${k}`} name="city" label="Ciudad" defaultValue={temple?.city} maxLength={60} required />
      <PlasmaInput id={`tf-zone-${k}`} name="zone" label="Zona" defaultValue={temple?.zone} maxLength={80} />
      <PlasmaInput id={`tf-hours-${k}`} name="hours" label="Horario" defaultValue={temple?.hours} maxLength={200} placeholder="De jueves a domingo, de 19:00 a 03:00" />
      <PlasmaInput id={`tf-spaces-${k}`} name="spaces" label="Espacios, separados por comas" defaultValue={temple?.spaces.join(", ")} maxLength={400} className="sm:col-span-2" placeholder="Barra, Spa, Guardarropa" />
      <PlasmaTextarea id={`tf-desc-${k}`} name="description" label="Descripción del local" defaultValue={temple?.description} maxLength={1200} rows={3} className="sm:col-span-2" />
      <PlasmaTextarea id={`tf-rules-${k}`} name="houseRules" label="Normas de la casa" defaultValue={temple?.houseRules} maxLength={1200} rows={3} className="sm:col-span-2" />
      <PlasmaInput
        id={`tf-contact-${k}`}
        name="contact"
        label="Responsable (solo lo ve administración)"
        defaultValue={temple?.contact}
        maxLength={200}
        className="sm:col-span-2"
        hint="Quién responde por el local y cómo localizarle. Es quien acepta el código de afiliación."
      />
      <div className="grid gap-3 sm:col-span-2">
        <Problem state={state} />
        <LiquidDiamondButton type="submit" variant={temple ? "glass" : "primary"} size="sm" disabled={pending} className="justify-self-start">
          {pending ? "Guardando…" : temple ? "Guardar la ficha" : "Dar de alta el Templo"}
        </LiquidDiamondButton>
      </div>
    </form>
  );
}

/** Afiliar: Dirección declara que el responsable ha aceptado el código y que ha comprobado titular y licencia. */
export function AffiliateForm({ templeId, again }: { templeId: string; again: boolean }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(affiliateTempleAction.bind(null, templeId), null);
  const notify = useNotify();
  useEffect(() => {
    if (state?.ok) notify({ title: "Templo afiliado", body: "Su código aceptado queda guardado con su huella." });
  }, [state, notify]);
  return (
    <form action={action} className="grid gap-3">
      <label className="ld-check text-sm">
        <input type="checkbox" name="accepted" required />
        <span>El responsable ha leído el código de afiliación y lo acepta entero.</span>
      </label>
      <label className="ld-check text-sm">
        <input type="checkbox" name="checked" required />
        <span>He comprobado, fuera de esta pantalla, quién es el titular y que el local tiene licencia de actividad.</span>
      </label>
      <Problem state={state} />
      <LiquidDiamondButton type="submit" variant="primary" size="sm" disabled={pending} className="justify-self-start">
        {pending ? "Afiliando…" : again ? "Volver a afiliar" : "Afiliar"}
      </LiquidDiamondButton>
    </form>
  );
}

export function SuspendButton({ templeId, name }: { templeId: string; name: string }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="ld-btn"
      data-variant="ghost"
      data-size="sm"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Suspender ${name} lo quita de la red, con sus presencias y sus eventos. No se borra nada. ¿Suspender?`)) return;
        start(async () => {
          const res = await suspendTempleAction(templeId);
          notify(res.ok ? { title: "Templo suspendido", body: name } : { title: "No se pudo suspender", body: res.error });
        });
      }}
    >
      Suspender
    </button>
  );
}

export function ReceptionCodeForm({ templeId }: { templeId: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(setReceptionCodeAction.bind(null, templeId), null);
  const notify = useNotify();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      notify({ title: "Código de recepción cambiado", body: "El anterior ya no sella." });
    }
  }, [state, notify]);
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:max-w-sm">
      <PlasmaInput id={`rc-${templeId}`} name="code" label="Código nuevo" maxLength={40} autoComplete="off" hint="De 6 a 40 letras o números. Vacío: se genera uno." />
      <Problem state={state} />
      <LiquidDiamondButton type="submit" size="sm" disabled={pending} className="justify-self-start">
        {pending ? "Cambiando…" : "Cambiar el código"}
      </LiquidDiamondButton>
    </form>
  );
}

export function EventForm({ templeId, minDate }: { templeId: string; minDate: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createEventAction.bind(null, templeId), null);
  const notify = useNotify();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      notify({ title: "Evento creado" });
    }
  }, [state, notify]);
  return (
    <form ref={ref} action={action} className="grid gap-4 sm:grid-cols-2">
      <PlasmaInput id={`ev-title-${templeId}`} name="title" label="Título del evento" maxLength={120} required className="sm:col-span-2" />
      <PlasmaInput id={`ev-when-${templeId}`} name="startsAt" label="Cuándo" type="datetime-local" min={minDate} required />
      <PlasmaSelect id={`ev-rank-${templeId}`} name="minRank" label="Quién lo ve" defaultValue="2">
        {EVENT_RANKS.map((r) => (
          <option key={r} value={r}>
            {EVENT_RANK_LABEL[r]}
          </option>
        ))}
      </PlasmaSelect>
      <PlasmaTextarea id={`ev-desc-${templeId}`} name="description" label="Descripción (hostelería: música, barra, spa)" maxLength={800} rows={2} className="sm:col-span-2" />
      <div className="grid gap-3 sm:col-span-2">
        <Problem state={state} />
        <LiquidDiamondButton type="submit" size="sm" disabled={pending} className="justify-self-start">
          {pending ? "Creando…" : "Crear evento"}
        </LiquidDiamondButton>
      </div>
    </form>
  );
}

export function DeleteEventButton({ eventId, title }: { eventId: string; title: string }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="ld-btn"
      data-variant="ghost"
      data-size="sm"
      disabled={pending}
      aria-label={`Quitar el evento ${title}`}
      onClick={() =>
        start(async () => {
          const res = await deleteEventAction(eventId);
          notify(res.ok ? { title: "Evento quitado", body: title } : { title: "No se pudo quitar", body: res.error });
        })
      }
    >
      Quitar
    </button>
  );
}

/** Moderación cierra una petición de ayuda. */
export function HelpButtons({ requestId }: { requestId: string }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  const close = (outcome: "attended" | "dismissed") =>
    start(async () => {
      const res = await handleHelpAction(requestId, outcome);
      notify(res.ok ? { title: outcome === "attended" ? "Petición atendida" : "Petición descartada" } : { title: "No se pudo cerrar", body: res.error });
    });
  return (
    <div className="ld-actions">
      <button type="button" className="ld-btn ld-plasma" data-variant="primary" data-size="sm" disabled={pending} onClick={() => close("attended")}>
        <span className="relative">Atendida</span>
      </button>
      <button type="button" className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending} onClick={() => close("dismissed")}>
        Descartar
      </button>
    </div>
  );
}
