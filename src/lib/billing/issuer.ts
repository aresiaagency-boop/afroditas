import "server-only";
import { env, isSimulation } from "@/lib/env";
import { DEMO_ISSUER } from "./demo-issuer.ts";
import type { InvoiceParty } from "./invoice";

/**
 * Quién factura. Los datos de la sociedad salen de variables de entorno (Vercel), no del código: el repositorio es
 * público. En demostración se usa una empresa inventada, para que ningún dato real salga en una factura de prueba.
 */
export type Issuer = InvoiceParty & {
  /** Datos registrales, para el aviso legal y el contrato. */
  registry: string;
  email: string;
  /** Quién firma por la sociedad. */
  representative: string;
  /** Cuenta donde se cobra por transferencia. Vacía si no se ha configurado. */
  iban: string;
  /** Identificador de acreedor SEPA. Vacío hasta que el banco lo asigne. */
  creditorId: string;
  /** Empresa inventada de la demostración: nada de lo que se emita con ella vale. */
  demo: boolean;
  /** Faltan datos obligatorios para emitir. */
  missing: string[];
};

const DEMO: Issuer = { ...DEMO_ISSUER, demo: true, missing: [] };

export function issuer(): Issuer {
  if (isSimulation) return DEMO;
  const raw = env.billingIssuerAddress ?? "";
  // Formato de BILLING_ISSUER_ADDRESS: «calle y número | código postal | ciudad».
  const [address = "", postalCode = "", city = ""] = raw.split("|").map((s) => s.trim());
  const missing = [
    !env.billingIssuerName && "BILLING_ISSUER_NAME",
    !env.billingIssuerNif && "BILLING_ISSUER_NIF",
    !address && "BILLING_ISSUER_ADDRESS",
  ].filter((x): x is string => !!x);
  return {
    name: env.billingIssuerName ?? "", taxId: env.billingIssuerNif ?? "", address, postalCode, city, country: "ES",
    registry: env.billingIssuerRegistry ?? "", email: env.billingIssuerEmail ?? "", representative: env.billingIssuerRepresentative ?? "",
    iban: env.billingIssuerIban ?? "", creditorId: env.sepaCreditorId ?? "", demo: false, missing,
  };
}
