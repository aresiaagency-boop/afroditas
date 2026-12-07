/**
 * Puntuación de confianza, de 0 a 100. Módulo puro: mismas entradas, misma puntuación.
 *
 * Lo que mide: si la cuenta está verificada, si el perfil está completo, cuánto tarda en contestar un mensaje,
 * qué dijeron las personas con las que se vio (proporción de respuestas afirmativas), cuánto tiempo lleva
 * en la casa y si moderación ha dado la razón a alguna denuncia contra ella.
 *
 * Lo que NO mide ni puede medir: cuántos encuentros ha tenido nadie. Ninguna entrada de este archivo es una
 * cuenta de encuentros, de citas ni de conformidades; la conformidad entra como proporción (de 0 a 1), así que
 * tener más encuentros no sube ni baja la puntuación. Lo fija `tests/temples.test.ts`.
 */
export type TrustPart = {
  key: string;
  label: string;
  /** Puntos conseguidos en este apartado. */
  points: number;
  /** Puntos que vale el apartado. */
  max: number;
  /** Por qué tiene esos puntos, en una frase. */
  note: string;
};

export type Trust = {
  /** De 0 a 100, entero. */
  score: number;
  parts: TrustPart[];
  /** Puntos restados por denuncias (o peticiones de ayuda) a las que moderación dio la razón. */
  penalty: number;
};

export type TrustKind = "amante" | "amado" | "templo";

/** Días para tener toda la antigüedad. */
export const SENIORITY_DAYS = 180;
/** Con menos reseñas que estas, la media de un Templo no se enseña ni puntúa: protege a quien reseña. */
export const MIN_REVIEWS = 3;
/** Sin datos todavía, un apartado vale la mitad: ni premia ni castiga. */
const NEUTRAL = 0.5;

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
const seniority = (days: number) => clamp01(days / SENIORITY_DAYS);
const pct = (share: number) => `${Math.round(clamp01(share) * 100)} %`;

function finish(parts: TrustPart[], penalty: number): Trust {
  const raw = parts.reduce((n, p) => n + p.points, 0) - penalty;
  return { score: Math.round(Math.min(100, Math.max(0, raw))), parts, penalty };
}

const part = (key: string, label: string, max: number, share: number, note: string): TrustPart => ({ key, label, max, points: Math.round(max * clamp01(share) * 10) / 10, note });

/** Tramos del tiempo de respuesta: mediana, en minutos, entre el mensaje de un Amado y la contestación. */
export function replyShare(minutes: number | null): number {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) return NEUTRAL;
  if (minutes <= 60) return 1;
  if (minutes <= 360) return 0.8;
  if (minutes <= 1440) return 0.6;
  if (minutes <= 4320) return 0.3;
  return 0.1;
}

