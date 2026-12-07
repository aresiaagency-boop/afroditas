import Link from "next/link";
import { DiamondAvatar, Fold, ShineTitle, type ShineTone } from "@/components/diamond";
import { PLANS } from "@/lib/billing/plans";
import type { TempleEvent, TemplePresence } from "@/lib/repos/temples";
import { fmtEvent, fmtPresence } from "@/lib/temples/format";
import { AFFILIATION_CLAUSES, EVENT_RANK_LABEL, NETWORK_BY_PLAN } from "@/lib/temples/network";

export const NO_PRICE = "AFRODITAS no pone precio, no reserva y no cobra encuentros. Un Templo cobra su hostelería; lo demás lo habláis dos adultos.";

/** Quién ha anunciado que está. Foto y nombre son un solo enlace al perfil. */
export function PresenceList({ presence }: { presence: TemplePresence[] }) {
  if (presence.length === 0) return <p className="text-[var(--ink-soft)]">Ahora mismo ninguna Amante ha anunciado que está aquí.</p>;
  return (
    <ul className="ld-stack" data-presence-list>
      {presence.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10" data-presence={p.alias}>
          <Link href={`/perfil/${p.alias}`} className="group flex min-w-0 items-center gap-3">
            <DiamondAvatar seed={p.alias} name={p.displayName} size={44} ring="none" />
            <span className="min-w-0 font-semibold leading-snug underline-offset-4 [overflow-wrap:anywhere] group-hover:underline">{p.displayName}</span>
          </Link>
          <span className="ld-chip" data-tone={p.here ? "ok" : undefined}>
            {fmtPresence(p)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function EventList({ events }: { events: TempleEvent[] }) {
  if (events.length === 0) return <p className="text-[var(--ink-soft)]">No hay eventos anunciados para tu paquete en los próximos días.</p>;
  return (
    <ul className="ld-stack" data-event-list>
      {events.map((e) => (
        <li key={e.id} className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10" data-event-rank={e.minRank}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="font-semibold [overflow-wrap:anywhere]">{e.title}</p>
            <time dateTime={e.startsAt} className="data text-sm text-[var(--ink-soft)]">
              {fmtEvent(e.startsAt)}
            </time>
          </div>
          {e.description && <p className="mt-1.5 text-sm text-[var(--ink-soft)] [overflow-wrap:anywhere]">{e.description}</p>}
          <p className="mt-2">
            <span className="ld-chip">{EVENT_RANK_LABEL[e.minRank]}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Resumen del código de afiliación: lo que todo Templo acepta para estar en la red. */
export function AffiliationSummary() {
  return (
    <ol className="grid max-w-[66ch] gap-2 text-[var(--ink-soft)]">
      {AFFILIATION_CLAUSES.map((c, i) => (
        <li key={c} className="flex gap-2.5">
          <span className="data flex-none text-[var(--ink-faint)]" aria-hidden="true">
            {i + 1}
          </span>
          <span>{c}</span>
        </li>
      ))}
    </ol>
  );
}

/** Puerta cerrada: quien no ve la red no ve ningún Templo, solo qué es y cómo se entra. */
export function TemplesClosed({ tone, planName }: { tone: ShineTone; planName: string | null }) {
  return (
    <div className="mx-auto max-w-3xl" data-temples="closed">
      <p className="eyebrow">Desde el paquete Ultra</p>
      <ShineTitle tone={tone} className="mt-3 text-4xl leading-[1.04] sm:text-5xl">
        Templos de Placer
      </ShineTitle>
      <p className="mt-4 max-w-xl text-[var(--ink-soft)]">
        Un Templo es un espacio afiliado a AFRODITAS: un local comprobado que pone el sitio, la hostelería y la seguridad. Cada Amante es
        independiente y decide si está, cuándo y con quién. En la red ves las fichas, los horarios, quién ha anunciado que está y los eventos de cada casa.
      </p>
      <p className="ld-chip mt-6" data-wrap data-tone="warn" role="status">
        {planName ? `Con ${planName} la red de Templos está cerrada. Se abre con el paquete Ultra o superior.` : "La red de Templos se abre con el paquete Ultra o superior. Ahora mismo no tienes ningún paquete activo."}
      </p>
      <p className="mt-4 max-w-xl text-sm text-[var(--ink-faint)]">{NO_PRICE}</p>
      <div className="mt-8 grid gap-3">
        <Fold open tone="lilac" title="Qué abre cada paquete en la red" hint="De Oro a El Portal Rojo">
          <ul className="grid max-w-[66ch] gap-2.5">
            {NETWORK_BY_PLAN.map(([id, text]) => (
              <li key={id}>
                <strong>{PLANS[id].name}.</strong> <span className="text-[var(--ink-soft)]">{text}</span>
              </li>
            ))}
          </ul>
        </Fold>
        <Fold tone="lilac" shine="safe" title="Lo que todo Templo acepta" hint="El código de afiliación, en ocho frases">
          <AffiliationSummary />
        </Fold>
      </div>
      <p className="ld-actions mt-6">
        <Link href="/membresias" className="ld-btn ld-plasma" data-variant="primary" data-size="sm">
          <span className="relative">Ver los paquetes</span>
        </Link>
        <Link href="/llamas" className="ld-btn" data-size="sm">
          Volver a Llamas
        </Link>
      </p>
    </div>
  );
}
