import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Acuerdo de El Portal Rojo: el texto exacto que firman dos personas adultas y las huellas que lo protegen.
 *
 *  - Huella del documento: SHA-256 del texto. Si cambia una sola letra, la huella cambia.
 *  - Firma de cada parte: SHA-256 de «huella | quién | cuándo». La pone el servidor cuando esa persona,
 *    con su sesión abierta, pulsa «Firmo». Es una firma electrónica simple, no una firma con certificado.
 *  - Sello: HMAC-SHA256 con una clave del servidor sobre la huella y las dos firmas. Sirve para detectar
 *    que alguien haya tocado el registro en la base de datos.
 *
 * El acuerdo deja constancia de lo hablado. No obliga a nadie y no sustituye al consentimiento en el momento.
 */
export const AGREEMENT_VERSION = "portal-rojo-1";

export type AgreementInput = {
  id: string;
  createdAt: string;
  memberAlias: string;
  proAlias: string;
  practices: ReadonlyArray<{ name: string; line: string }>;
  limits: string;
  safeWord: string;
};

/** Texto canónico: mismas entradas, mismo texto, misma huella. Saltos de línea `\n`, sin espacios al final. */
export function buildAgreement(a: AgreementInput): string {
  const clean = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim();
  return [
    "ACUERDO DE EL PORTAL ROJO · AFRODITAS",
    `Versión: ${AGREEMENT_VERSION}`,
    `Identificador: ${a.id}`,
    `Fecha: ${a.createdAt}`,
    "",
    `Entre @${a.memberAlias} (Amado) y @${a.proAlias} (Amante), dos personas adultas que actúan por su propia voluntad.`,
    "",
    "Prácticas acordadas:",
    ...a.practices.map((p, i) => `${i + 1}. ${clean(p.name)}. ${clean(p.line)}`),
    "",
    `Límites que pone la Amante: ${clean(a.limits) || "los generales de cada práctica."}`,
    `Palabra de seguridad: «${clean(a.safeWord)}». La diga quien la diga, todo se detiene en el acto.`,
    "",
    "Lo que este acuerdo es:",
    "- Deja constancia de lo que los dos han hablado y aceptado.",
    "- No compromete a nadie a hacer nada: cualquiera puede decir que no antes o durante, y retirar este acuerdo cuando quiera.",
    "- No sustituye al consentimiento en el momento, que tiene que seguir existiendo todo el tiempo.",
    "- No fija precio ni cita: AFRODITAS no pone precio, no reserva y no cobra encuentros.",
  ].join("\n");
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function signatureFor(documentHash: string, userId: string, signedAtIso: string): string {
  return sha256Hex(`${documentHash}|${userId}|${signedAtIso}`);
}

export function sealFor(secret: Uint8Array, documentHash: string, memberSignature: string, proSignature: string): string {
  return createHmac("sha256", secret).update(`${documentHash}|${memberSignature}|${proSignature}`).digest("hex");
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export type AgreementRecord = {
  document: string;
  documentSha256: string;
  memberId: string;
  proId: string;
  memberSignedAt: string | null;
  memberSignature: string | null;
  proSignedAt: string | null;
  proSignature: string | null;
  seal: string | null;
};

export type AgreementCheck = {
  /** El texto guardado sigue dando la misma huella. */
  document: boolean;
  /** `null` si esa parte aún no ha firmado. */
  member: boolean | null;
  pro: boolean | null;
  /** `null` mientras no hayan firmado los dos. */
  seal: boolean | null;
  /** Todo lo que existe es coherente. */
  intact: boolean;
};

export function verifyAgreement(r: AgreementRecord, secret: Uint8Array): AgreementCheck {
  const document = same(sha256Hex(r.document), r.documentSha256);
  const member = r.memberSignature && r.memberSignedAt ? same(signatureFor(r.documentSha256, r.memberId, r.memberSignedAt), r.memberSignature) : null;
  const pro = r.proSignature && r.proSignedAt ? same(signatureFor(r.documentSha256, r.proId, r.proSignedAt), r.proSignature) : null;
  const seal = r.memberSignature && r.proSignature ? !!r.seal && same(sealFor(secret, r.documentSha256, r.memberSignature, r.proSignature), r.seal) : null;
  return { document, member, pro, seal, intact: document && member !== false && pro !== false && seal !== false };
}
