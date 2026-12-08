import { COMMISSION_BPS } from "../billing/commissions.ts";
import { PLANS } from "../billing/plans.ts";
import { PLATFORM_FEE_BPS } from "../finance/settlement.ts";

/**
 * El camino de una Amante en El Portal Rojo: ocho pasos que ella puede dar, en su orden natural, y lo que gana
 * de verdad con cada uno.
 *
 * Reglas que este archivo respeta:
 *  - Todo paso lo da ella o depende de un hecho comprobable (la verificación de edad es de Dirección).
 *  - Lo que se promete existe en el producto: comisión por recomendar un paquete, su parte de los planes de placer
 *    y el control de sus piezas. Nada sobre encuentros: la plataforma no los cobra, no los cuenta y no premia tenerlos.
 *  - El nivel no ordena ningún escaparate ni se enseña fuera del palacio. Es un espejo para ella.
 */
export type PathFacts = {
  /** Dirección ha comprobado su edad e identidad. */
  verified: boolean;
  /** Letras de su historia en el perfil. */
  storyChars: number;
  /** Ha aceptado entrar en El Portal Rojo. */
  inPortal: boolean;
  /** Cuántas de las 33 Redside ha elegido. */
  redside: number;
  /** Tiene firmado y vivo el convenio de La Bóveda Roja. */
  convention: boolean;
  /** Piezas suyas vivas en La Bóveda Roja. */
  pieces: number;
  /** Planes de placer activos. */
  plans: number;
  /** Veces que ha recomendado el paquete «El Portal Rojo» a un Amado con el que tiene match. */
  portalReferrals: number;
};

export const MIN_STORY_CHARS = 200;
export const MIN_REDSIDE = 6;

export type PathStepId = "verified" | "story" | "door" | "redside" | "convention" | "piece" | "plan" | "referral";
export type PathStep = {
  id: PathStepId;
  title: string;
  /** Qué hay que hacer, en una frase. */
  how: string;
  /** Qué gana con ello. Solo cosas que el producto hace. */
  why: string;
  /** Dónde se hace. */
  href: string;
  done: boolean;
  /** Cuánto lleva, cuando el paso tiene medida (por ejemplo «4 de 6»). */
  progress: string | null;
};

const euros = (cents: number) => `${(cents / 100).toLocaleString("es-ES", { maximumFractionDigits: 2 })} €`;
const PORTAL = PLANS["portal-rojo"];
/** Lo que cobra una Amante cuando un Amado activa El Portal Rojo por su recomendación. */
export const PORTAL_COMMISSION_CENTS = Math.floor((PORTAL.monthlyCents * COMMISSION_BPS["portal-rojo"]) / 10000);
const HER_SHARE = 100 - PLATFORM_FEE_BPS / 100;

