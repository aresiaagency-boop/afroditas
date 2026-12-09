import type { Metadata } from "next";
import Link from "next/link";
import { leaveFinance } from "@/app/finance-actions";
import { DiamondDashboard, DiamondStat, Fold, ShineTitle } from "@/components/diamond";
import { WeekChart, WeekTable } from "@/components/direction/charts";
import { AutoRefresh } from "@/components/finance/auto-refresh";
import { EditPlanForm, ExpenseDelete, ExpenseForm, GoalForm, PlanButtons, ProOrderButtons, PublishPlanForm } from "@/components/finance/finance-forms";
import { requireFinance } from "@/lib/auth/portal-pass";
import { formatEuros } from "@/lib/billing/plans";
import { ORDER_LABEL, SETTLEMENT_LABEL } from "@/lib/finance/labels";
import { deliveryNote, GUIDE_SECTIONS, PLAN_KINDS } from "@/lib/finance/services";
import { EXPENSE_CATEGORIES, expenseLabel, madridMonthStart, OPEN_STATUSES, PLATFORM_FEE_BPS, SETTLEMENT_HOLD_DAYS } from "@/lib/finance/settlement";
import { requestNow } from "@/lib/now";
import { expenseTotals, financeSummary, getGoal, keyFigures, listExpenses, listOwnOffers, listProOrders, listSettlements, weeklyNet } from "@/lib/repos/finance";
import { fmtDay } from "@/lib/temples/format";
import { MorganForAmante, PayoutGuideAmante } from "@/components/morgan/morgan-amante";

export const metadata: Metadata = { title: "Tus Finanzas" };

const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" });
const madridDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" });
const pct = (n: number | null) => (n == null ? "–" : `${Math.round(n)} %`);
const plain = (cents: number) => (cents / 100).toLocaleString("es-ES", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2, useGrouping: false });

