import type { Metadata } from "next";
import Link from "next/link";
import { AcceptContractForm, BillingProfileForm, CancelPaymentButton, CopyButton, MandateForm, PayButtons, RevokeMandateButton, type PayTarget } from "@/components/billing/billing-forms";
import { Fold, ShineTitle, toneForRole } from "@/components/diamond";
import { requireRole } from "@/lib/auth/session";
import { MANDATE_AUTHORIZATION } from "@/lib/billing/contract";
import { maskIban, prettyIban } from "@/lib/billing/iban";
import { issuer } from "@/lib/billing/issuer";
import { formatEuros, VAT_BPS } from "@/lib/billing/plans";
import { bizumEnabled, redsysConfig } from "@/lib/integrations/redsys-config";
import { getBillingProfile, listUserInvoices } from "@/lib/repos/invoices";
import { getAcceptance, getMandate, payablesOf } from "@/lib/repos/payments";

export const metadata: Metadata = { title: "Pagos y facturas" };

const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });
const cents = (n: number) => (n / 100).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const KIND = { completa: "Factura", simplificada: "Factura simplificada", rectificativa: "Rectificativa" } as const;

/** Lo que cada persona paga a la plataforma, cómo lo paga, su contrato, su domiciliación y sus facturas. */
export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ pago?: string; error?: string }> }) {
  const viewer = await requireRole("member", "professional");
  const { pago, error } = await searchParams;
  const tone = toneForRole(viewer.role);
  const i = issuer();
  const [due, acceptance, mandate, profile, invoices] = await Promise.all([payablesOf(viewer.id), getAcceptance(viewer.id), getMandate(viewer.id), getBillingProfile(viewer.id), listUserInvoices(viewer.id)]);
  const card = !!redsysConfig();
  const bizum = bizumEnabled();
  const sepaLive = !!i.creditorId;

  return (
    <div data-payments>
      <p className="eyebrow">Tu cuenta · dinero</p>
      <ShineTitle tone={tone} className="mt-2 text-5xl sm:text-6xl">
        Pagos y <span className="display-italic">facturas</span>
      </ShineTitle>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">
        Aquí pagas lo que contratas en la plataforma y guardas tus facturas. Todos los precios llevan el IVA aparte ({VAT_BPS / 100} %). Cobra y factura: {i.name}
      </p>
      {pago === "ok" && (
        <p role="status" className="mt-4 rounded-2xl p-3.5 ring-1 ring-white/15" data-pay-result="ok">
          El banco ha aceptado el pago. En cuanto nos llegue su aviso, lo verás aplicado aquí.
        </p>
      )}
      {(pago === "ko" || error) && (
        <p role="alert" className="mt-4 rounded-2xl p-3.5 text-[#ff9ad1] ring-1 ring-[#ff9ad1]/40" data-pay-result="ko">
          {error ?? "El pago no se ha completado. No se ha cobrado nada: puedes intentarlo otra vez o pagar por transferencia."}
        </p>
      )}

      <div className="mt-6 grid gap-3">
        <Fold open={due.length > 0} tone={due.length ? "ferrari" : "pink"} title="Pendiente de pago" hint={due.length ? "Elige cómo pagarlo" : "No debes nada"} value={due.length || undefined}>
          {due.length === 0 ? (
            <>
              <p className="text-[var(--ink-soft)]">
                No tienes nada pendiente. Cuando pidas un paquete{viewer.role === "member" && " o una Amante acepte un plan que le pidas"}, aparecerá aquí con sus formas de pago.
              </p>
              <p className="mt-3">
                <Link href="/membresias" className="ld-btn" data-size="sm">
                  Ver membresías
                </Link>
              </p>
            </>
          ) : (
            <ul className="grid gap-3">
              {due.map((d) => {
                const target: PayTarget = d.purpose === "paquete" ? { purpose: "paquete", planId: d.planId! } : { purpose: "plan", orderId: d.orderId! };
                const byTransfer = d.payment?.method === "transferencia";
                return (
                  <li key={d.orderId ?? d.planId} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-payable={d.purpose}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">{d.label}</p>
                      <p className="data text-lg" data-payable-total>
                        {cents(d.totalCents)} €
                      </p>
                    </div>
                    <p className="mt-1 text-sm text-[var(--ink-soft)]">
                      {formatEuros(d.baseCents)} + IVA {cents(d.totalCents - d.baseCents)} €
                    </p>
                    {byTransfer && d.payment && (
                      <div className="mt-3 rounded-xl bg-white/5 p-3.5" data-transfer={d.payment.code}>
                        <p className="text-sm text-[var(--ink-soft)]">Haz una transferencia desde tu banco con estos datos, tal cual:</p>
                        <dl className="mt-2 grid gap-2 text-sm">
                          {[
                            ["Beneficiario", i.name, i.name],
                            ["IBAN", i.iban ? prettyIban(i.iban) : "Pendiente de configurar", i.iban],
                            ["Importe exacto", `${cents(d.totalCents)} €`, cents(d.totalCents)],
                            ["Concepto", d.payment.code, d.payment.code],
                          ].map(([label, shown, copy]) => (
                            <div key={label} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                              <dt className="text-[var(--ink-faint)]">{label}</dt>
                              <dd className="flex min-w-0 items-center gap-2">
                                <span className="data min-w-0 [overflow-wrap:anywhere]" data-transfer-field={label}>
                                  {shown}
                                </span>
                                {copy && <CopyButton value={copy} label={label!} />}
                              </dd>
                            </div>
                          ))}
                        </dl>
                        <p className="mt-3 text-sm text-[var(--ink-soft)]">
                          El concepto es tu referencia: con él y el importe exacto casamos tu pago. Una transferencia normal tarda hasta un día hábil; una inmediata, segundos.
                          {i.demo && " En esta demostración la cuenta es inventada: no transfieras nada."}
                        </p>
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <PayButtons target={target} card={card} bizum={bizum} current={d.payment?.method ?? null} />
                      {d.payment && <CancelPaymentButton code={d.payment.code} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Fold>

        <Fold tone="pink" title="Formas de pago" hint={card ? "Transferencia, tarjeta y Bizum" : "Hoy, transferencia bancaria"}>
          <ul className="grid gap-2 text-[var(--ink-soft)]">
            <li>
              <strong className="text-[var(--ink)]">Transferencia bancaria.</strong> Activa. Cada pago lleva una referencia única que escribes en el concepto.
            </li>
            <li>
              <strong className="text-[var(--ink)]">Bizum.</strong> {bizum ? "Activo: pagas desde la app de tu banco." : "Todavía no. Para un negocio, Bizum va dentro del TPV virtual del banco, y el banco aún no lo ha activado."}
            </li>
            <li>
              <strong className="text-[var(--ink)]">Tarjeta.</strong> {card ? "Activa, en la pasarela del banco. AFRODITAS no ve ni guarda el número de tu tarjeta." : "Todavía no: depende del mismo TPV virtual."}
            </li>
            <li>
              <strong className="text-[var(--ink)]">Domiciliación.</strong> {sepaLive ? "Activa para quien firme la orden." : "Puedes dejar la orden firmada. No se cargará nada hasta que el banco active los adeudos, y te avisaremos antes del primero."}
            </li>
          </ul>
        </Fold>

        <Fold open={!acceptance} tone="pink" title="Tu contrato" hint={acceptance ? `Aceptado el ${day.format(new Date(acceptance.acceptedAt))}` : "Pendiente de aceptar"}>
          <p className="max-w-[62ch] text-[var(--ink-soft)]">
            El contrato dice qué pagas, a quién, cómo te das de baja y qué no hace nunca la plataforma. Léelo entero antes de aceptarlo; puedes imprimirlo o guardarlo en PDF.
          </p>
          <p className="mt-3">
            <Link href="/contrato" className="ld-btn" data-size="sm">
              Leer el contrato
            </Link>
          </p>
          {acceptance ? (
            <p className="mt-3 text-sm text-[var(--ink-faint)] [overflow-wrap:anywhere]" data-contract-accepted>
              Huella del texto que aceptaste: {acceptance.documentSha256}
            </p>
          ) : (
            <div className="mt-4">
              <AcceptContractForm />
            </div>
          )}
        </Fold>

        <Fold tone="pink" title="Datos de facturación" hint={profile?.taxId ? "Completos" : "Opcionales hasta 400 €"}>
          <p className="mb-4 max-w-[62ch] text-[var(--ink-soft)]">
            Hasta 400 € (IVA incluido) la factura puede ser simplificada y no necesita tus datos. Por encima, o si quieres una factura completa, hacen falta tu nombre, NIF y
            domicilio. Solo los ve Dirección, para emitir tus facturas.
          </p>
          <BillingProfileForm profile={profile ?? { legalName: "", taxId: "", address: "", postalCode: "", city: "", country: "ES" }} />
        </Fold>

        <Fold tone="pink" title="Domiciliación bancaria" hint={mandate ? `Orden firmada · cuenta ${maskIban(mandate.country, mandate.ibanLast4)}` : "Opcional"}>
          {mandate ? (
            <div data-mandate="signed">
              <p className="text-[var(--ink-soft)]">
                Referencia <span className="data">{mandate.reference}</span> · titular {mandate.holder} · firmada el {day.format(new Date(mandate.signedAt))}.
                {!sepaLive && " El banco aún no ha activado los adeudos: hoy no se carga nada en tu cuenta."}
              </p>
              <p className="mt-2 text-sm text-[var(--ink-soft)]">Puedes revocarla cuando quieras, y pedir a tu banco la devolución de un cargo en las ocho semanas siguientes.</p>
              <div className="ld-actions mt-3">
                <Link href="/contrato" className="ld-btn" data-size="sm">
                  Ver la orden firmada
                </Link>
                <RevokeMandateButton />
              </div>
            </div>
          ) : acceptance ? (
            <div data-mandate="none">
              <p className="mb-4 max-w-[62ch] text-[var(--ink-soft)]">
                Con la orden firmada, la cuota de lo que contrates se carga sola en tu cuenta cada mes. Es opcional: siempre puedes pagar por transferencia.
              </p>
              <MandateForm holder={profile?.legalName ?? ""} />
              <p className="mt-4 text-sm text-[var(--ink-faint)]">{MANDATE_AUTHORIZATION}</p>
            </div>
          ) : (
            <p className="text-[var(--ink-soft)]" data-mandate="blocked">
              La orden de domiciliación es un anexo del contrato. Acepta primero el contrato y vuelve aquí.
            </p>
          )}
        </Fold>

        <Fold tone="pink" title="Tus facturas" hint={invoices.length ? "Para ver, imprimir o guardar" : "Aún no tienes ninguna"} value={invoices.length || undefined}>
          {invoices.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Cuando Dirección emita una factura a tu nombre, aparecerá aquí y recibirás un aviso.</p>
          ) : (
            <ul className="grid gap-2">
              {invoices.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3.5 ring-1 ring-white/10" data-my-invoice={f.code}>
                  <p className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="data font-semibold">{f.code}</span>{" "}
                    <span className="text-[var(--ink-faint)]">
                      · {KIND[f.kind]} · {day.format(new Date(f.issuedAt!))}
                    </span>
                  </p>
                  <div className="flex items-center gap-3">
                    <span className="data">{cents(f.totalCents)} €</span>
                    <Link href={`/facturas/${f.id}`} className="ld-btn" data-size="sm">
                      Ver
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Fold>
      </div>
    </div>
  );
}
