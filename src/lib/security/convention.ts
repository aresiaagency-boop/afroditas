import { createHmac, timingSafeEqual } from "node:crypto";
import { sha256Hex, signatureFor } from "./agreement.ts";

/**
 * Convenio de La Bóveda Roja: lo que una Amante firma con la casa antes de guardar material íntimo.
 *
 * Misma mecánica que el acuerdo de El Portal Rojo: texto exacto, huella SHA-256, firma de quien firma
 * («huella | quién | cuándo») y sello HMAC del servidor para detectar que alguien toque el registro.
 *
 * El convenio dice lo que el código hace. En concreto: ella decide quién ve cada pieza y cuánto tiempo, y puede
 * retirar una pieza o el convenio entero cuando quiera. Ninguna cláusula le quita ese derecho, y no puede
 * añadirse una que lo haga: el permiso para guardar la imagen íntima de alguien se puede retirar siempre.
 */
export const CONVENTION_VERSION = "boveda-roja-1";

export type ConventionInput = { id: string; createdAt: string; proAlias: string };

export const CONVENTION_CLAUSES: readonly string[] = [
  "Qué se guarda: los vídeos que yo grabe, o que acepte que se graben conmigo, dentro de El Portal Rojo. Se guardan en La Bóveda Roja de AFRODITAS y en ningún otro sitio de la casa.",
  "Quién lo ve: nadie, hasta que yo abra una pieza a una persona concreta y por un tiempo concreto. Solo puedo abrirla a un Amado con el que tenga match y que tenga El Portal Rojo activo. Cuando su paquete termina, deja de verla.",
  "Quién lo regala: solo yo. Un Amado puede pedirme una copia de lo que hemos creado juntos; yo decido si se la doy.",
  "Con quién se graba: con nadie que no lo sepa antes. Para grabar con un Amado hace falta un permiso de cámara que concedo yo, por unas horas, después de que él lo pida y acepte aparecer.",
  "Qué hace Dirección: revisa las piezas, puede cambiarles el título, ocultarlas o borrarlas si incumplen las reglas de la casa. No las enseña fuera de La Bóveda Roja, no las vende y no las usa en publicidad.",
  "Cómo se retira: puedo retirar cualquier pieza, o este convenio entero, cuando quiera y sin dar motivos. La pieza deja de verse en el acto y su archivo se borra. Queda solo el apunte de que existió y de que la retiré. Si en una pieza aparece un Amado, él también puede retirarla.",
  "Qué no es: grabar no se cobra ni se paga. AFRODITAS no pone precio a ninguna práctica, no reserva y no cobra encuentros. Mi comisión es solo por los paquetes de la casa que yo recomiende.",
  "Qué no entra: nada de lo que queda fuera de El Portal Rojo, nadie que no sea adulto y nadie que no haya aceptado aparecer.",
];

/** Texto canónico: mismas entradas, mismo texto, misma huella. */
export function buildConvention(c: ConventionInput): string {
  return [
    "CONVENIO DE LA BÓVEDA ROJA · AFRODITAS",
    `Versión: ${CONVENTION_VERSION}`,
    `Identificador: ${c.id}`,
    `Fecha: ${c.createdAt}`,
    "",
    `Yo, @${c.proAlias} (Amante), persona adulta que actúa por su propia voluntad, acuerdo con AFRODITAS lo siguiente:`,
    "",
    ...CONVENTION_CLAUSES.map((text, i) => `${i + 1}. ${text}`),
  ].join("\n");
}

export function conventionSeal(secret: Uint8Array, documentHash: string, signature: string): string {
  return createHmac("sha256", secret).update(`convenio|${documentHash}|${signature}`).digest("hex");
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export type ConventionRecord = { document: string; documentSha256: string; proId: string; signedAt: string; signature: string; seal: string };
export type ConventionCheck = { document: boolean; signature: boolean; seal: boolean; intact: boolean };

export function verifyConvention(r: ConventionRecord, secret: Uint8Array): ConventionCheck {
  const document = same(sha256Hex(r.document), r.documentSha256);
  const signature = same(signatureFor(r.documentSha256, r.proId, r.signedAt), r.signature);
  const seal = same(conventionSeal(secret, r.documentSha256, r.signature), r.seal);
  return { document, signature, seal, intact: document && signature && seal };
}