export default async function FinancePage() {
  const viewer = await requireFinance();
  const now = new Date(requestNow());
  const monthStart = madridMonthStart(now);
  const today = madridDate.format(now);
  const [summary, weeks, offers, orders, settlements, expenses, spent, goal, figures] = await Promise.all([
    financeSummary(viewer.id, monthStart),
    weeklyNet(viewer.id),
    listOwnOffers(viewer.id),
    listProOrders(viewer.id),
    listSettlements(viewer.id),
    listExpenses(viewer.id),
    expenseTotals(viewer.id, `${today.slice(0, 7)}-01`),
    getGoal(viewer.id),
    keyFigures(viewer.id),
  ]);

  const all = summary.all;
  const margin = all.monthCents - spent.monthCents;
  const open = orders.filter((o) => (OPEN_STATUSES as readonly string[]).includes(o.status));
  const mine = orders.filter((o) => o.status === "requested" || o.status === "paid").length;
  const offered = new Set(offers.map((o) => o.kind.id));
  const kinds = PLAN_KINDS.filter((k) => !offered.has(k.id)).map((k) => ({ id: k.id, name: k.name, what: k.what, suggested: `de ${formatEuros(k.suggested[0])} a ${formatEuros(k.suggested[1])}`, note: deliveryNote(k) }));
  const labels = weeks.map((w) => fmtDay(w.week.slice(0, 10)));
  const series = [
    { key: "net", label: "Ingreso neto por semana", unit: "euros netos", values: weeks.map((w) => Math.round(w.netCents / 100)) },
    { key: "plans", label: "Planes de placer", unit: "euros de planes", values: weeks.map((w) => Math.round(w.plansCents / 100)) },
    { key: "commissions", label: "Comisiones de paquetes", unit: "euros de comisiones", values: weeks.map((w) => Math.round(w.commissionsCents / 100)) },
  ];
  const goalPct = goal ? Math.min(100, Math.round((all.monthCents / goal) * 100)) : 0;

  return (
    <div data-finance>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <ShineTitle tone="diosa" className="text-5xl sm:text-6xl">
          Tus <span className="display-italic">Finanzas</span>
        </ShineTitle>
        <form action={leaveFinance}>
          <button type="submit" className="ld-btn" data-variant="ghost" data-size="sm">
            Cerrar Tus Finanzas
          </button>
        </form>
      </div>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">
        Lo que ganas con tus planes de placer y con las comisiones de los paquetes que recomiendas. Los cobros los confirma hoy administración a mano.
      </p>
      <div className="mt-3">
        <AutoRefresh />
      </div>

      <DiamondDashboard className="mt-5">
        <DiamondStat className="md:col-span-3" label="Ganado este mes" value={formatEuros(all.monthCents)} detail={`Neto. Planes ${formatEuros(summary.plans.monthCents)} · comisiones ${formatEuros(summary.commissions.monthCents)}`} live />
        <DiamondStat className="md:col-span-3" label="Lista para cobrar" value={formatEuros(all.dueCents)} detail="Plazo cumplido: la casa ya puede pagártelo" />
        <DiamondStat className="md:col-span-3" label="En espera" value={formatEuros(all.holdCents)} detail={`Confirmado, dentro de los ${SETTLEMENT_HOLD_DAYS} días de espera`} />
        <DiamondStat className="md:col-span-3" label="Cobrado" value={formatEuros(all.paidCents)} detail={`De ${formatEuros(all.totalCents)} netos ganados en total`} />
      </DiamondDashboard>

      <div className="mt-6 grid gap-3">
        <Fold open tone="pink" shine="diosa" title="Resumen" hint="De camino, margen del mes y parte de la casa">
          <dl className="grid gap-3 sm:grid-cols-2" data-finance-summary>
            <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
              <dt className="eyebrow">De camino</dt>
              <dd className="mt-1">
                <span className="data text-2xl">{formatEuros(summary.pipelineCents)}</span>
                <span className="block text-sm text-[var(--ink-soft)]">
                  Neto de {summary.pipelineCount} {summary.pipelineCount === 1 ? "pedido aceptado o en curso" : "pedidos aceptados o en curso"}. Aún no es tuyo: falta entregar y que lo confirme.
                </span>
              </dd>
            </div>
            <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
              <dt className="eyebrow">Margen del mes</dt>
              <dd className="mt-1">
                <span className="data text-2xl">{formatEuros(margin)}</span>
                <span className="block text-sm text-[var(--ink-soft)]">
                  Ganado {formatEuros(all.monthCents)} menos {formatEuros(spent.monthCents)} de gastos que has apuntado.
                </span>
              </dd>
            </div>
            <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
              <dt className="eyebrow">Parte de la casa este mes</dt>
              <dd className="mt-1">
                <span className="data text-2xl">{formatEuros(summary.plans.feeMonthCents)}</span>
                <span className="block text-sm text-[var(--ink-soft)]">El {PLATFORM_FEE_BPS / 100} % del precio sin IVA de tus planes. Las comisiones de paquetes no llevan descuento.</span>
              </dd>
            </div>
            <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
              <dt className="eyebrow">Objetivo del mes</dt>
              <dd className="mt-1">
                {goal ? (
                  <>
                    <span className="data text-2xl">{goalPct} %</span>
                    <span className="mt-2 block h-2 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`Llevas el ${goalPct} % de tu objetivo`}>
                      <span className="block h-full rounded-full bg-[#ff1493]" style={{ width: `${goalPct}%` }} />
                    </span>
                    <span className="mt-1 block text-sm text-[var(--ink-soft)]">
                      {formatEuros(all.monthCents)} de {formatEuros(goal)}
                    </span>
                  </>
                ) : (
                  <span className="text-sm text-[var(--ink-soft)]">Aún no has fijado un objetivo. Está más abajo, en «Objetivo del mes».</span>
                )}
              </dd>
            </div>
          </dl>
        </Fold>

        <MorganForAmante proId={viewer.id} name={viewer.displayName} />
        <Fold tone="lilac" title="Ingreso neto por semana" hint="Doce semanas: planes y comisiones">
          <div className="grid gap-5">
            <WeekChart series={series[0]!} weeks={labels} />
            <WeekTable series={series} weeks={labels} />
          </div>
        </Fold>

        <Fold open={open.length > 0} tone={mine ? "ferrari" : "lilac"} title="Pedidos" hint={mine ? "Hay pedidos esperando algo de ti" : "Sin nada pendiente por tu parte"} value={open.length}>
          {orders.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Todavía no te han pedido ningún plan.</p>
          ) : (
            <ul className="grid gap-3">
              {orders.map((o) => (
                <li key={o.id} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10" data-order={o.status}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                      {o.title} <span className="font-normal text-[var(--ink-faint)]">· {o.memberName} @{o.memberAlias}</span>
                    </p>
                    <span className="ld-chip !whitespace-normal" data-tone={ORDER_LABEL[o.status].tone}>
                      {ORDER_LABEL[o.status].pro}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    {o.kindName} · precio <span className="data">{formatEuros(o.baseCents)}</span> · para ti <span className="data">{formatEuros(o.netCents)}</span> · casa{" "}
                    <span className="data">{formatEuros(o.feeCents)}</span>
                  </p>
                  {o.note && <p className="mt-2 max-w-[62ch] italic text-[var(--ink-soft)] [overflow-wrap:anywhere]">«{o.note}»</p>}
                  {o.autoConfirmAt && <p className="mt-2 text-sm text-[var(--ink-faint)]">Si no dice nada, se dará por recibido el {day.format(new Date(o.autoConfirmAt))}.</p>}
                  {o.closeNote && <p className="mt-2 text-sm text-[var(--ink-faint)]">{o.closeNote}</p>}
                  <div className="mt-3">
                    <ProOrderButtons id={o.id} status={o.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold tone="pink" title="Mis planes" hint="Lo que ofreces, a tu precio" value={offers.length}>
          <div className="grid gap-3">
            {offers.map((o) => (
              <div key={o.id} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10" data-plan={o.status}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                    {o.title} <span className="font-normal text-[var(--ink-faint)]">· {o.kind.name}</span>
                  </p>
                  <span className="ld-chip" data-tone={o.status === "active" ? "ok" : "warn"}>
                    {o.status === "active" ? "Publicado" : "En pausa"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[var(--ink-soft)]">
                  <span className="data">{formatEuros(o.priceCents)}</span> + IVA (<span className="data">{formatEuros(o.totalCents)}</span> para él) · para ti{" "}
                  <span className="data">{formatEuros(o.priceCents - Math.floor((o.priceCents * PLATFORM_FEE_BPS) / 10000))}</span>
                </p>
                {o.description && <p className="mt-2 max-w-[62ch] text-[var(--ink-soft)] [overflow-wrap:anywhere]">{o.description}</p>}
                <details className="mt-3">
                  <summary className="ld-btn inline-flex cursor-pointer" data-variant="ghost" data-size="sm">
                    Editar
                  </summary>
                  <div className="mt-3">
                    <EditPlanForm id={o.id} title={o.title} description={o.description} priceEuros={plain(o.priceCents)} />
                  </div>
                </details>
                <div className="mt-3">
                  <PlanButtons id={o.id} status={o.status} />
                </div>
              </div>
            ))}
            <Fold name="planes" tone="lilac" title="Publicar un plan nuevo" hint={kinds.length ? `Te quedan ${kinds.length} tipos por ofrecer` : "Ya ofreces todos los tipos"}>
              <PublishPlanForm kinds={kinds} />
            </Fold>
          </div>
        </Fold>

        <Fold tone="lilac" shine="safe" title="Movimientos" hint="Cada liquidación, con su estado y su huella" value={settlements.length}>
          {settlements.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Aún no hay liquidaciones. Nacen cuando él confirma que recibió su pedido.</p>
          ) : (
            <ul className="grid gap-2.5">
              {settlements.map((s) => (
                <li key={s.id} className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10" data-settlement={s.status}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="data font-semibold">{formatEuros(s.netCents)}</span> · {s.title} <span className="text-[var(--ink-faint)]">@{s.memberAlias}</span>
                    </p>
                    <span className="ld-chip" data-tone={SETTLEMENT_LABEL[s.status].tone}>
                      {SETTLEMENT_LABEL[s.status].label}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    {s.feeBps / 100} % de {formatEuros(s.baseCents)} para la casa ({formatEuros(s.feeCents)}) ·{" "}
                    {s.status === "paid" && s.paidAt ? `pagada el ${day.format(new Date(s.paidAt))}` : s.status === "void" ? (s.voidReason ?? "anulada") : `se puede pagar desde el ${day.format(new Date(s.payableAt))}`} ·{" "}
                    {s.intact ? "huella comprobada" : "EL REGISTRO NO COINCIDE CON SU HUELLA"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold tone="lilac" title="Gastos" hint="Solo los ves tú: dirección no los lee" value={formatEuros(spent.monthCents)}>
          <div className="grid gap-4">
            <ExpenseForm categories={EXPENSE_CATEGORIES} today={today} />
            {expenses.length > 0 && (
              <ul className="grid gap-2">
                {expenses.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/5 p-3 text-sm ring-1 ring-white/10" data-expense>
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="data font-semibold">{formatEuros(e.amountCents)}</span> · {e.concept}
                      <span className="block text-[var(--ink-faint)]">
                        {expenseLabel(e.category)} · {fmtDay(e.spentOn)}
                      </span>
                    </span>
                    <ExpenseDelete id={e.id} />
                  </li>
                ))}
              </ul>
            )}
            <p className="text-sm text-[var(--ink-faint)]">
              Este mes: {formatEuros(spent.monthCents)}. En total: {formatEuros(spent.totalCents)}.
            </p>
          </div>
        </Fold>

        <Fold tone="lilac" title="Objetivo del mes" hint={goal ? `${formatEuros(goal)} netos` : "Sin fijar"}>
          <GoalForm current={goal ? plain(goal) : ""} />
        </Fold>

        <Fold tone="lilac" title="Datos clave" hint="Sobre tus pedidos confirmados" value={figures.confirmed}>
          <dl className="grid gap-3 text-sm sm:grid-cols-2" data-key-figures>
            {[
              ["Precio medio de un pedido", figures.ticketCents == null ? "–" : formatEuros(figures.ticketCents), "Sin IVA"],
              ["Lo que te queda de media", figures.ticketNetCents == null ? "–" : formatEuros(figures.ticketNetCents), "Por pedido confirmado"],
              ["Plan más pedido", figures.topKind ? figures.topKind.name : "–", figures.topKind ? `${figures.topKind.count} confirmados` : "Aún sin pedidos confirmados"],
              ["Pedidos que aceptas", pct(figures.acceptedPct), `De ${figures.decided} que has respondido`],
              ["Entregas confirmadas", pct(figures.confirmedPct), `De ${figures.delivered} entregas`],
              ["Tiempo medio de entrega", figures.deliveryHours == null ? "–" : figures.deliveryHours < 48 ? `${Math.round(figures.deliveryHours)} h` : `${Math.round(figures.deliveryHours / 24)} días`, "Desde el cobro confirmado"],
            ].map(([label, value, detail]) => (
              <div key={label} className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10">
                <dt className="eyebrow">{label}</dt>
                <dd className="mt-1">
                  <span className="text-lg font-semibold">{value}</span>
                  <span className="block text-[var(--ink-soft)]">{detail}</span>
                </dd>
              </div>
            ))}
          </dl>
        </Fold>

        <Fold tone="pink" title="Guías: cómo hacer cada plan" hint="Qué necesitas, dónde conseguirlo, cómo se hace y cómo ponerle precio" value={PLAN_KINDS.length}>
          <div className="grid gap-2.5 pt-2">
            {PLAN_KINDS.map((k) => (
              <Fold key={k.id} name="guias" tone="lilac" title={k.name} hint={k.what}>
                <div className="grid max-w-[66ch] gap-4" data-guide={k.id}>
                  <p className="text-[var(--ink-soft)]">
                    <strong className="text-[var(--ink)]">Qué recibe él:</strong> {k.gets} <strong className="text-[var(--ink)]">Cómo se entrega:</strong> {k.delivery}{" "}
                    <strong className="text-[var(--ink)]">Plazo:</strong> {k.turnaround}. <strong className="text-[var(--ink)]">Precio orientativo:</strong> de {formatEuros(k.suggested[0])} a{" "}
                    {formatEuros(k.suggested[1])}, sin IVA.
                  </p>
                  {deliveryNote(k) && <p className="ld-chip !whitespace-normal !rounded-2xl !px-4 !py-3" data-tone="warn">{deliveryNote(k)}</p>}
                  {GUIDE_SECTIONS.map((sec) => {
                    const List = sec.ordered ? "ol" : "ul";
                    return (
                      <div key={sec.key}>
                        <h4 className="eyebrow">{sec.title}</h4>
                        <List className={`mt-2 grid gap-1.5 pl-5 text-[var(--ink-soft)] ${sec.ordered ? "list-decimal" : "list-disc"}`}>
                          {k.guide[sec.key].map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </List>
                      </div>
                    );
                  })}
                </div>
              </Fold>
            ))}
          </div>
        </Fold>

        <PayoutGuideAmante />
        <Fold tone="lilac" title="Cuentas claras" hint="Cómo se cobra hoy, y lo que no es esto">
          <ul className="grid max-w-[66ch] list-disc gap-2 pl-5 text-[var(--ink-soft)]">
            <li>Un plan de placer es contenido o un servicio a distancia. Nada de verse: eso no pasa por AFRODITAS y la casa no cobra nada por ello.</li>
            <li>Hoy no hay cobro automático. Cuando aceptas un pedido, administración cobra al Amado y lo confirma aquí con su referencia. Hasta entonces no se entrega.</li>
            <li>
              Del precio sin IVA, el {100 - PLATFORM_FEE_BPS / 100} % es para ti y el {PLATFORM_FEE_BPS / 100} % para la casa. Tu parte espera {SETTLEMENT_HOLD_DAYS} días desde que él
              confirma, por si hay que devolver el dinero, y después te la paga la casa.
            </li>
            <li>Cómo facturar estos ingresos y qué impuestos te tocan depende de tu situación: míralo con una gestoría. Esto no es asesoramiento fiscal.</li>
            <li>
              Las comisiones por paquetes recomendados siguen en{" "}
              <Link href="/studio/comisiones" className="underline underline-offset-4">
                Comisiones
              </Link>
              ; aquí se suman al total.
            </li>
          </ul>
        </Fold>
      </div>
    </div>
  );
}
