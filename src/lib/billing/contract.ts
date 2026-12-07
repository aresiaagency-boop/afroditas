import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Contrato de la plataforma y orden de domiciliación SEPA.
 *
 * El contrato es el texto exacto que acepta cada persona, según sea Amado o Amante. La orden de domiciliación es el
 * mandato de adeudo directo SEPA (esquema básico): autoriza a la sociedad a cargar en su cuenta lo que deba.
 *
 * Los dos se aceptan dentro de la app con la sesión abierta y quedan con su huella SHA-256, la firma de quien acepta
 * («huella | quién | cuándo») y un sello del servidor, igual que los acuerdos de El Portal Rojo.
 *
 * BORRADOR: este texto describe lo que hace la app, pero no lo ha revisado un abogado. Antes de usarlo con clientes
 * reales tiene que pasar por revisión jurídica (consumo, protección de datos y servicios de pago).
 */
export const CONTRACT_VERSION = "contrato-2026-12";
export const MANDATE_VERSION = "mandato-sepa-core-1";

export type ContractRole = "member" | "professional";
export type ContractIssuer = { name: string; taxId: string; address: string; postalCode: string; city: string; registry: string; email: string; representative: string; creditorId: string };
export type Clause = { title: string; body: readonly string[] };

const where = (i: ContractIssuer) => [i.address, [i.postalCode, i.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

const COMMON_BEFORE: readonly Clause[] = [
  {
    title: "Objeto",
    body: [
      "La Sociedad da a la persona usuaria acceso a AFRODITAS, una red social para personas adultas, con las funciones del paquete que tenga contratado en cada momento.",
      "AFRODITAS enseña afinidad entre personas y abre una conversación entre ellas. La Sociedad no pone precio, no reserva, no negocia y no cobra encuentros entre personas usuarias, y no es parte de lo que ellas acuerden entre sí.",
    ],
  },
  {
    title: "Quién puede usarla",
    body: [
      "Solo personas mayores de 18 años. La persona usuaria declara que lo es y que los datos que da son verdaderos.",
      "La cuenta es personal y se abre con la identidad de Google de cada persona. La Sociedad no pide ni guarda contraseñas.",
    ],
  },
];

const MEMBER: readonly Clause[] = [
  {
    title: "Paquetes",
    body: [
      "El Amado puede contratar los paquetes publicados en «Membresías». Cada paquete es una cuota mensual por usar la plataforma; lo que abre cada uno se indica allí.",
      "Ningún paquete garantiza un match, una respuesta ni un encuentro. Se paga por usar la plataforma, nunca por un encuentro ni por una práctica.",
    ],
  },
  {
    title: "Planes de placer",
    body: [
      "Son contenidos y servicios a distancia que ofrece cada Amante a su precio (una pieza a medida, un audio, una carta, una sesión de rol por mensajes). Nunca son una cita.",
      "El Amado paga el plan a la Sociedad. La Amante lo entrega dentro de la aplicación y el Amado confirma que lo ha recibido. Si hay un problema antes de confirmarlo, la Sociedad puede devolver el importe.",
    ],
  },
];

const PROFESSIONAL: readonly Clause[] = [
  {
    title: "Independencia de la Amante",
    body: [
      "La Amante usa la plataforma por cuenta propia y con plena libertad: decide si aparece, qué ofrece, a qué precio, con quién habla y cuándo lo deja. No hay relación laboral, ni exclusividad, ni horarios, ni objetivos, y la Sociedad no dirige ni organiza su actividad.",
      "Su perfil no se enseña a nadie hasta que la Sociedad ha comprobado su mayoría de edad e identidad con documentación.",
    ],
  },
  {
    title: "Cuota y planes de placer",
    body: [
      "La Amante paga la cuota mensual del paquete «Diosa Gestión» por las herramientas de la plataforma.",
      "Puede ofrecer planes de placer, que son solo contenidos y servicios a distancia, al precio que ella fije. La Sociedad cobra el plan al Amado, se queda como máximo el 20 % del precio sin IVA por el uso de la plataforma y abona el resto a la Amante cuando han pasado 14 días desde que el Amado confirma la entrega.",
      "Cada parte emite las facturas que le correspondan según la normativa del IVA.",
    ],
  },
  {
    title: "Comisiones y material",
    body: [
      "La Amante puede recomendar paquetes de la casa. Si el Amado confirma la recomendación y el paquete se activa, cobra una comisión de hasta el 10 % del precio sin IVA de ese paquete. No hay comisión de ningún tipo sobre encuentros.",
      "El material íntimo que guarde en la plataforma se rige por su convenio de La Bóveda Roja: ella decide quién lo ve y cuánto tiempo, y puede retirarlo siempre. Los contenidos de su perfil son suyos; la Sociedad solo puede mostrarlos dentro de la plataforma y deja de hacerlo cuando ella los retira.",
    ],
  },
];

const COMMON_AFTER: readonly Clause[] = [
  {
    title: "Precio, impuestos y factura",
    body: [
      "Los precios vigentes son los publicados en la plataforma y no incluyen el IVA, que se añade al tipo que corresponda. Antes de pagar se enseña siempre el total.",
      "La Sociedad emite factura de cada cobro. Para una factura completa hacen falta el nombre, el NIF y el domicilio de la persona usuaria.",
    ],
  },
  {
    title: "Formas de pago",
    body: [
      "Se puede pagar por transferencia a la cuenta de la Sociedad, por domiciliación bancaria (adeudo directo SEPA) si la persona usuaria firma la orden del anexo, y con tarjeta o Bizum cuando el terminal de pago de la Sociedad esté activo.",
      "Con domiciliación, la Sociedad avisa de cada cargo con al menos tres días de antelación, con su importe y su fecha.",
    ],
  },
  {
    title: "Duración, baja y desistimiento",
    body: [
      "Los paquetes son mensuales. Con domiciliación se renuevan cada mes hasta que la persona usuaria se da de baja; sin ella, terminan al acabar el mes pagado.",
      "La baja se puede pedir en cualquier momento y tiene efecto al final del periodo ya pagado. Revocar la orden de domiciliación detiene los cargos futuros.",
      "Quien contrata como consumidor puede desistir en 14 días naturales sin dar motivos. Ese derecho se pierde en los contenidos y servicios digitales que haya empezado a disfrutar habiéndolo pedido expresamente y sabiendo que lo perdía.",
    ],
  },
  {
    title: "Reglas de la casa",
    body: [
      "No se admiten menores, coacción, contenidos de terceras personas que no los hayan autorizado, ni nada que la ley prohíba. La Sociedad puede retirar un contenido o suspender una cuenta que incumpla estas reglas, y lo comunica a la persona afectada.",
    ],
  },
  {
    title: "Datos personales",
    body: [
      "La Sociedad es la responsable del tratamiento. Trata los datos para prestar el servicio, facturar y cumplir la ley. Las preferencias íntimas y el material íntimo solo se tratan con consentimiento expreso, que se puede retirar cuando se quiera.",
      "La persona usuaria puede acceder a sus datos, corregirlos, borrarlos, limitar su uso, oponerse y pedir su portabilidad escribiendo a la Sociedad, y reclamar ante la Agencia Española de Protección de Datos.",
    ],
  },
  {
    title: "Aceptación electrónica",
    body: [
      "Este contrato se acepta dentro de la aplicación, con la sesión de la persona usuaria abierta. Queda guardado el texto exacto, su huella SHA-256, quién lo aceptó y cuándo. Es una firma electrónica simple.",
    ],
  },
  {
    title: "Ley aplicable",
    body: ["Se aplica la ley española. Si la persona usuaria es consumidora, son competentes los tribunales de su domicilio."],
  },
];

export function contractClauses(role: ContractRole): Clause[] {
  return [...COMMON_BEFORE, ...(role === "professional" ? PROFESSIONAL : MEMBER), ...COMMON_AFTER];
}

export function contractParties(issuer: ContractIssuer, role: ContractRole, alias: string): string[] {
  return [
    `De una parte, ${issuer.name}, con NIF ${issuer.taxId} y domicilio en ${where(issuer)}${issuer.registry ? `, inscrita en el ${issuer.registry}` : ""}, titular de la plataforma AFRODITAS (en adelante, «la Sociedad»)${issuer.representative ? `, representada por ${issuer.representative}` : ""}.`,
    `De otra, la persona titular de la cuenta @${alias}, mayor de edad, que usa la plataforma como ${role === "professional" ? "Amante" : "Amado"} (en adelante, «la persona usuaria»).`,
  ];
}

/** Texto canónico: mismas entradas, mismo texto, misma huella. */
export function buildContract(c: { issuer: ContractIssuer; role: ContractRole; alias: string; date: string }): string {
  const clauses = contractClauses(c.role);
  return [
    `CONTRATO DE USO DE LA PLATAFORMA AFRODITAS · ${c.role === "professional" ? "AMANTE" : "AMADO"}`,
    `Versión: ${CONTRACT_VERSION}`,
    `Fecha: ${c.date}`,
    "",
    "PARTES",
    ...contractParties(c.issuer, c.role, c.alias),
    "",
    ...clauses.flatMap((cl, i) => [`${i + 1}. ${cl.title.toUpperCase()}`, ...cl.body, ""]),
    `Contacto de la Sociedad: ${c.issuer.email || "el que figura en el aviso legal de la plataforma"}.`,
  ].join("\n");
}

/** El párrafo de autorización del mandato, con la redacción habitual del adeudo directo SEPA básico. */
export const MANDATE_AUTHORIZATION =
  "Mediante la firma de esta orden de domiciliación, el deudor autoriza (A) al acreedor a enviar instrucciones a la entidad del deudor para adeudar su cuenta y (B) a la entidad para efectuar los adeudos en su cuenta siguiendo las instrucciones del acreedor. Como parte de sus derechos, el deudor está legitimado al reembolso por su entidad en los términos y condiciones del contrato suscrito con la misma. La solicitud de reembolso deberá efectuarse dentro de las ocho semanas que siguen a la fecha de adeudo en cuenta. Puede obtener información adicional sobre sus derechos en su entidad financiera.";

export type MandateInput = {
  issuer: ContractIssuer;
  reference: string;
  holder: string;
  country: string;
  ibanLast4: string;
  /** Huella del IBAN completo: la orden queda atada a esa cuenta sin que el número aparezca en el texto guardado. */
  ibanSha256: string;
  recurrent: boolean;
  date: string;
  alias: string;
};

export function buildMandate(m: MandateInput): string {
  return [
    "ORDEN DE DOMICILIACIÓN DE ADEUDO DIRECTO SEPA · ESQUEMA BÁSICO (CORE)",
    `Versión: ${MANDATE_VERSION}`,
    `Referencia de la orden de domiciliación: ${m.reference}`,
    "",
    "ACREEDOR",
    `Nombre: ${m.issuer.name}`,
    `Identificador del acreedor: ${m.issuer.creditorId || "pendiente de asignación por la entidad del acreedor"}`,
    `Dirección: ${where(m.issuer)}, España`,
    "",
    "DEUDOR",
    `Titular de la cuenta: ${m.holder}`,
    `Cuenta de AFRODITAS: @${m.alias}`,
    `Número de cuenta (IBAN): ${m.country}•• •••• •••• •••• ${m.ibanLast4}`,
    `Huella SHA-256 del IBAN completo: ${m.ibanSha256}`,
    "",
    `Tipo de pago: ${m.recurrent ? "pago recurrente" : "pago único"}`,
    `Fecha y lugar de firma: ${m.date}, en la aplicación AFRODITAS`,
    "",
    MANDATE_AUTHORIZATION,
    "",
    "El acreedor avisará de cada adeudo con al menos tres días de antelación. Esta orden se puede revocar en cualquier momento desde la aplicación.",
  ].join("\n");
}

export function documentHash(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function acceptanceSignature(hash: string, userId: string, atIso: string): string {
  return createHash("sha256").update(`${hash}|${userId}|${atIso}`, "utf8").digest("hex");
}

export function acceptanceSeal(secret: Uint8Array, kind: "contrato" | "mandato", hash: string, signature: string): string {
  return createHmac("sha256", secret).update(`${kind}|${hash}|${signature}`).digest("hex");
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function verifyAcceptance(secret: Uint8Array, kind: "contrato" | "mandato", r: { hash: string; userId: string; at: string; signature: string; seal: string; document?: string }): boolean {
  return (r.document === undefined || same(documentHash(r.document), r.hash)) && same(acceptanceSignature(r.hash, r.userId, r.at), r.signature) && same(acceptanceSeal(secret, kind, r.hash, r.signature), r.seal);
}

/**
 * Referencia única de mandato: «AFR» + fecha y hora (hasta el milisegundo) + un trozo del identificador de la persona. Máximo 35 caracteres.
 * Lleva la hora porque quien revoca una orden puede firmar otra el mismo día, y cada orden necesita su referencia.
 */
export function mandateReference(userId: string, date: Date): string {
  const d = date.toISOString().slice(0, 23).replace(/[-:.]/g, "").replace("T", "-");
  return `AFR-${d}-${userId.replace(/-/g, "").slice(-10).toUpperCase()}`;
}
