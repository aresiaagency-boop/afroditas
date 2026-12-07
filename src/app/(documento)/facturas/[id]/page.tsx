import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PrintButton } from "@/components/billing/print-button";
import s from "@/components/billing/sheet.module.css";
import { requireViewer } from "@/lib/auth/session";
import { lineVat, vatBreakdown } from "@/lib/billing/invoice";
import { prettyIban } from "@/lib/billing/iban";
import { formatEuros } from "@/lib/billing/plans";
import { getInvoice } from "@/lib/repos/invoices";

export const metadata: Metadata = { title: "Factura" };

const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });
const KIND = { completa: "Factura", simplificada: "Factura simplificada", rectificativa: "Factura rectificativa" } as const;
const money = (cents: number) => formatEuros(cents).replace(/ €$/, ",00 €").replace(/(,\d{2}),00 €$/, "$1 €");

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  // Solo su destinatario (si está emitida) y dirección. Para cualquier otra persona, esta factura no existe.
  const inv = await getInvoice(id, viewer);
  if (!inv) notFound();
  const where = (p: { address: string; postalCode: string; city: string; country: string }) => [p.address, [p.postalCode, p.city].filter(Boolean).join(" "), p.country !== "ES" ? p.country : ""].filter(Boolean).join(" · ");

  return (
    <main id="contenido" className={s.wrap}>
      <div className={s.bar}>
        <Link href={viewer.role === "admin" ? "/admin/facturacion" : "/pagos"} className="ld-btn" data-variant="ghost" data-size="sm">
          Volver
        </Link>
        <PrintButton />
      </div>
      <article className={s.sheet} data-invoice={inv.status} data-invoice-code={inv.code ?? ""}>
        <header className={s.head}>
          <div>
            <p className={s.brand}>{inv.issuer.name}</p>
            <p className={s.muted}>
              NIF {inv.issuer.taxId}
              <br />
              {where(inv.issuer)}
              {inv.issuer.registry && (
                <>
                  <br />
                  {inv.issuer.registry}
                </>
              )}
            </p>
          </div>
          <div>
            <h1>{KIND[inv.kind]}</h1>
            <p>
              <strong>{inv.code ?? "Sin número"}</strong>
              <br />
              <span className={s.muted}>
                {inv.issuedAt ? `Emitida el ${day.format(new Date(inv.issuedAt))}` : "Sin emitir"}
                <br />
                Operación: {day.format(new Date(`${inv.operationDate}T12:00:00Z`))}
              </span>
            </p>
          </div>
        </header>

        {inv.status === "draft" && <p className={s.draft}>BORRADOR. No tiene número ni validez hasta que se emita.</p>}
        {inv.kind === "rectificativa" && (
          <p>
            Rectifica la factura <strong>{inv.rectifiesCode}</strong>. Motivo: {inv.rectifyReason}
          </p>
        )}

        <div className={s.cols}>
          <div>
            <h2>Destinatario</h2>
            <p>
              <strong>{inv.customer.name}</strong>
              {inv.customer.taxId && (
                <>
                  <br />
                  NIF {inv.customer.taxId}
                </>
              )}
              {inv.customer.address && (
                <>
                  <br />
                  {where(inv.customer)}
                </>
              )}
            </p>
          </div>
          {(inv.paymentMethod || inv.issuer.iban) && (
            <div>
              <h2>Pago</h2>
              <p>
                {inv.paymentMethod || "Transferencia"}
                {inv.paymentRef && ` · ref. ${inv.paymentRef}`}
                {inv.issuer.iban && (
                  <>
                    <br />
                    <span className={s.muted}>Cuenta: {prettyIban(inv.issuer.iban)}</span>
                  </>
                )}
              </p>
            </div>
          )}
        </div>

        <table className={s.table}>
          <thead>
            <tr>
              <th scope="col">Concepto</th>
              <th scope="col" className={s.num}>
                Base
              </th>
              <th scope="col" className={s.num}>
                IVA
              </th>
              <th scope="col" className={s.num}>
                Importe
              </th>
            </tr>
          </thead>
          <tbody>
            {inv.lines.map((l) => (
              <tr key={l.concept}>
                <td>{l.concept}</td>
                <td className={s.num}>{money(l.baseCents)}</td>
                <td className={s.num}>{l.vatBps / 100} %</td>
                <td className={s.num}>{money(l.baseCents + lineVat(l))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className={s.totals}>
          <tbody>
            <tr>
              <td>Base imponible</td>
              <td className={s.num}>{money(inv.baseCents)}</td>
            </tr>
            {vatBreakdown(inv.lines).map((v) => (
              <tr key={v.vatBps}>
                <td>IVA {v.vatBps / 100} %</td>
                <td className={s.num}>{money(v.vatCents)}</td>
              </tr>
            ))}
            <tr>
              <td>Total</td>
              <td className={s.num} data-invoice-total>
                {money(inv.totalCents)}
              </td>
            </tr>
          </tbody>
        </table>

        {inv.hash && (
          <p className={s.note}>
            Huella SHA-256 de esta factura: {inv.hash}
            {inv.intact === false && " · ATENCIÓN: el registro no coincide con su huella."}
          </p>
        )}
      </article>
    </main>
  );
}
