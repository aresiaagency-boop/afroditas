import type { Metadata } from "next";
import Link from "next/link";
import { DraftButtons, PrepareInvoiceForm, ReceivedButton, RectifyButton, StatementForm } from "@/components/billing/billing-forms";
import { DiamondDashboard, DiamondStat, Fold, ShineTitle } from "@/components/diamond";
import { requireRole } from "@/lib/auth/session";
import { quarterOf } from "@/lib/billing/invoice";
import { maskIban, prettyIban } from "@/lib/billing/iban";
import { issuer } from "@/lib/billing/issuer";
import { formatEuros, PLANS } from "@/lib/billing/plans";
import { bizumEnabled, redsysConfig } from "@/lib/integrations/redsys-config";
import { billableOrders, listInvoices, vatByQuarter } from "@/lib/repos/invoices";
import { listMandates, listPayments } from "@/lib/repos/payments";

export const metadata: Metadata = { title: "Facturación" };

const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Madrid" });
const cents = (n: number) => (n / 100).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const KIND = { completa: "Completa", simplificada: "Simplificada", rectificativa: "Rectificativa" } as const;
const METHOD = { transferencia: "Transferencia", bizum: "Bizum", tarjeta: "Tarjeta", domiciliacion: "Domiciliación" } as const;
const VIA = { manual: "a mano", extracto: "por extracto", tpv: "por el TPV" } as const;

