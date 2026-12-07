import type { Metadata } from "next";
import Link from "next/link";
import { Fold, ShineTitle } from "@/components/diamond";
import { MemberOrderButtons, OrderPlanForm } from "@/components/finance/finance-forms";
import { requireRole } from "@/lib/auth/session";
import { formatEuros } from "@/lib/billing/plans";
import { ORDER_LABEL } from "@/lib/finance/labels";
import { deliveryNote } from "@/lib/finance/services";
import { OPEN_STATUSES } from "@/lib/finance/settlement";
import { listMemberOrders, offersForMember } from "@/lib/repos/finance";

export const metadata: Metadata = { title: "Planes de placer" };

const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" });

/** Lo que ofrecen las Amantes con las que un Amado tiene match, y sus pedidos. Solo contenido y servicios a distancia. */
export default async function PlansPage() {
  const viewer = await requireRole("member");
  const [offers, orders] = await Promise.all([offersForMember(viewer.id), listMemberOrders(viewer.id)]);
  const open = orders.filter((o) => (OPEN_STATUSES as readonly string[]).includes(o.status));
  const byPro = new Map<string, typeof offers>();
  for (const o of offers) byPro.set(o.proAlias, [...(byPro.get(o.proAlias) ?? []), o]);

  return (
    <div className="mx-auto max-w-3xl" data-plans>
      <ShineTitle tone="amado" className="text-5xl sm:text-6xl">
        Planes de <span className="display-italic">placer</span>
      </ShineTitle>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">
        Contenido y juegos a distancia que ofrecen las Amantes con las que tienes match: una pieza a medida, un audio, una carta, una tarde de rol por mensajes.
        El precio lo pone ella. Tú decides si lo pides, y ella si lo acepta.
      </p>
      <p className="ld-chip mt-5 !whitespace-normal !rounded-2xl !px-4 !py-3" role="note">
        Un plan de placer nunca es una cita. Verse no pasa por AFRODITAS: aquí no tiene precio ni se reserva.
      </p>

      <div className="mt-6 grid gap-3">
        <Fold open={open.length > 0} tone={open.length ? "ferrari" : "lilac"} title="Mis pedidos" hint={open.length ? "Tienes pedidos en curso" : "Sin pedidos en curso"} value={orders.length}>
          {orders.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Todavía no has pedido ningún plan.</p>
          ) : (
            <ul className="grid gap-3">
              {orders.map((o) => (
                <li key={o.id} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10" data-order={o.status}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                      {o.title} <span className="font-normal text-[var(--ink-faint)]">· {o.proName}</span>
                    </p>
                    <span className="ld-chip !whitespace-normal" data-tone={ORDER_LABEL[o.status].tone}>
                      {ORDER_LABEL[o.status].member}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    {o.kindName} · <span className="data">{formatEuros(o.baseCents)}</span> + IVA · total <span className="data">{formatEuros(o.totalCents)}</span>
                  </p>
                  {o.status === "accepted" && (
                    <p className="mt-2 text-sm text-[var(--ink-soft)]">
                      Ya puedes pagarlo en{" "}
                      <Link href="/pagos" className="underline underline-offset-4">
                        Pagos y facturas
                      </Link>
                      . Hasta que la casa confirme el cobro no se entrega.
                    </p>
                  )}
                  {o.autoConfirmAt && <p className="mt-2 text-sm text-[var(--ink-faint)]">Si no dices nada, se dará por recibido el {day.format(new Date(o.autoConfirmAt))}.</p>}
                  {o.refundDue && <p className="mt-2 text-sm text-[var(--ink-faint)]">Estaba pagado: la casa te lo devuelve.</p>}
                  {o.closeNote && <p className="mt-2 text-sm text-[var(--ink-faint)]">{o.closeNote}</p>}
                  <div className="mt-3">
                    <MemberOrderButtons id={o.id} status={o.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        {byPro.size === 0 ? (
          <p className="max-w-[62ch] rounded-2xl bg-white/5 p-4 text-[var(--ink-soft)] ring-1 ring-white/10" data-plans-empty>
            Ninguna Amante con la que tengas match ofrece planes ahora mismo. Enciende llamas en{" "}
            <Link href="/llamas" className="underline underline-offset-4">
              Llamas
            </Link>
            : los planes aparecen aquí cuando hay match.
          </p>
        ) : (
          [...byPro.entries()].map(([alias, list]) => (
            <Fold key={alias} open={byPro.size === 1} tone="pink" title={list[0]!.proName} hint={`@${alias}`} value={list.length}>
              <ul className="grid gap-3">
                {list.map((o) => (
                  <li key={o.id} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10" data-offer={o.kind.id}>
                    <p className="font-semibold [overflow-wrap:anywhere]">
                      {o.title} <span className="font-normal text-[var(--ink-faint)]">· {o.kind.name}</span>
                    </p>
                    <p className="mt-1 text-sm">
                      <span className="data text-lg">{formatEuros(o.priceCents)}</span> <span className="text-[var(--ink-soft)]">+ IVA</span>{" "}
                      <span className="text-[var(--ink-faint)]">
                        · total <span className="data">{formatEuros(o.totalCents)}</span>
                      </span>
                    </p>
                    <p className="mt-2 max-w-[62ch] text-[var(--ink-soft)] [overflow-wrap:anywhere]">{o.description || o.kind.what}</p>
                    <p className="mt-2 text-sm text-[var(--ink-faint)]">
                      Recibes: {o.kind.gets} {o.kind.delivery} Plazo: {o.kind.turnaround.toLowerCase()}.
                    </p>
                    {deliveryNote(o.kind) && <p className="mt-2 text-sm text-[var(--ink-faint)]">{deliveryNote(o.kind)}</p>}
                    <div className="mt-3">
                      {o.openOrder ? <p className="ld-chip" data-tone="warn">Ya tienes este plan pedido</p> : <OrderPlanForm offerId={o.id} total={formatEuros(o.totalCents)} />}
                    </div>
                  </li>
                ))}
              </ul>
            </Fold>
          ))
        )}

        <Fold tone="lilac" title="Cómo funciona" hint="Pedir, pagar, recibir y confirmar">
          <ol className="grid max-w-[62ch] list-decimal gap-2 pl-5 text-[var(--ink-soft)]">
            <li>Pides un plan y, si quieres, le cuentas qué te gustaría. Ella lo acepta o no.</li>
            <li>Si lo acepta, pagas a la casa en Pagos y facturas: por transferencia, con la referencia que te da la app. La casa confirma el cobro cuando entra.</li>
            <li>Ella lo entrega dentro de la app, por el chat o por Reservado.</li>
            <li>Confirmas que lo has recibido. Si hay un problema, dilo antes: administración puede devolverte el dinero.</li>
          </ol>
        </Fold>
      </div>
    </div>
  );
}
