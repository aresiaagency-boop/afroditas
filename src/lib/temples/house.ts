import { createHash } from "node:crypto";

/**
 * La cuenta de un Templo (un club) y su «casa»: la lista de Amantes que han aceptado figurar en él.
 *
 * Lo que un Templo puede hacer con su cuenta: llevar su ficha, poner su logotipo y sus datos de contacto, aceptar
 * su compromiso, invitar a una Amante y dejar de tenerla en su lista. Nada más.
 * Lo que no existe, a propósito: crear o usar la cuenta de una Amante, cobrarle algo o un porcentaje de lo que gana,
 * ver sus mensajes, sus deseos, el detalle de sus ingresos o su agenda, y escribir en su nombre.
 * Si el Templo gana algo es porque se lo paga AFRODITAS de su parte (`commission.ts`), nunca ella.
 */
export const HOUSE_TERMS_VERSION = "casa-2";

/** Lo que acepta la cuenta del Templo. Cada cláusula es una frase que se puede comprobar. */
export const HOUSE_TERMS = [
  "El Templo responde de su local: licencias, aforo, seguridad, hostelería y de todo lo que ocurre en él. AFRODITAS solo presta la red social y no gestiona el local.",
  "El nombre, el logotipo, la dirección, el teléfono, la web y el horario los publica el Templo, que responde de que son verdaderos y de que tiene derecho a usarlos.",
  "Cada Amante tiene su propia cuenta, que solo abre ella con su identidad. El Templo no crea, no usa y no pide la cuenta ni las claves de nadie.",
  "Una Amante figura en la casa solo si ella lo acepta, y deja de figurar en cuanto ella quiera, sin dar motivos y sin coste.",
  "El Templo no cobra a ninguna Amante por figurar, ni un porcentaje de lo que gane, dentro o fuera de la plataforma.",
  "AFRODITAS puede pagar al Templo una comisión por la actividad en la plataforma de las Amantes de su casa: planes de placer a distancia y cuota mensual. Sale de la parte de AFRODITAS; a la Amante no se le descuenta nada. No hay comisión sobre encuentros.",
  "El Templo no ve mensajes, deseos, acuerdos ni agenda de ninguna Amante, ni el detalle de sus ingresos: de la comisión solo ve el total de cada mes. No escribe ni contesta en nombre de nadie.",
  "Solo personas adultas. La edad y la identidad de cada Amante las comprueba AFRODITAS, no el Templo.",
  "AFRODITAS puede suspender la cuenta del Templo y su afiliación en cualquier momento.",
] as const;

export type HouseTermsInput = { slug: string; signer: string; acceptedAt: string };

/** Texto canónico del compromiso: mismas entradas, mismo texto, misma huella. */
export function buildHouseTerms(a: HouseTermsInput, version: string = HOUSE_TERMS_VERSION): string {
  const clean = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim();
  return [
    "COMPROMISO DE LA CASA · CUENTA DE TEMPLO · AFRODITAS",
    `Versión: ${version}`,
    `Templo: ${a.slug}`,
    `Responsable que lo acepta: ${clean(a.signer)}`,
    `Fecha: ${a.acceptedAt}`,
    "",
    ...HOUSE_TERMS.map((c, i) => `${i + 1}. ${c}`),
  ].join("\n");
}

export function houseTermsHash(a: HouseTermsInput, version: string = HOUSE_TERMS_VERSION): string {
  return createHash("sha256").update(buildHouseTerms(a, version), "utf8").digest("hex");
}

export function houseTermsIntact(a: HouseTermsInput, version: string | null, storedHash: string | null): boolean {
  return !!version && !!storedHash && version === HOUSE_TERMS_VERSION && houseTermsHash(a, version) === storedHash;
}

/* ── Logotipo ───────────────────────────────────────────────── */
export const LOGO_MAX_BYTES = 200 * 1024;
export type LogoMime = "image/png" | "image/jpeg" | "image/webp";

/**
 * Qué imagen es, mirando sus primeros bytes y no lo que diga el navegador. Solo PNG, JPEG o WebP:
 * un SVG puede llevar código dentro y no se admite.
 */
export function sniffLogo(bytes: Uint8Array): LogoMime | null {
  const at = (i: number) => bytes[i] ?? -1;
  if (bytes.length >= 8 && at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47 && at(4) === 0x0d && at(5) === 0x0a && at(6) === 0x1a && at(7) === 0x0a) return "image/png";
  if (bytes.length >= 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && at(0) === 0x52 && at(1) === 0x49 && at(2) === 0x46 && at(3) === 0x46 && at(8) === 0x57 && at(9) === 0x45 && at(10) === 0x42 && at(11) === 0x50) return "image/webp";
  return null;
}

export type LogoError = "empty" | "big" | "type";

export function checkLogo(bytes: Uint8Array): { ok: true; mime: LogoMime } | { ok: false; reason: LogoError } {
  if (bytes.length === 0) return { ok: false, reason: "empty" };
  if (bytes.length > LOGO_MAX_BYTES) return { ok: false, reason: "big" };
  const mime = sniffLogo(bytes);
  return mime ? { ok: true, mime } : { ok: false, reason: "type" };
}

/* ── Invitaciones ───────────────────────────────────────────── */
/** Si ella dice que no, o se va, el Templo no puede volver a invitarla hasta pasados estos días. */
export const REINVITE_AFTER_DAYS = 30;
/** Invitaciones sin contestar que un Templo puede tener a la vez. */
export const MAX_OPEN_INVITES = 20;

/** Teléfono tal como se guarda: cifras, espacios, +, paréntesis y guion. */
export const validPhone = (s: string) => /^[0-9 +()-]{0,24}$/.test(s) && (s === "" || s.replace(/\D/g, "").length >= 6);
/** Solo direcciones https, sin espacios. */
export const validWebsite = (s: string) => s === "" || (/^https:\/\/[^\s]+$/.test(s) && s.length <= 180);