/** Dirección: cobros, extracto del banco, facturas (borrador, emisión, rectificativa), IVA por trimestre y domiciliaciones. */
export default async function AdminInvoicingPage() {
  await requireRole("admin");
  const i = issuer();
  const [invoices, payments, mandates, quarters, billable] = await Promise.all([listInvoices(), listPayments(), listMandates(), vatByQuarter(), billableOrders()]);
  const today = new Date().toISOString().slice(0, 10);
  const drafts = invoices.filter((f) => f.status === "draft");
  const issued = invoices.filter((f) => f.status === "issued");
  const pending = payments.filter((p) => p.status === "pending");
  const closed = payments.filter((p) => p.status !== "pending");
  const now = quarters.find((q) => q.quarter === quarterOf(today));
  const tpv = redsysConfig();
  const broken = issued.filter((f) => f.intact === false).length;
  const liveMandates = mandates.filter((m) => !m.revokedAt).length;
  const state = [
    { name: "Datos de la sociedad", ok: i.missing.length === 0, detail: i.demo ? "Demostración: sociedad inventada. Nada de lo que emitas aquí vale." : i.missing.length ? `Faltan en el servidor: ${i.missing.join(", ")}` : `${i.name} · NIF ${i.taxId}` },
    { name: "Transferencia", ok: !!i.iban && !i.demo, detail: i.demo ? "Demostración: cuenta inventada." : i.iban ? `Cuenta ${prettyIban(i.iban)}` : "Falta BILLING_ISSUER_IBAN: las personas no ven a qué cuenta pagar." },
    { name: "Tarjeta (TPV virtual)", ok: !!tpv, detail: tpv ? `Comercio ${tpv.merchantCode} · entorno ${tpv.env === "live" ? "real" : "de pruebas"}` : "Sin contratar. El banco tiene que dar el código de comercio, el terminal y la clave." },
    { name: "Bizum", ok: bizumEnabled(), detail: bizumEnabled() ? "Activo dentro del TPV." : "Va dentro del TPV virtual y el banco lo activa aparte. Pide su aceptación por escrito para esta actividad." },
    { name: "Domiciliación SEPA", ok: !!i.creditorId, detail: i.creditorId ? `Identificador de acreedor ${i.creditorId}` : "Falta el identificador de acreedor (SEPA_CREDITOR_ID), que asigna el banco al contratar la emisión de adeudos. Las órdenes se pueden ir firmando." },
  ];

  return (
    <div data-admin-invoicing>
      <p className="eyebrow">
        <Link href="/admin" className="underline-offset-4 hover:underline">
          Administración
        </Link>{" "}
        · facturas y cobros
      </p>
      <ShineTitle tone="plasma" className="mt-2 text-5xl sm:text-6xl">
        <span className="display-italic">Facturación</span>
      </ShineTitle>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">
        Cada cobro deja preparado su borrador. Tú lo revisas y lo emites: al emitirse recibe su número, correlativo y sin huecos, y ya no se edita ni se borra; se corrige con una
        rectificativa. Este registro no es un sistema VERI*FACTU certificado: confírmalo con la gestoría antes de la fecha en que sea obligatorio.
      </p>

      <DiamondDashboard className="mt-5">
        <DiamondStat className="md:col-span-3" label="Cobros por recibir" value={pending.length} detail={formatEuros(pending.reduce((s, p) => s + p.amountCents, 0))} live={pending.length > 0} />
        <DiamondStat className="md:col-span-3" label="Borradores" value={drafts.length} detail="Sin número hasta emitir" />
        <DiamondStat className="md:col-span-3" label={`Base ${quarterOf(today)}`} value={`${cents(now?.baseCents ?? 0)} €`} detail={`${now?.invoices ?? 0} facturas emitidas`} />
        <DiamondStat className="md:col-span-3" label={`IVA repercutido ${quarterOf(today)}`} value={`${cents(now?.vatCents ?? 0)} €`} detail="Para la liquidación trimestral" />
      </DiamondDashboard>

      <div className="mt-6 grid gap-3">
        <Fold open={state.some((s) => !s.ok)} tone="lilac" title="Estado" hint="Quién factura y qué formas de pago están activas" value={`${state.filter((s) => s.ok).length} de ${state.length}`}>
          <ul className="grid gap-2">
            {state.map((s) => (
              <li key={s.name} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 rounded-2xl p-3.5 ring-1 ring-white/10" data-billing-state={s.ok ? "ok" : "falta"}>
                <p className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-semibold">{s.name}</span> <span className="text-[var(--ink-soft)]">· {s.detail}</span>
                </p>
                <span className="ld-chip" data-tone={s.ok ? undefined : "live"}>
                  {s.ok ? "Activo" : "Pendiente"}
                </span>
              </li>
            ))}
          </ul>
        </Fold>

        <Fold open={pending.length > 0} tone={pending.length ? "ferrari" : "lilac"} title="Cobros por recibir" hint={pending.length ? "Cásalos con el extracto o márcalos a mano" : "Ninguno espera"} value={pending.length || undefined}>
          {pending.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Nadie tiene un pago abierto.</p>
          ) : (
            <ul className="grid gap-3">
              {pending.map((p) => (
                <li key={p.code} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-pending-payment={p.code}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="font-semibold">{p.label}</span> <span className="text-[var(--ink-faint)]">· @{p.alias}</span>
                    </p>
                    <span className="data">{cents(p.amountCents)} €</span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    {METHOD[p.method]} · concepto <span className="data">{p.code}</span> · abierto el {day.format(new Date(p.createdAt))}
                  </p>
                  {p.orphan && <p className="mt-1 text-sm text-[#ff9ad1]">Ya no se espera este cobro (pedido cancelado o solicitud cerrada). Si el dinero entra, hay que devolverlo.</p>}
                  <div className="ld-actions mt-3">
                    <ReceivedButton code={p.code} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold tone="lilac" title="Extracto del banco" hint="Sube el Cuaderno 43 y los cobros se casan solos">
          <p className="mb-4 max-w-[62ch] text-[var(--ink-soft)]">
            Descarga el extracto de la cuenta en formato Cuaderno 43 (Q43) desde la banca en línea y súbelo aquí. Se da por cobrado solo lo que lleva una referencia abierta en el
            concepto y el importe exacto. Lo demás no se toca. El fichero no se guarda.
          </p>
          <StatementForm />
        </Fold>

        <Fold tone="lilac" title="Preparar una factura" hint="Un borrador a mano, cuando no viene de un cobro">
          <PrepareInvoiceForm
            today={today}
            plans={Object.values(PLANS).map((p) => ({ id: p.id, name: p.name }))}
            billable={billable.map((b) => ({ orderId: b.orderId, label: `${b.title} · @${b.memberAlias} · ${formatEuros(b.baseCents)} + IVA` }))}
          />
        </Fold>

        <Fold open={drafts.length > 0} tone={drafts.length ? "ferrari" : "lilac"} title="Borradores" hint={drafts.length ? "Revísalos y emítelos" : "No hay ninguno"} value={drafts.length || undefined}>
          {drafts.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Cuando entre un cobro, su borrador aparecerá aquí.</p>
          ) : (
            <ul className="grid gap-3">
              {drafts.map((f) => (
                <li key={f.id} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-draft={f.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="font-semibold">{f.customer.name}</span> <span className="text-[var(--ink-faint)]">· {f.lines[0]?.concept}</span>
                    </p>
                    <span className="data">{cents(f.totalCents)} €</span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    Base {cents(f.baseCents)} € + IVA {cents(f.vatCents)} € · operación {f.operationDate}
                    {f.paymentRef && <> · cobro {f.paymentRef}</>}
                  </p>
                  <div className="ld-actions mt-3">
                    <DraftButtons id={f.id} />
                    <Link href={`/facturas/${f.id}`} className="ld-btn" data-variant="ghost" data-size="sm">
                      Ver el borrador
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold tone={broken ? "ferrari" : "lilac"} title="Facturas emitidas" hint={broken ? `${broken} no coinciden con su huella` : issued.length ? "Con su número y su huella" : "Aún no hay ninguna"} value={issued.length || undefined}>
          {issued.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Todavía no has emitido ninguna factura.</p>
          ) : (
            <ul className="grid gap-2">
              {issued.map((f) => (
                <li key={f.id} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-issued={f.code}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="data font-semibold">{f.code}</span>{" "}
                      <span className="text-[var(--ink-faint)]">
                        · {KIND[f.kind]} · {f.customer.name} · {day.format(new Date(f.issuedAt!))}
                      </span>
                    </p>
                    <span className="data">{cents(f.totalCents)} €</span>
                  </div>
                  {(f.rectifiesCode || f.rectified || f.intact === false) && (
                    <p className="mt-1 text-sm text-[var(--ink-soft)]">
                      {f.rectifiesCode && `Rectifica ${f.rectifiesCode}. `}
                      {f.rectified && "Tiene una rectificativa. "}
                      {f.intact === false && "El registro no coincide con su huella: alguien lo ha tocado fuera de la aplicación."}
                    </p>
                  )}
                  <div className="ld-actions mt-3">
                    <Link href={`/facturas/${f.id}`} className="ld-btn" data-size="sm">
                      Ver e imprimir
                    </Link>
                    {f.kind !== "rectificativa" && !f.rectified && <RectifyButton id={f.id} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold tone="lilac" title="IVA por trimestre" hint="Base y cuota de lo emitido, para la gestoría">
          {quarters.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Sin facturas emitidas no hay nada que sumar.</p>
          ) : (
            <ul className="grid gap-2" data-vat-table>
              {quarters.map((q) => (
                <li key={q.quarter} className="rounded-2xl p-3.5 ring-1 ring-white/10">
                  <p className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold">{q.quarter}</span>
                    <span className="text-sm text-[var(--ink-faint)]">{q.invoices} facturas</span>
                  </p>
                  <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
                    {[
                      ["Base", q.baseCents],
                      ["IVA", q.vatCents],
                      ["Total", q.totalCents],
                    ].map(([label, value]) => (
                      <div key={label} className="flex items-baseline justify-between gap-3 sm:block">
                        <dt className="text-[var(--ink-faint)]">{label}</dt>
                        <dd className="data">{cents(value as number)} €</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold tone="lilac" title="Domiciliaciones" hint={liveMandates ? "Órdenes firmadas, con la cuenta enmascarada" : "Nadie ha firmado una orden"} value={liveMandates || undefined}>
          {mandates.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Cuando alguien firme su orden de domiciliación, aparecerá aquí.</p>
          ) : (
            <>
              <ul className="grid gap-2">
                {mandates.map((m) => (
                  <li key={m.reference} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-mandate-row={m.revokedAt ? "revocada" : "viva"}>
                    <p className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="data font-semibold">{m.reference}</span> <span className="text-[var(--ink-faint)]">· @{m.alias} · {m.holder}</span>
                    </p>
                    <p className="mt-1 text-sm text-[var(--ink-soft)]">
                      {maskIban(m.country, m.ibanLast4)} · firmada el {day.format(new Date(m.signedAt))}
                      {m.revokedAt && ` · revocada el ${day.format(new Date(m.revokedAt))}`}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="mt-4 max-w-[62ch] text-sm text-[var(--ink-soft)]">
                Para preparar la remesa en la banca en línea necesitas las cuentas completas. La descarga las saca descifradas y queda apuntada en la auditoría con tu nombre.
              </p>
              <p className="mt-3">
                <a href="/api/admin/mandatos" className="ld-btn" data-size="sm" download>
                  Descargar las órdenes vivas (CSV)
                </a>
              </p>
            </>
          )}
        </Fold>

        <Fold tone="lilac" title="Cobros cerrados" hint="Cobrados, anulados y rechazados" value={closed.length || undefined}>
          {closed.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Aún no se ha cerrado ningún cobro.</p>
          ) : (
            <ul className="grid gap-2">
              {closed.map((p) => (
                <li key={p.code} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-closed-payment={p.status}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="font-semibold">{p.label}</span> <span className="text-[var(--ink-faint)]">· @{p.alias}</span>
                    </p>
                    <span className="data">{cents(p.amountCents)} €</span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    {p.status === "paid" ? `Cobrado ${p.settledVia ? VIA[p.settledVia as keyof typeof VIA] : ""} el ${day.format(new Date(p.paidAt!))}${p.settledRef ? ` · ${p.settledRef}` : ""}` : p.status === "cancelled" ? "Anulado por la persona" : "Rechazado"}
                    {" · "}
                    <span className="data">{p.code}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Fold>
      </div>
    </div>
  );
}
