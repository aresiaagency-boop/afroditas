import type { Metadata } from "next";
import Link from "next/link";
import { DiamondDashboard, DiamondStat, Fold, ShineTitle } from "@/components/diamond";
import { WeekChart, WeekTable } from "@/components/direction/charts";
import { AdminOrderButtons, AdminPlanButtons, AdminSettlementButtons, EditPlanForm } from "@/components/finance/finance-forms";
import { PayTempleButton } from "@/components/temples/house-forms";
import { DirectorOnlyNotice, MorganForDirector } from "@/components/morgan/morgan-director";
import { isDirector } from "@/lib/auth/director";
import { requireRole } from "@/lib/auth/session";
import { listTempleDues } from "@/lib/repos/temple-commissions";
import { TEMPLE_COMMISSION_BPS, TEMPLE_COMMISSION_HOLD_DAYS } from "@/lib/temples/commission";
import { formatEuros } from "@/lib/billing/plans";
import { ORDER_LABEL, SETTLEMENT_LABEL } from "@/lib/finance/labels";
import { PLATFORM_FEE_BPS } from "@/lib/finance/settlement";
import { houseTotals, houseWeekly, listAllOffers, listAllOrders, listAllSettlements } from "@/lib/repos/finance";
import { fmtDay } from "@/lib/temples/format";

export const metadata: Metadata = { title: "Finanzas de la casa" };

const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" });
const plain = (cents: number) => (cents / 100).toLocaleString("es-ES", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2, useGrouping: false });

