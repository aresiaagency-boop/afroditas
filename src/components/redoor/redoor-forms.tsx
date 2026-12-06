"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import { decideRedoor, enterRedoor, exitRedoor, proposeRedoor, revokeRedoor, signRedoor, withdrawRedoor } from "@/app/redoor-actions";
import { LiquidDiamondButton, PlasmaInput, PlasmaSelect, PlasmaTextarea, useNotify } from "@/components/diamond";
import { CUPID_LEVELS } from "@/lib/redside/cupid";
import { IntensityMeter } from "./meter";

const check = "mt-1 h-4 w-4 flex-none accent-[#ff1493]";
const Problem = ({ state }: { state: ActionResult | null }) =>
  state && !state.ok ? (
    <p role="alert" className="text-sm text-[#ff9ad1]">
      {state.error}
    </p>
  ) : null;

/** Entrada a Redoor: consentimiento propio, aparte del resto. */
export function EnterRedoorForm({ asAmante }: { asAmante: boolean }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(enterRedoor, null);
  return (
    <form action={action} className="grid gap-3.5">
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="adult" required className={check} />
        <span>Soy mayor de 18 años y quiero ver prácticas sexuales descritas sin rodeos.</span>
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="intimate" required className={check} />
        <span>
          Doy permiso para que AFRODITAS guarde las prácticas que marque y mis acuerdos. Son datos íntimos: los borro saliendo de Redoor cuando
          quiera.
        </span>
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="rules" required className={check} />
        <span>
          {asAmante
            ? "Entiendo que aquí yo dispongo: puedo aceptar una parte, cambiarla o decir que no, sin dar motivos. Y que nada vale sin acuerdo firmado por los dos."
            : "Entiendo que aquí yo propongo y ella dispone: puede aceptar una parte, cambiarla o decir que no. Y que nada vale sin acuerdo firmado por los dos."}
        </span>
      </label>
      <Problem state={state} />
      <LiquidDiamondButton type="submit" variant="primary" disabled={pending} className="justify-self-start">
        {pending ? "Abriendo…" : asAmante ? "Abrir mi Redoor" : "Cruzar la puerta"}
      </LiquidDiamondButton>
    </form>
  );
}

export function ExitRedoorButton() {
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
        if (!window.confirm("Salir de Redoor borra las prácticas que marcaste y cierra tus propuestas abiertas. Los acuerdos ya firmados se conservan. ¿Salir?")) return;
        start(async () => {
          const res = await exitRedoor();
          notify(res.ok ? { title: "Has salido de Redoor" } : { title: "No se pudo salir", body: res.error });
        });
      }}
    >
      Salir de Redoor y borrar mis elecciones
    </button>
  );
}

export type ProposePartner = { alias: string; displayName: string; shared: Array<{ id: string; name: string; intensity: number }> };

