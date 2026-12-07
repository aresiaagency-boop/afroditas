"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import { addEncounterAction, saveEncounterNote } from "@/app/experience-actions";
import { LiquidDiamondButton, PlasmaInput, PlasmaSelect, PlasmaTextarea, useNotify } from "@/components/diamond";
import { ConformityForm } from "@/components/temples/temple-forms";

export type MemoryEntry = { id: string; title: string; happenedOn: string; experienceName: string | null; myNote: string; /** Quien mira ya dio su conformidad. */ confirmed: boolean };

/** Memoria de encuentros. La Amante crea el recuerdo; cada parte guarda su nota, que la otra no ve. */
export function Memory({
  conversationId,
  entries,
  canCreate,
  options,
  today,
}: {
  conversationId: string;
  entries: MemoryEntry[];
  canCreate: boolean;
  options: Array<{ id: string; name: string }>;
  today: string;
}) {
  return (
    <div className="grid gap-4">
      {entries.length === 0 ? (
        <p className="text-[var(--ink-soft)]">
          {canCreate
            ? "Todavía no hay ninguno. Después de veros, guarda aquí el primero."
            : "Todavía no hay ninguno. Ella los guarda después de veros; tú puedes añadir tu nota privada."}
        </p>
      ) : (
        <ol className="ld-stack">
          {entries.map((e) => (
            <Entry key={e.id} entry={e} conversationId={conversationId} />
          ))}
        </ol>
      )}
      {canCreate && <NewEntry conversationId={conversationId} options={options} today={today} />}
    </div>
  );
}

function Entry({ entry, conversationId }: { entry: MemoryEntry; conversationId: string }) {
  const notify = useNotify();
  const [note, setNote] = useState(entry.myNote);
  const [pending, start] = useTransition();
  const dirty = note.trim() !== entry.myNote.trim();
  const noteId = `nota-${entry.id}`;
  return (
    <li className="ld-xp p-3 sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h4 className="display text-xl">{entry.title}</h4>
        <time dateTime={entry.happenedOn} className="data text-sm text-[var(--ink-soft)]">
          {new Date(`${entry.happenedOn}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}
        </time>
      </div>
      {entry.experienceName && <p className="ld-chip mt-2">{entry.experienceName}</p>}
      <label htmlFor={noteId} className="eyebrow mt-3 block">
        Tu nota · solo la ves tú
      </label>
      <textarea
        id={noteId}
        value={note}
        maxLength={1200}
        rows={2}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Lo que quieres recordar la próxima vez"
        className="mt-1.5 block w-full resize-y rounded-2xl bg-white/5 px-3.5 py-2.5 text-sm ring-1 ring-white/15 placeholder:text-[var(--ink-faint)]"
      />
      {dirty && (
        <LiquidDiamondButton
          type="button"
          size="sm"
          className="mt-2"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await saveEncounterNote(entry.id, conversationId, note);
              notify(res.ok ? { title: "Nota guardada" } : { title: "Nota no guardada", body: res.error });
            })
          }
        >
          Guardar nota
        </LiquidDiamondButton>
      )}
      {entry.confirmed ? (
        <p className="mt-3" data-conformity="given">
          <span className="ld-chip" data-tone="ok">
            Has confirmado este encuentro
          </span>
        </p>
      ) : (
        <ConformityForm encounterId={entry.id} conversationId={conversationId} />
      )}
    </li>
  );
}

function NewEntry({ conversationId, options, today }: { conversationId: string; options: Array<{ id: string; name: string }>; today: string }) {
  const notify = useNotify();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(addEncounterAction.bind(null, conversationId), null);
  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      notify({ title: "Recuerdo guardado" });
    }
  }, [state, notify]);
  return (
    <form ref={formRef} action={action} className="grid gap-3 rounded-3xl bg-white/[0.03] p-3 ring-1 ring-white/10 sm:p-4">
      <p className="eyebrow">Guardar un recuerdo</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <PlasmaInput id="mem-title" name="title" label="Título" placeholder="Cena en la azotea" maxLength={120} required />
        <PlasmaInput id="mem-date" name="happenedOn" label="Fecha" type="date" defaultValue={today} max={today} required />
      </div>
      <PlasmaSelect id="mem-exp" name="experienceId" label="Experiencia (opcional)" defaultValue="">
        <option value="">Sin experiencia concreta</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </PlasmaSelect>
      <PlasmaTextarea id="mem-note" name="note" label="Tu nota · solo la ves tú" placeholder="Un detalle para la próxima vez" maxLength={1200} />
      {state && !state.ok && (
        <p role="alert" className="text-sm text-[#ff9ad1]">
          {state.error}
        </p>
      )}
      <LiquidDiamondButton type="submit" variant="primary" size="sm" disabled={pending} className="justify-self-start">
        {pending ? "Guardando…" : "Guardar recuerdo"}
      </LiquidDiamondButton>
    </form>
  );
}