/** Dirección: todo el dinero de los planes de placer. Se ve, se edita, se cancela y se borra aquí, con apunte en auditoría. */
export default async function AdminFinancePage() {
  const viewer = await requireRole("admin");
  const director = await isDirector(viewer);
  const [totals, weeks, offers, orders, settlements] = await Promise.all([houseTotals(), houseWeekly(), listAllOffers(), listAllOrders(), listAllSettlements()]);
  // Después de las liquidaciones: las comisiones de Templo se apuntan a partir de ellas.
  const dues = await listTempleDues();
  const duePayable = dues.reduce((s, d) => s + d.payableCents, 0);
  const labels = weeks.map((w) => fmtDay(w.week.slice(0, 10)));
  const series = [
    { key: "gross", label: "Vendido por semana, sin IVA", unit: "euros vendidos", values: weeks.map((w) => Math.round(w.grossCents / 100)) },
    { key: "fee", label: "Parte de la casa", unit: "euros para la casa", values: weeks.map((w) => Math.round(w.feeCents / 100)) },
  ];
  const toCharge = orders.filter((o) => o.status === "accepted").length;
  const payable = settlements.filter((s) => s.status === "payable").length;

  return (
    <div data-admin-finance>
      <p className="eyebrow">
        <Link href="/admin" className="underline-offset-4 hover:underline">
          Administración
        </Link>{" "}
        · dinero
      </p>
      <ShineTitle tone="plasma" className="mt-2 text-5xl sm:text-6xl">
        Finanzas de la <span className="display-italic">casa</span>
      </ShineTitle>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">
        Planes de placer: contenido y servicios a distancia que ofrecen las Amantes. La casa se queda el {PLATFORM_FEE_BPS / 100} % del precio sin IVA. Lo que hagas aquí
        se aplica en el acto, queda en la auditoría y la persona afectada recibe un aviso después.
      </p>

      <DiamondDashboard className="mt-5">
        <DiamondStat className="md:col-span-3" label="Vendido" value={formatEuros(totals.grossCents)} detail="Precio sin IVA de lo confirmado" />
        <DiamondStat className="md:col-span-3" label="Parte de la casa" value={formatEuros(totals.feeCents)} detail={`El ${PLATFORM_FEE_BPS / 100} %`} live />
        <DiamondStat className="md:col-span-3" label="Por pagar a Amantes" value={formatEuros(totals.dueCents)} detail={`En espera ${formatEuros(totals.holdCents)} · pagado ${formatEuros(totals.paidCents)}`} />
        <DiamondStat className="md:col-span-3" label="Cobrado sin cerrar" value={formatEuros(totals.inProgressCents)} detail={`${totals.inProgress} pedidos cobrados sin confirmar · ${totals.refundsDue} por devolver`} />
      </DiamondDashboard>

      <div className="mt-6 grid gap-3">
        {director ? <MorganForDirector /> : <DirectorOnlyNotice />}
        <Fold tone="lilac" title="Semana a semana" hint="Doce semanas: vendido y parte de la casa">
          <div className="grid gap-5">
            <WeekChart series={series[0]!} weeks={labels} />
            <WeekTable series={series} weeks={labels} />
          </div>
        </Fold>

        <Fold open={duePayable > 0} tone={duePayable ? "ferrari" : "lilac"} title="Comisiones de Templos" hint={`El ${TEMPLE_COMMISSION_BPS / 100} % que la casa paga a cada club, de su parte. A ninguna Amante se le descuenta nada`} value={duePayable ? formatEuros(duePayable) : undefined}>
          {dues.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Ningún Templo con cuenta propia tiene comisiones apuntadas.</p>
          ) : (
            <ul className="grid gap-3">
              {dues.map((d) => (
                <li key={d.templeId} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-temple-due={d.slug}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="font-semibold">{d.name}</span> {d.ownerAlias && <span className="text-[var(--ink-faint)]">· @{d.ownerAlias}</span>}
                    </p>
                    <span className="data">{formatEuros(d.payableCents)}</span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    Ya se puede pagar <span className="data">{formatEuros(d.payableCents)}</span> · en espera <span className="data">{formatEuros(d.holdCents)}</span> · pagado{" "}
                    <span className="data">{formatEuros(d.paidCents)}</span> · {d.operations === 1 ? "1 operación" : `${d.operations} operaciones`}
                  </p>
                  {d.payableCents > 0 && (
                    <div className="ld-actions mt-3">
                      <PayTempleButton templeId={d.templeId} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 max-w-[66ch] text-sm text-[var(--ink-faint)]">
            Solo nace de planes de placer liquidados y de la cuota mensual de las Amantes que figuraban en la casa en ese momento. Nunca de un encuentro. Se paga pasados{" "}
            {TEMPLE_COMMISSION_HOLD_DAYS} días, contra la factura del club; quién factura y con qué IVA lo dice la gestoría.
          </p>
        </Fold>

        <Fold open={toCharge > 0 || totals.refundsDue > 0} tone={toCharge || totals.refundsDue ? "ferrari" : "lilac"} title="Pedidos" hint={toCharge ? `${toCharge} esperan que confirmes el cobro` : "Ninguno espera cobro"} value={orders.length}>
          {orders.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Todavía no hay pedidos.</p>
          ) : (
            <ul className="grid gap-3">
              {orders.map((o) => (
                <li key={o.id} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-order={o.status}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="font-semibold">{o.title}</span> <span className="text-[var(--ink-faint)]">· @{o.proAlias} para @{o.memberAlias}</span>
                    </p>
                    <span className="ld-chip !whitespace-normal" data-tone={o.refundDue ? "live" : ORDER_LABEL[o.status].tone}>
                      {o.refundDue ? "Cancelado: hay que devolverlo" : ORDER_LABEL[o.status].admin}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    {o.kindName} · <span className="data">{formatEuros(o.baseCents)}</span> + IVA <span className="data">{formatEuros(o.vatCents)}</span> = <span className="data">{formatEuros(o.totalCents)}</span> · casa{" "}
                    <span className="data">{formatEuros(o.feeCents)}</span> · ella <span className="data">{formatEuros(o.netCents)}</span>
                    {o.paidRef && <> · ref. {o.paidRef}</>}
                  </p>
                  {o.closeNote && <p className="mt-1 text-sm text-[var(--ink-faint)]">{o.closeNote}</p>}
                  <div className="mt-3">
                    <AdminOrderButtons id={o.id} status={o.status} refundDue={o.refundDue} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold open={payable > 0} tone={payable ? "ferrari" : "lilac"} shine="safe" title="Liquidaciones" hint={payable ? `${payable} listas para pagar` : "Ninguna lista para pagar"} value={settlements.length}>
          {settlements.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Todavía no hay liquidaciones.</p>
          ) : (
            <ul className="grid gap-3">
              {settlements.map((s) => (
                <li key={s.id} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-settlement={s.status}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="data font-semibold">{formatEuros(s.netCents)}</span> para <span className="font-semibold">{s.proName}</span> <span className="text-[var(--ink-faint)]">@{s.proAlias}</span>
                    </p>
                    <span className="ld-chip" data-tone={SETTLEMENT_LABEL[s.status].tone}>
                      {SETTLEMENT_LABEL[s.status].label}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    {s.title} de @{s.memberAlias} · {s.feeBps / 100} % de {formatEuros(s.baseCents)} para la casa ·{" "}
                    {s.status === "paid" && s.paidAt ? `pagada el ${day.format(new Date(s.paidAt))}, ref. ${s.paidRef}` : s.status === "void" ? (s.voidReason ?? "anulada") : `pagable desde el ${day.format(new Date(s.payableAt))}`} ·{" "}
                    {s.intact ? "huella comprobada" : "EL REGISTRO NO COINCIDE CON SU HUELLA"}
                  </p>
                  <div className="mt-3">
                    <AdminSettlementButtons id={s.id} status={s.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold tone="pink" title="Planes publicados" hint="Los publica cada Amante. Aquí se pausan, se editan o se borran" value={offers.length}>
          {offers.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Ninguna Amante ofrece planes todavía.</p>
          ) : (
            <ul className="grid gap-3">
              {offers.map((o) => (
                <li key={o.id} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-plan={o.status}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="font-semibold">{o.title}</span> <span className="text-[var(--ink-faint)]">· {o.kind.name} · @{o.proAlias}</span>
                    </p>
                    <span className="ld-chip" data-tone={o.status === "active" ? "ok" : "warn"}>
                      {o.status === "active" ? "Publicado" : "En pausa"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    <span className="data">{formatEuros(o.priceCents)}</span> + IVA · total <span className="data">{formatEuros(o.totalCents)}</span>
                  </p>
                  <details className="mt-3">
                    <summary className="ld-btn inline-flex cursor-pointer" data-variant="ghost" data-size="sm">
                      Editar
                    </summary>
                    <div className="mt-3">
                      <EditPlanForm id={o.id} title={o.title} description={o.description} priceEuros={plain(o.priceCents)} asAdmin />
                    </div>
                  </details>
                  <div className="mt-3">
                    <AdminPlanButtons id={o.id} status={o.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold tone="lilac" title="Lo que esta pantalla no hace" hint="Cuatro límites, y por qué">
          <ul className="grid max-w-[66ch] list-disc gap-2 pl-5 text-[var(--ink-soft)]">
            <li>No cobra sola: no hay procesador de pagos conectado. Tú cobras fuera y confirmas aquí con la referencia.</li>
            <li>No publica un plan en nombre de una Amante: ofrecer es cosa de ella. Sí lo pausa, lo edita o lo borra.</li>
            <li>No enseña los gastos ni el objetivo de ninguna Amante, ni la nota que un Amado le escribe al pedir.</li>
            <li>No admite planes para verse en persona: los textos pasan un filtro, y además puedes borrarlos tú.</li>
          </ul>
        </Fold>
      </div>
    </div>
  );
}
