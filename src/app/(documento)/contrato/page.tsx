import type { Metadata } from "next";
import Link from "next/link";
import { PrintButton } from "@/components/billing/print-button";
import s from "@/components/billing/sheet.module.css";
import { requireRole } from "@/lib/auth/session";
import { CONTRACT_VERSION, contractClauses, contractParties, MANDATE_AUTHORIZATION } from "@/lib/billing/contract";
import { issuer } from "@/lib/billing/issuer";
import { getAcceptance, getMandate } from "@/lib/repos/payments";

export const metadata: Metadata = { title: "Contrato" };

const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });

/** El contrato de quien mira, para leerlo e imprimirlo, con su anexo de domiciliación si lo ha firmado. */
export default async function ContractPage() {
  const viewer = await requireRole("member", "professional");
  const role = viewer.role === "professional" ? "professional" : "member";
  const i = issuer();
  const [acceptance, mandate] = await Promise.all([getAcceptance(viewer.id), getMandate(viewer.id)]);

  return (
    <main id="contenido" className={s.wrap}>
      <div className={s.bar}>
        <Link href="/pagos" className="ld-btn" data-variant="ghost" data-size="sm">
          Volver
        </Link>
        <PrintButton />
      </div>
      <article className={s.sheet} data-contract={acceptance ? "accepted" : "pending"}>
        <header className={s.head}>
          <div>
            <p className={s.brand}>{i.name}</p>
            <p className={s.muted}>NIF {i.taxId}</p>
          </div>
          <div>
            <h1>Contrato de uso de AFRODITAS</h1>
            <p className={s.muted}>
              {role === "professional" ? "Amante" : "Amado"} · versión {CONTRACT_VERSION}
            </p>
          </div>
        </header>
        {i.demo && <p className={s.draft}>DEMOSTRACIÓN. La sociedad que figura es inventada: este documento no vale.</p>}

        <h2>Partes</h2>
        {contractParties(i, role, viewer.alias).map((p) => (
          <p key={p}>{p}</p>
        ))}

        {contractClauses(role).map((c, n) => (
          <section key={c.title} className={s.clause}>
            <h3>
              {n + 1}. {c.title}
            </h3>
            {c.body.map((b) => (
              <p key={b}>{b}</p>
            ))}
          </section>
        ))}

        <p className={s.note}>
          {acceptance
            ? `Aceptado por @${viewer.alias} el ${day.format(new Date(acceptance.acceptedAt))}. Huella SHA-256 del texto aceptado: ${acceptance.documentSha256}. ${acceptance.intact ? "Firma y sello comprobados." : "ATENCIÓN: el registro no coincide con su sello."}`
            : "Todavía no has aceptado este contrato. Se acepta en Pagos y facturas."}
        </p>

        <section className={s.clause}>
          <h2>Anexo · Orden de domiciliación de adeudo directo SEPA</h2>
          {mandate ? (
            <>
              <p>
                Referencia de la orden: <strong>{mandate.reference}</strong>
                <br />
                Acreedor: {i.name} · identificador {i.creditorId || "pendiente de asignación por la entidad del acreedor"}
                <br />
                Titular de la cuenta: {mandate.holder}
                <br />
                IBAN: {mandate.country}•• •••• •••• •••• {mandate.ibanLast4}
                <br />
                Tipo de pago: {mandate.recurrent ? "recurrente" : "único"} · firmada el {day.format(new Date(mandate.signedAt))}
              </p>
              <p>{MANDATE_AUTHORIZATION}</p>
              <p className={s.note}>
                Huella SHA-256 de la orden firmada: {mandate.documentSha256}. {mandate.intact ? "Firma y sello comprobados." : "ATENCIÓN: el registro no coincide con su sello."}
              </p>
            </>
          ) : (
            <>
              <p>No has firmado ninguna orden de domiciliación. Es opcional: puedes pagar por transferencia.</p>
              <p className={s.muted}>{MANDATE_AUTHORIZATION}</p>
            </>
          )}
        </section>
      </article>
    </main>
  );
}