export function pathSteps(f: PathFacts): PathStep[] {
  return [
    {
      id: "verified", title: "Que la casa verifique tu edad", done: f.verified, progress: null, href: "/ajustes",
      how: "Dirección comprueba tu edad y tu identidad con tu documentación. Este paso no depende de ti.",
      why: "Sin él nadie ve tu perfil y El Portal Rojo no se abre. Es lo que hace que aquí solo haya personas adultas.",
    },
    {
      id: "story", title: "Contar tu historia", done: f.storyChars >= MIN_STORY_CHARS, progress: f.storyChars >= MIN_STORY_CHARS ? null : `${f.storyChars} de ${MIN_STORY_CHARS} letras`, href: "/studio/perfil",
      how: "Escribe quién eres con tus palabras: de dónde vienes, cómo eres y qué te gusta.",
      why: "Quien paga el paquete más caro de la casa quiere saber con quién habla. Un perfil con historia recibe conversaciones, no solo miradas.",
    },
    {
      id: "door", title: "Cruzar la puerta", done: f.inPortal, progress: null, href: "/portal-rojo/entrada",
      how: "Entra en El Portal Rojo y acepta sus condiciones. Puedes salir cuando quieras.",
      why: `Allí están los Amados de «${PORTAL.name}», los que más invierten en la casa. Solo te ve quien ya tiene match contigo.`,
    },
    {
      id: "redside", title: `Elegir tus Redside`, done: f.redside >= MIN_REDSIDE, progress: `${Math.min(f.redside, 33)} de 33 · mínimo ${MIN_REDSIDE}`, href: "/portal-rojo",
      how: `Marca, de las 33 Redside, las que te gustan. Con ${MIN_REDSIDE} ya se entiende quién eres ahí dentro.`,
      why: "Solo te pueden proponer lo que tú has marcado. Cuanto más clara eres, mejores son las propuestas y menos tienes que decir que no.",
    },
    {
      id: "convention", title: "Firmar el convenio de La Bóveda Roja", done: f.convention, progress: null, href: "/portal-rojo",
      how: "Lee el convenio entero y fírmalo. Es lo que te deja guardar piezas tuyas en la casa.",
      why: "Las piezas son tuyas: tú decides quién las ve y cuánto tiempo, y las retiras cuando quieras. Sin convenio no se graba nada.",
    },
    {
      id: "piece", title: "Tu primera pieza", done: f.pieces > 0, progress: f.pieces > 0 ? `${f.pieces} en la Bóveda` : null, href: "/portal-rojo",
      how: "Graba una pieza en La Cámara con la guía de rodaje y ábresela a quien tú elijas.",
      why: "Grabar no se cobra ni se paga. Lo que consigues es que un Amado te conozca antes de pedirte un plan: es tu mejor carta de presentación.",
    },
    {
      id: "plan", title: "Publicar un plan de placer", done: f.plans > 0, progress: f.plans > 0 ? `${f.plans} publicados` : null, href: "/studio/finanzas",
      how: "Ofrece contenido o un servicio a distancia, a tu precio: una carta, un audio, una pieza a medida, un rol por mensajes.",
      why: `De cada plan que te compren, el ${HER_SHARE} % es para ti. Aquí es donde El Portal Rojo se convierte en ingresos tuyos.`,
    },
    {
      id: "referral", title: "Recomendar El Portal Rojo", done: f.portalReferrals > 0, progress: f.portalReferrals > 0 ? `${f.portalReferrals} recomendaciones` : null, href: "/studio/comisiones",
      how: "Recomienda el paquete «El Portal Rojo» a un Amado con el que ya tengas match. Él decide.",
      why: `Si lo confirma y lo activa, cobras ${euros(PORTAL_COMMISSION_CENTS)}: el ${COMMISSION_BPS["portal-rojo"] / 100} % de su primer mes. Es la comisión más alta de la casa.`,
    },
  ];
}

export const PATH_LEVELS = [
  { id: "aspirante", name: "Aspirante", min: 0, text: "Estás fuera de la puerta. El camino te enseña qué hay dentro antes de decidir." },
  { id: "iniciada", name: "Iniciada", min: 3, text: "Has cruzado la puerta. Ahora di qué te gusta y firma tu convenio." },
  { id: "sacerdotisa", name: "Sacerdotisa", min: 6, text: "Tienes voz propia dentro del palacio. Te falta poco para que El Portal Rojo trabaje para ti." },
  { id: "diosa", name: "Diosa del Portal", min: 8, text: "Lo tienes todo en marcha. Este es tu sitio." },
] as const;
export type PathLevel = (typeof PATH_LEVELS)[number];

export type PortalPath = { steps: PathStep[]; done: number; total: number; level: PathLevel; next: PathStep | null };

/** El camino entero: los pasos, cuántos lleva, su nivel y el siguiente paso que puede dar. */
export function portalPath(f: PathFacts): PortalPath {
  const steps = pathSteps(f);
  const done = steps.filter((s) => s.done).length;
  // Sin cruzar la puerta no se pasa de Aspirante, lleve los pasos que lleve por fuera.
  const reached = f.inPortal ? done : Math.min(done, PATH_LEVELS[1].min - 1);
  const level = [...PATH_LEVELS].reverse().find((l) => reached >= l.min) ?? PATH_LEVELS[0];
  return { steps, done, total: steps.length, level, next: steps.find((s) => !s.done) ?? null };
}
