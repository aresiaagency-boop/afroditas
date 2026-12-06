"use client";

import Link from "next/link";
import { useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createAppointment, respondRequest, setAppointmentStatus, setAvailableNow, type ActionResult } from "@/app/actions";
import {
  DiamondAvatar,
  Fold,
  GlassModal,
  LiquidDiamondButton,
  PlasmaInput,
  PlasmaToggle,
  useNotify,
} from "@/components/diamond";
import type { LiveSnapshot } from "@/lib/repos/studio";
import { formatMoney, timeAgo } from "@/lib/types";

const POLL_MS = 4000;
const SOURCE_LABEL: Record<string, string> = { subscription: "Suscripciones", tip: "Propinas", content: "Contenido", appointment: "Citas registradas" };
const STATUS_LABEL: Record<string, string> = { pending: "Por confirmar", confirmed: "Confirmada" };

const dayFmt = new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" });

function EarningsChart({ daily }: { daily: LiveSnapshot["earnings"]["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...daily.map((d) => d.cents), 1);
  const W = 560;
  const H = 150;
  const slot = W / daily.length;
  const bar = Math.min(24, slot - 2);
  const active = hover !== null ? daily[hover] : undefined;
  const label = (iso: string) => dayFmt.format(new Date(`${iso}T12:00:00`));

  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="eyebrow">Ingresos por día · últimos 14 días</span>
        <span className="data text-sm text-[var(--ink-soft)]" aria-live="polite">
          {active ? `${label(active.day)} · ${formatMoney(active.cents)}` : `Máximo ${formatMoney(max)}`}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H + 22}`} className="mt-3 w-full" role="img" aria-label={`Ingresos diarios de los últimos 14 días. Máximo ${formatMoney(max)}.`} onMouseLeave={() => setHover(null)}>
        <line x1="0" x2={W} y1={H} y2={H} stroke="rgb(255 244 252 / 0.22)" strokeWidth="1" />
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="rgb(255 244 252 / 0.09)" strokeWidth="1" />
        {daily.map((d, i) => {
          const h = Math.max(d.cents > 0 ? 3 : 0, (d.cents / max) * (H - 8));
          const x = i * slot + (slot - bar) / 2;
          const r = Math.min(4, h);
          return (
            <g key={d.day}>
              {h > 0 && (
                <path
                  d={`M${x} ${H} V${H - h + r} Q${x} ${H - h} ${x + r} ${H - h} H${x + bar - r} Q${x + bar} ${H - h} ${x + bar} ${H - h + r} V${H} Z`}
                  fill="#FF1493"
                  opacity={hover === null || hover === i ? 1 : 0.45}
                />
              )}
              {/* Zona de contacto mayor que la marca */}
              <rect x={i * slot} y="0" width={slot} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${label(d.day)}: ${formatMoney(d.cents)}`} />
              {(i === 0 || i === daily.length - 1 || i === Math.floor(daily.length / 2)) && (
                <text x={i * slot + slot / 2} y={H + 16} textAnchor={i === 0 ? "start" : i === daily.length - 1 ? "end" : "middle"} dx={i === 0 ? -slot / 2 + 2 : i === daily.length - 1 ? slot / 2 - 2 : 0} fill="rgb(255 244 252 / 0.6)" fontSize="11" fontFamily="var(--font-mono)">
                  {label(d.day)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <details className="mt-2 text-sm text-[var(--ink-soft)]">
        <summary className="cursor-pointer py-3">Ver como tabla</summary>
        <table className="data w-full text-left text-sm">
          <thead>
            <tr>
              <th scope="col" className="py-1 font-medium">Día</th>
              <th scope="col" className="py-1 text-right font-medium">Ingresos</th>
            </tr>
          </thead>
          <tbody>
            {daily.map((d) => (
              <tr key={d.day} className="border-t border-white/10">
                <td className="py-1">{label(d.day)}</td>
                <td className="py-1 text-right">{formatMoney(d.cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

export function MissionControl({ initial, availableNow, simulation }: { initial: LiveSnapshot; availableNow: boolean; simulation: boolean }) {
  const notify = useNotify();
  const [snap, setSnap] = useState(initial);
  const [online, setOnline] = useState(true);
  const [available, setAvailable] = useState(availableNow);
  const [apptOpen, setApptOpen] = useState(false);
  const [pending, start] = useTransition();
  const lastUnread = useRef(initial.messages.unread);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/studio/live", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as LiveSnapshot;
      if (next.messages.unread > lastUnread.current) {
        const t = next.messages.threads.find((x) => x.unread > 0);
        notify({ title: t ? `Mensaje nuevo de ${t.name}` : "Mensaje nuevo", body: t?.body });
      }
      lastUnread.current = next.messages.unread;
      setSnap(next);
      setOnline(true);
    } catch {
      setOnline(false);
    }
  }, [notify]);

  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [refresh]);

  const [apptState, apptAction, apptPending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await createAppointment(prev, form);
    if (res.ok) {
      setApptOpen(false);
      notify({ title: "Cita añadida a tu agenda" });
      void refresh();
    }
    return res;
  }, null);

  const act = (fn: () => Promise<ActionResult>, okTitle: string) =>
    start(async () => {
      const res = await fn();
      if (res.ok) notify({ title: okTitle });
      else notify({ title: "No se pudo completar", body: res.error });
      await refresh();
    });

  const now = Date.parse(snap.at);
  const e = snap.earnings;
  const sourceMax = Math.max(...e.bySource.map((s) => s.cents), 1);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="ld-chip" data-tone={online ? "live" : "warn"} role="status">
          <span className="ld-pulse" aria-hidden="true" />
          {online ? `En vivo · actualizado ${timeFmt.format(new Date(snap.at))}` : "Sin conexión: reintentando"}
        </p>
        <div className="w-full sm:w-auto sm:min-w-[17rem]">
          <PlasmaToggle
            label="Disponible ahora"
            description="Actívalo y sales arriba en Explorar, marcada como disponible."
            checked={available}
            disabled={pending}
            onChange={(next) => {
              setAvailable(next);
              act(() => setAvailableNow(next), next ? "Apareces como disponible" : "Ya no apareces como disponible");
            }}
          />
        </div>
      </div>

      {/* Cada sección es una línea que respira; se despliega solo lo que quieres mirar. */}
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="ld-stack">
          <Fold
            open
            tone={snap.messages.unread ? "ferrari" : "pink"}
            title="Mensajes"
            hint={snap.messages.unread ? `${snap.messages.unread} sin leer` : "Todo leído"}
            value={snap.messages.unread || snap.messages.threads.length}
          >
          {snap.messages.threads.length === 0 ? (
            <p className="py-6 text-sm text-[var(--ink-soft)]">Nadie te ha escrito todavía. Cuando llegue un mensaje, lo verás aquí.</p>
          ) : (
            <ul className="mt-3 grid gap-2">
              {snap.messages.threads.map((t) => (
                <li key={t.id}>
                  <Link href={`/mensajes/${t.id}`} className="-mx-2 flex items-center gap-3 rounded-2xl p-2 hover:bg-white/5">
                    <DiamondAvatar seed={t.alias} name={t.name} size={40} ring={t.unread ? "plasma" : "none"} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={`min-w-0 [overflow-wrap:anywhere] ${t.unread ? "font-bold" : "font-semibold"}`}>{t.name}</span>
                        <span className="flex-none text-xs text-[var(--ink-faint)]">{timeAgo(t.at, now)}</span>
                      </span>
                      <span className="block truncate text-sm text-[var(--ink-soft)]" data-excerpt>{t.body}</span>
                    </span>
                    {t.unread > 0 && <span className="data grid h-5 min-w-5 place-items-center rounded-full bg-[#ff2800] px-1 text-[0.65rem] font-bold text-white">{t.unread}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
            <Link href="/mensajes" className="ld-btn -ml-4 mt-3" data-variant="ghost" data-size="sm">Abrir bandeja</Link>
          </Fold>

          <Fold
            tone={snap.flames.pending ? "ferrari" : "lilac"}
            title="Llamas"
            hint={snap.flames.pending ? "Amados que esperan tu respuesta" : "Nadie espera respuesta"}
            value={snap.flames.pending}
          >
            <p className="text-sm text-[var(--ink-soft)]">
              Llama: es el «me gustas» de un Amado. Si le correspondes, hay match y podéis escribiros.
            </p>
            <p className="mt-2 text-sm text-[var(--ink-soft)]">
              {snap.flames.pending} {snap.flames.pending === 1 ? "llama por corresponder" : "llamas por corresponder"} · {snap.flames.matches} match · ofreces {snap.flames.offered} de las 33 experiencias.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/llamas" className={`ld-btn ${snap.flames.pending ? "ld-ember" : ""}`} data-size="sm">Ver llamas</Link>
              <Link href="/afinidades" className="ld-btn" data-variant="ghost" data-size="sm">Mis 33 experiencias</Link>
            </div>
          </Fold>

          <Fold tone={snap.requests.length ? "ferrari" : "lilac"} title="Solicitudes de contacto" hint={snap.requests.length ? "Amados que piden hablar contigo. Tú aceptas o rechazas" : "Ninguna pendiente"} value={snap.requests.length}>
          {snap.requests.length === 0 ? (
            <p className="py-6 text-sm text-[var(--ink-soft)]">No hay solicitudes pendientes. Cuando un Amado pida hablar contigo, la verás aquí y decidirás tú.</p>
          ) : (
            <ul className="mt-3 grid gap-3">
              {snap.requests.map((r) => (
                <li key={r.id} className="rounded-2xl p-3 ring-1 ring-white/10">
                  <p className="font-semibold">
                    {r.name} <span className="font-normal text-[var(--ink-faint)]">· {timeAgo(r.at, now)}</span>
                  </p>
                  <p className="text-sm text-[var(--ink-soft)]">
                    {r.service ?? "Sin servicio indicado"}
                    {r.preferredAt && ` · ${dayFmt.format(new Date(r.preferredAt))}, ${timeFmt.format(new Date(r.preferredAt))}`}
                  </p>
                  {r.note && <p className="mt-1 text-sm">«{r.note}»</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <LiquidDiamondButton size="sm" variant="primary" disabled={pending} onClick={() => act(() => respondRequest(r.id, "accepted"), `Conversación abierta con ${r.name}`)}>Aceptar y hablar</LiquidDiamondButton>
                    <LiquidDiamondButton size="sm" variant="ghost" disabled={pending} onClick={() => act(() => respondRequest(r.id, "declined"), "Solicitud rechazada")}>Rechazar</LiquidDiamondButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
          </Fold>
        </div>

        <div className="ld-stack">
          <Fold
            tone="pink"
            title="Agenda"
            hint={snap.agenda[0] ? `Siguiente: ${dayFmt.format(new Date(snap.agenda[0].startsAt))}, ${timeFmt.format(new Date(snap.agenda[0].startsAt))}` : "Agenda libre"}
            value={snap.agenda.length}
          >
            <p className="pb-3 text-sm text-[var(--ink-soft)]">Tus citas, apuntadas por ti. Es privada: AFRODITAS no reserva ni confirma nada en tu nombre.</p>
            <LiquidDiamondButton size="sm" onClick={() => setApptOpen(true)}>Añadir cita</LiquidDiamondButton>
          {snap.agenda.length === 0 ? (
            <p className="py-6 text-sm text-[var(--ink-soft)]">No tienes citas próximas. Pulsa «Añadir cita» para apuntar la primera.</p>
          ) : (
            <ul className="mt-3 grid gap-3">
              {snap.agenda.map((a) => (
                <li key={a.id} className="rounded-2xl p-3 ring-1 ring-white/10">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{a.title}</p>
                      <p className="data text-sm text-[var(--ink-soft)]">
                        {dayFmt.format(new Date(a.startsAt))} · {timeFmt.format(new Date(a.startsAt))}–{timeFmt.format(new Date(a.endsAt))}
                      </p>
                      {a.place && <p className="text-sm text-[var(--ink-faint)]">{a.place}</p>}
                    </div>
                    <span className="ld-chip flex-none" data-tone={a.status === "confirmed" ? "ok" : "warn"}>{STATUS_LABEL[a.status] ?? a.status}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {a.amountCents > 0 && <span className="data mr-auto text-sm">{formatMoney(a.amountCents)}</span>}
                    {a.status === "pending" && (
                      <button className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending} onClick={() => act(() => setAppointmentStatus(a.id, "confirmed"), "Cita confirmada")}>Confirmar</button>
                    )}
                    <button className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending} onClick={() => act(() => setAppointmentStatus(a.id, "done"), "Cita completada y sumada a tus ganancias")}>Completar</button>
                    <button className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending} onClick={() => act(() => setAppointmentStatus(a.id, "cancelled"), "Cita cancelada")}>Cancelar</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          </Fold>

          <Fold tone="pink" title="Ganancias" hint={`Hoy ${formatMoney(e.todayCents)} · 7 días ${formatMoney(e.weekCents)}`} value={formatMoney(e.monthCents)}>
            {simulation && <span className="ld-chip" data-tone="warn">Importes ficticios</span>}
            <div className="mt-4">
              <EarningsChart daily={e.daily} />
            </div>
            <p className="mt-4 text-sm text-[var(--ink-soft)]">
              Lo que tienes apuntado por cobrar en tus próximas citas: <span className="data font-semibold text-[var(--ink)]">{formatMoney(e.pendingCents)}</span>. Las citas las apuntas tú: AFRODITAS no las cobra ni hace de intermediaria.
            </p>
            <p className="eyebrow mt-5">De dónde viene · 30 días</p>
          {e.bySource.length === 0 ? (
            <p className="py-6 text-sm text-[var(--ink-soft)]">Todavía no hay ingresos apuntados.</p>
          ) : (
            <ul className="mt-4 grid gap-3.5">
              {e.bySource.map((s) => (
                <li key={s.source}>
                  <div className="flex justify-between text-sm">
                    <span>{SOURCE_LABEL[s.source] ?? s.source}</span>
                    <span className="data font-semibold">{formatMoney(s.cents)}</span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-r-[4px] bg-white/10">
                    <div className="h-full rounded-r-[4px] bg-[#FF1493]" style={{ width: `${Math.max(2, (s.cents / sourceMax) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          </Fold>

          <Fold tone="lilac" title="Tu público" hint={`${snap.contacts.newThisWeek} contactos nuevos esta semana`} value={snap.contacts.total}>
            <p className="pb-4 text-sm text-[var(--ink-soft)]">Cuánta gente te sigue y cuánto gusta lo que publicas.</p>
            <dl className="data grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
              {[
                ["Contactos", snap.contacts.total],
                ["Seguidores", snap.audience.followers],
                ["Suscriptores", snap.audience.subscribers],
                ["Me gusta · 7 d", snap.audience.reactions7d],
              ].map(([label, n]) => (
                <div key={label as string}>
                  <dd className="text-2xl font-semibold">{n}</dd>
                  <dt className="font-sans text-xs text-[var(--ink-soft)]">{label}</dt>
                </div>
              ))}
            </dl>
          </Fold>
        </div>
      </div>

      <GlassModal open={apptOpen} onClose={() => setApptOpen(false)} title="Añadir cita">
        <form action={apptAction} className="grid gap-4">
          <PlasmaInput id="appt-title" name="title" label="Título" placeholder="Ej.: Cena · Adrián" required maxLength={120} />
          <div className="grid gap-3 sm:grid-cols-2">
            <PlasmaInput id="appt-start" name="startsAt" type="datetime-local" label="Empieza" required />
            <PlasmaInput id="appt-dur" name="durationMin" type="number" label="Duración (min)" defaultValue={60} min={15} max={4320} step={15} required />
          </div>
          <PlasmaInput id="appt-place" name="place" label="Lugar (nota privada)" maxLength={160} />
          <PlasmaInput id="appt-amount" name="amount" type="number" label="Importe acordado (€)" min={0} step={10} hint="Solo para tus cuentas. Se suma a Ganancias cuando marques la cita como completada." />
          {apptState && !apptState.ok && <p role="alert" className="text-sm text-[#ff9ad1]">{apptState.error}</p>}
          <div className="flex flex-wrap gap-3">
            <LiquidDiamondButton type="submit" variant="primary" disabled={apptPending}>{apptPending ? "Guardando…" : "Guardar cita"}</LiquidDiamondButton>
            <LiquidDiamondButton type="button" variant="ghost" onClick={() => setApptOpen(false)}>Cancelar</LiquidDiamondButton>
          </div>
        </form>
      </GlassModal>
    </div>
  );
}