export function replyLabel(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) return "sin datos";
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h`;
  return `${Math.round(minutes / 1440)} d`;
}

export type AmanteTrustInput = {
  /** Edad verificada por administración. */
  verified: boolean;
  /** Parte del perfil que está rellena, de 0 a 1. */
  profileComplete: number;
  /** Mediana de minutos que tarda en contestar un mensaje. `null` si aún no hay respuestas. */
  replyMinutes: number | null;
  /** Proporción de respuestas afirmativas en las conformidades que ha recibido, de 0 a 1. `null` si no hay ninguna. */
  conformity: number | null;
  /** Días desde el alta. */
  ageDays: number;
  /** Denuncias contra ella a las que moderación dio la razón. */
  upheldReports: number;
};

export const AMANTE_REPORT_PENALTY = 15;

export function amanteTrust(i: AmanteTrustInput): Trust {
  const parts = [
    part("verified", "Verificación", 25, i.verified ? 1 : 0, i.verified ? "Edad e identidad comprobadas por la casa." : "Pendiente de que la casa compruebe la edad."),
    part("profile", "Perfil completo", 15, i.profileComplete, `Perfil relleno al ${pct(i.profileComplete)}.`),
    part("reply", "Tiempo de respuesta", 20, replyShare(i.replyMinutes), i.replyMinutes === null ? "Aún no hay respuestas que medir." : `Suele contestar en ${replyLabel(i.replyMinutes)}.`),
    part("conformity", "Conformidades recibidas", 25, i.conformity ?? NEUTRAL, i.conformity === null ? "Aún no ha recibido ninguna conformidad." : `${pct(i.conformity)} de respuestas afirmativas.`),
    part("seniority", "Antigüedad", 15, seniority(i.ageDays), `${Math.max(0, Math.floor(i.ageDays))} días en la casa (el máximo, a los ${SENIORITY_DAYS}).`),
  ];
  return finish(parts, Math.max(0, Math.floor(i.upheldReports)) * AMANTE_REPORT_PENALTY);
}

export type AmadoTrustInput = {
  /** Proporción de respuestas afirmativas en las conformidades que le han dado las Amantes, de 0 a 1. `null` si no hay ninguna. */
  conformity: number | null;
  ageDays: number;
  /** Tiene un paquete vigente. Cuenta tenerlo, no cuál. */
  activePlan: boolean;
  upheldReports: number;
};

export const AMADO_REPORT_PENALTY = 20;

export function amadoTrust(i: AmadoTrustInput): Trust {
  const parts = [
    part("conformity", "Conformidades de las Amantes", 50, i.conformity ?? NEUTRAL, i.conformity === null ? "Ninguna Amante ha confirmado todavía un encuentro con él." : `${pct(i.conformity)} de respuestas afirmativas.`),
    part("seniority", "Antigüedad", 25, seniority(i.ageDays), `${Math.max(0, Math.floor(i.ageDays))} días en la casa (el máximo, a los ${SENIORITY_DAYS}).`),
    part("plan", "Paquete activo", 25, i.activePlan ? 1 : 0, i.activePlan ? "Tiene un paquete vigente." : "Sin paquete vigente."),
  ];
  return finish(parts, Math.max(0, Math.floor(i.upheldReports)) * AMADO_REPORT_PENALTY);
}

export type TempleTrustInput = {
  /** Medias de las reseñas, de 1 a 5. `null` mientras haya menos de `MIN_REVIEWS`. */
  reviews: { hygiene: number; discretion: number; treatment: number } | null;
  /** Días desde que aceptó el código de afiliación. */
  affiliatedDays: number;
  /** Peticiones de ayuda ligadas a él que moderación ha atendido. Una petición sin atender no cuenta: pedir ayuda no cambia nada a la vista. */
  attendedHelp: number;
};

export const TEMPLE_HELP_PENALTY = 20;

const star = (avg: number) => clamp01((avg - 1) / 4);
const stars = (avg: number) => avg.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function templeTrust(i: TempleTrustInput): Trust {
  const r = i.reviews;
  const none = `Aún no hay ${MIN_REVIEWS} reseñas.`;
  const parts = [
    part("hygiene", "Higiene", 25, r ? star(r.hygiene) : NEUTRAL, r ? `${stars(r.hygiene)} de 5.` : none),
    part("discretion", "Discreción", 25, r ? star(r.discretion) : NEUTRAL, r ? `${stars(r.discretion)} de 5.` : none),
    part("treatment", "Trato", 25, r ? star(r.treatment) : NEUTRAL, r ? `${stars(r.treatment)} de 5.` : none),
    part("seniority", "Antigüedad de la afiliación", 25, seniority(i.affiliatedDays), `${Math.max(0, Math.floor(i.affiliatedDays))} días afiliado (el máximo, a los ${SENIORITY_DAYS}).`),
  ];
  return finish(parts, Math.max(0, Math.floor(i.attendedHelp)) * TEMPLE_HELP_PENALTY);
}

/** Tramo en palabras, para que la cifra no vaya sola. */
export function trustBand(score: number): "Alta" | "Buena" | "En marcha" | "Baja" {
  return score >= 80 ? "Alta" : score >= 60 ? "Buena" : score >= 40 ? "En marcha" : "Baja";
}

/** «Cómo se calcula», tal cual se enseña en pantalla. Cada frase dice lo que hace el código de arriba. */
export const TRUST_EXPLAIN: Record<TrustKind, { intro: string; rows: ReadonlyArray<readonly [label: string, max: number, text: string]>; minus: string; never: string }> = {
  amante: {
    intro: "La puntuación de confianza de una Amante va de 0 a 100 y sale de cinco cosas.",
    rows: [
      ["Verificación", 25, "La casa ha comprobado su edad con un documento."],
      ["Perfil completo", 15, "Presentación, ciudad, diosa, idiomas y al menos tres de las 33 experiencias elegidas."],
      ["Tiempo de respuesta", 20, "Lo que suele tardar en contestar un mensaje. Hasta una hora, todos los puntos."],
      ["Conformidades recibidas", 25, "La proporción de respuestas afirmativas de los Amados: fue como acordamos, hubo respeto, puntualidad."],
      ["Antigüedad", 15, `El tiempo que lleva en la casa. A los ${SENIORITY_DAYS} días, todos los puntos.`],
    ],
    minus: `Resta ${AMANTE_REPORT_PENALTY} puntos cada denuncia contra ella a la que moderación ha dado la razón.`,
    never: "No cuenta cuántos encuentros tiene nadie: verse más no sube la puntuación y verse menos no la baja.",
  },
  amado: {
    intro: "La puntuación de confianza de un Amado va de 0 a 100 y sale de tres cosas. La ve la Amante a la que él enciende una llama.",
    rows: [
      ["Conformidades de las Amantes", 50, "La proporción de respuestas afirmativas de las Amantes: fue como acordamos, hubo respeto, puntualidad."],
      ["Antigüedad", 25, `El tiempo que lleva en la casa. A los ${SENIORITY_DAYS} días, todos los puntos.`],
      ["Paquete activo", 25, "Tener un paquete vigente. Cuenta tenerlo, no cuál."],
    ],
    minus: `Resta ${AMADO_REPORT_PENALTY} puntos cada denuncia contra él a la que moderación ha dado la razón.`,
    never: "No cuenta cuántos encuentros tiene nadie ni cuánto se gasta: verse más no sube la puntuación.",
  },
  templo: {
    intro: "La puntuación de un Templo va de 0 a 100 y decide el orden en que salen. La posición no se vende.",
    rows: [
      ["Higiene", 25, "Media de las reseñas de quienes han estado allí."],
      ["Discreción", 25, "Media de las reseñas de quienes han estado allí."],
      ["Trato", 25, "Media de las reseñas de quienes han estado allí."],
      ["Antigüedad de la afiliación", 25, `El tiempo desde que aceptó el código de afiliación. A los ${SENIORITY_DAYS} días, todos los puntos.`],
    ],
    minus: `Resta ${TEMPLE_HELP_PENALTY} puntos cada petición de ayuda ligada a él que moderación ha atendido.`,
    never: `Las medias solo cuentan y se enseñan con ${MIN_REVIEWS} reseñas o más. No cuenta cuántas Amantes hay ni cuántos encuentros: eso no se mide.`,
  },
};
