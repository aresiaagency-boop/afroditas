/**
 * La sociedad inventada de la demostración. Vive en un archivo sin dependencias porque la usan a la vez la
 * aplicación y los datos de ejemplo. Nada de lo que se emita con ella vale.
 */
export const DEMO_ISSUER = {
  name: "EMPRESA DE DEMOSTRACIÓN, S.L.",
  taxId: "B00000000",
  address: "Calle de Ejemplo 1",
  postalCode: "00000",
  city: "Ciudad de Ejemplo",
  country: "ES",
  registry: "Registro Mercantil de Ejemplo, hoja EJ-000000",
  email: "facturacion@example.com",
  representative: "Persona de Ejemplo",
  iban: "ES0000000000000000000000",
  creditorId: "",
} as const;
