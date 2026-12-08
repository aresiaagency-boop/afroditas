"use client";

import { useActionState, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import { activateCampaignAction, moveCampaignAction, rejectCampaignAction, requestCampaignAction, saveAdInterestsAction } from "@/app/ads-actions";
import { PlasmaInput, PlasmaSelect, PlasmaTextarea, useNotify } from "@/components/diamond";

type Option = { id: string; name: string };

/** Lo que rellena una empresa para pedir una campaña. Si el servidor rechaza algo, lo escrito no se pierde. */
export function CampaignRequestForm({ categories }: { categories: Option[] }) {
  const [v, setV] = useState({ advertiser: "", contact: "", category: categories[0]?.id ?? "", headline: "", body: "", cta: "Ver más", url: "https://" });
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(requestCampaignAction, null);
  const set = (key: keyof typeof v) => (e: { target: { value: string } }) => setV((d) => ({ ...d, [key]: e.target.value }));

  if (state?.ok) {
    return (
      <p role="status" className="ld-chip" data-wrap data-tone="ok" data-ad-request="sent">
        Solicitud recibida. Dirección la revisa y te contesta en el contacto que has dejado. No se enseña nada hasta entonces.
      </p>
    );
  }
  return (
    <form action={action} className="grid gap-3.5 sm:grid-cols-2" data-ad-request="form">
      <PlasmaInput id="ad-advertiser" name="advertiser" label="Empresa o marca" maxLength={120} value={v.advertiser} onChange={set("advertiser")} required />
      <PlasmaInput id="ad-contact" name="contact" label="Correo o teléfono de contacto" hint="Solo lo lee Dirección." maxLength={200} value={v.contact} onChange={set("contact")} required />
      <PlasmaSelect className="sm:col-span-2" id="ad-category" name="category" label="Qué anuncias" value={v.category} onChange={set("category")}>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </PlasmaSelect>
      <PlasmaInput className="sm:col-span-2" id="ad-headline" name="headline" label="Titular" hint="Hasta 70 letras." maxLength={70} value={v.headline} onChange={set("headline")} required />
      <PlasmaTextarea className="sm:col-span-2" id="ad-body" name="body" label="Texto" rows={3} maxLength={180} value={v.body} onChange={set("body")} required />
      <PlasmaInput id="ad-cta" name="cta" label="Texto del botón" maxLength={24} value={v.cta} onChange={set("cta")} required />
      <PlasmaInput id="ad-url" name="url" type="url" label="Enlace (https)" maxLength={300} value={v.url} onChange={set("url")} required />
      {/* Campo trampa para robots: fuera de la vista y del teclado. */}
      <input type="text" name="web" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <div className="grid gap-3 sm:col-span-2">
        {state && !state.ok && (
          <p role="alert" className="text-sm text-[#ff9ad1]">
            {state.error}
          </p>
        )}
        <button type="submit" className="ld-btn ld-plasma justify-self-start" data-variant="primary" disabled={pending}>
          <span className="relative">{pending ? "Enviando…" : "Pedir la campaña"}</span>
        </button>
      </div>
    </form>
  );
}

/** Los intereses que un Amado marca para la publicidad. Vacío es una respuesta válida. */
export function AdInterestsForm({ options, selected, max }: { options: Option[]; selected: string[]; max: number }) {
  const notify = useNotify();
  const [picked, setPicked] = useState<string[]>(selected);
  const [pending, start] = useTransition();
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < max ? [...p, id] : p));
  const save = (next: string[]) =>
    start(async () => {
      const res = await saveAdInterestsAction(next);
      if (res.ok) setPicked(next);
      notify(res.ok ? { title: next.length ? "Intereses guardados" : "Sin intereses marcados", body: next.length ? "Se usan solo para elegir anuncios." : "La publicidad te saldrá por turno, sin elegirse para ti." } : { title: "No se pudo guardar", body: res.error });
    });
  return (
    <div className="grid gap-3" data-ad-interests>
      <ul className="grid gap-x-4 sm:grid-cols-2">
        {options.map((o) => {
          const on = picked.includes(o.id);
          return (
            <li key={o.id}>
              <label className="flex min-h-[var(--ctl)] cursor-pointer items-center gap-3">
                <input type="checkbox" className="h-5 w-5 flex-none accent-[#ff1493]" checked={on} disabled={pending || (!on && picked.length >= max)} onChange={() => toggle(o.id)} />
                <span>{o.name}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-[var(--ink-faint)]">
        {picked.length} de {max}.
      </p>
      <div className="ld-actions">
        <button type="button" className="ld-btn" data-size="sm" disabled={pending} onClick={() => save(picked)}>
          {pending ? "Guardando…" : "Guardar intereses"}
        </button>
        <button type="button" className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending || picked.length === 0} onClick={() => save([])}>
          Quitar todos
        </button>
      </div>
    </div>
  );
}

/** Dirección decide una solicitud: la activa con sus condiciones o la rechaza con una frase. */
export function CampaignReview({ id }: { id: string }) {
  const notify = useNotify();
  const [terms, setTerms] = useState({ priceEuros: "", days: "30", cap: "" });
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const set = (key: keyof typeof terms) => (e: { target: { value: string } }) => setTerms((d) => ({ ...d, [key]: e.target.value }));
  const run = (work: () => Promise<ActionResult>, done: string) =>
    start(async () => {
      const res = await work();
      notify(res.ok ? { title: done } : { title: "No se pudo", body: res.error });
    });
  return (
    <div className="mt-3 grid gap-3" data-ad-review={id}>
      <div className="grid gap-3 sm:grid-cols-3">
        <PlasmaInput id={`ad-price-${id}`} label="Precio acordado (€, sin IVA)" inputMode="decimal" value={terms.priceEuros} onChange={set("priceEuros")} />
        <PlasmaInput id={`ad-days-${id}`} label="Días" inputMode="numeric" value={terms.days} onChange={set("days")} />
        <PlasmaInput id={`ad-cap-${id}`} label="Tope de impresiones" hint="Vacío: sin tope." inputMode="numeric" value={terms.cap} onChange={set("cap")} />
      </div>
      <p>
        <button type="button" className="ld-btn" data-size="sm" disabled={pending || terms.priceEuros.trim() === ""} onClick={() => run(() => activateCampaignAction(id, terms), "Campaña activa")}>
          Activar ahora
        </button>
      </p>
      <PlasmaInput id={`ad-note-${id}`} label="Si no se admite, por qué" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      <p>
        <button type="button" className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending || note.trim().length < 4} onClick={() => run(() => rejectCampaignAction(id, note), "Solicitud rechazada")}>
          Rechazar
        </button>
      </p>
    </div>
  );
}

/** Parar, reanudar o terminar una campaña revisada. */
export function CampaignControls({ id, status }: { id: string; status: "active" | "paused" }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  const move = (to: "paused" | "active" | "ended", done: string) =>
    start(async () => {
      const res = await moveCampaignAction(id, to);
      notify(res.ok ? { title: done } : { title: "No se pudo", body: res.error });
    });
  return (
    <p className="ld-actions mt-3" data-ad-controls={id}>
      {status === "active" ? (
        <button type="button" className="ld-btn" data-size="sm" disabled={pending} onClick={() => move("paused", "Campaña en pausa")}>
          Pausar
        </button>
      ) : (
        <button type="button" className="ld-btn" data-size="sm" disabled={pending} onClick={() => move("active", "Campaña reanudada")}>
          Reanudar
        </button>
      )}
      <button type="button" className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending} onClick={() => move("ended", "Campaña terminada")}>
        Terminar
      </button>
    </p>
  );
}