/** El Amado propone: a quién, qué prácticas de las que coinciden, con qué intensidad y con qué idea. */
export function ProposeForm({ partners }: { partners: ProposePartner[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(proposeRedoor, null);
  const [to, setTo] = useState(partners[0]?.alias ?? "");
  const [level, setLevel] = useState(3);
  const partner = partners.find((p) => p.alias === to);
  const notify = useNotify();
  useEffect(() => {
    if (state?.ok) notify({ title: "Propuesta enviada", body: "Ahora decide ella." });
  }, [state, notify]);

  return (
    <form action={action} className="grid gap-5">
      <PlasmaSelect id="rd-to" name="to" label="Para" value={to} onChange={(e) => setTo(e.target.value)}>
        {partners.map((p) => (
          <option key={p.alias} value={p.alias}>
            {p.displayName} · coincidís en {p.shared.length}
          </option>
        ))}
      </PlasmaSelect>

      <fieldset>
        <legend className="ld-label">Prácticas en las que coincidís (de 1 a 6)</legend>
        {partner && partner.shared.length > 0 ? (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {partner.shared.map((x) => (
              <li key={x.id}>
                <label className="ld-xp flex min-h-12 cursor-pointer items-center gap-3 px-3.5 py-2.5">
                  <input type="checkbox" name="practice" value={x.id} className="h-4 w-4 flex-none accent-[#ff1493]" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-tight">{x.name}</span>
                    <span className="mt-1 block text-xs text-[var(--ink-faint)]">
                      <IntensityMeter level={x.intensity} />
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-[var(--ink-soft)]">Todavía no coincidís en ninguna. Marca más prácticas arriba: solo se ve lo que elegís los dos.</p>
        )}
      </fieldset>

      <fieldset>
        <legend className="ld-label">Intensidad que propones</legend>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {CUPID_LEVELS.map((l) => (
            <label key={l.level} className="ld-xp flex min-h-12 cursor-pointer flex-col items-center justify-center px-1 py-2 text-center" data-on={level === l.level}>
              <input type="radio" name="intensity" value={l.level} className="sr-only" checked={level === l.level} onChange={() => setLevel(l.level)} />
              <span className="data text-lg leading-none">{l.level}</span>
              <span className="mt-1 text-[0.7rem] leading-tight sm:text-xs">{l.name}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <PlasmaTextarea id="rd-idea" name="idea" label="Tu idea (opcional)" placeholder="Cómo lo imaginas, qué te gustaría y dónde está tu límite." maxLength={800} rows={3} />

      <Problem state={state} />
      <LiquidDiamondButton type="submit" variant="primary" disabled={pending || !partner || partner.shared.length === 0} className="justify-self-start">
        {pending ? "Enviando…" : "Proponer"}
      </LiquidDiamondButton>
      <p className="text-xs text-[var(--ink-faint)]">Una propuesta abierta por Amante. Ella puede aceptar una parte, cambiarla o decir que no, sin dar motivos.</p>
    </form>
  );
}

export function WithdrawButton({ proposalId }: { proposalId: string }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="ld-btn"
      data-variant="ghost"
      data-size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await withdrawRedoor(proposalId);
          notify(res.ok ? { title: "Propuesta retirada" } : { title: "No se pudo retirar", body: res.error });
        })
      }
    >
      Retirar
    </button>
  );
}

/** La Amante dispone: elige qué acepta, pone sus límites y la palabra de seguridad; o dice que no. */
export function DecideForm({ proposalId, practices }: { proposalId: string; practices: Array<{ id: string; name: string; intensity: number }> }) {
  // Al aceptar, el servidor lleva directamente al acuerdo.
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(decideRedoor.bind(null, proposalId), null);

  return (
    <form action={action} className="grid gap-4">
      <fieldset>
        <legend className="ld-label">Marca solo lo que aceptas</legend>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {practices.map((x) => (
            <li key={x.id}>
              <label className="ld-xp flex min-h-12 cursor-pointer items-center gap-3 px-3.5 py-2.5">
                <input type="checkbox" name="practice" value={x.id} className="h-4 w-4 flex-none accent-[#ff1493]" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-tight">{x.name}</span>
                  <span className="mt-1 block text-xs text-[var(--ink-faint)]">
                    <IntensityMeter level={x.intensity} />
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <PlasmaTextarea id={`rd-limits-${proposalId}`} name="limits" label="Tus límites" placeholder="Lo que no entra, hasta dónde, y lo que necesitas antes y después." maxLength={400} rows={3} />
      <PlasmaInput
        id={`rd-safe-${proposalId}`}
        name="safeWord"
        label="Palabra de seguridad"
        placeholder="Una palabra que no saldría sola en el juego"
        hint="La diga quien la diga, todo se detiene en el acto."
        maxLength={30}
        autoComplete="off"
      />
      <Problem state={state} />
      <div className="flex flex-wrap gap-2.5">
        <LiquidDiamondButton type="submit" name="decision" value="accept" variant="primary" disabled={pending}>
          {pending ? "Guardando…" : "Aceptar lo marcado"}
        </LiquidDiamondButton>
        <LiquidDiamondButton type="submit" name="decision" value="decline" variant="ghost" disabled={pending} formNoValidate>
          No me interesa
        </LiquidDiamondButton>
      </div>
      <p className="text-xs text-[var(--ink-faint)]">Aceptar crea el acuerdo, todavía sin firmar. No vale hasta que lo firméis los dos, y cualquiera puede retirarlo después.</p>
    </form>
  );
}

export function SignForm({ agreementId }: { agreementId: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(signRedoor.bind(null, agreementId), null);
  return (
    <form action={action} className="grid gap-3.5">
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="read" required className={check} />
        <span>He leído el acuerdo entero y es lo que hemos hablado.</span>
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="free" required className={check} />
        <span>Firmo porque quiero. Sé que puedo decir que no en cualquier momento y retirar este acuerdo cuando quiera.</span>
      </label>
      <Problem state={state} />
      <LiquidDiamondButton type="submit" variant="primary" disabled={pending} className="justify-self-start">
        {pending ? "Firmando…" : "Firmo"}
      </LiquidDiamondButton>
    </form>
  );
}

export function RevokeButton({ agreementId }: { agreementId: string }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="ld-btn"
      data-size="sm"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("Retirar el acuerdo lo deja sin valor desde ahora, para los dos. No hace falta dar motivos. ¿Retirarlo?")) return;
        start(async () => {
          const res = await revokeRedoor(agreementId);
          notify(res.ok ? { title: "Acuerdo retirado" } : { title: "No se pudo retirar", body: res.error });
        });
      }}
    >
      Retirar mi acuerdo
    </button>
  );
}
