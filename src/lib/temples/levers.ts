import { replyLabel } from "./trust.ts";

/**
 * Palancas de Dirección: recomendaciones por reglas fijas, en frases completas, sobre la plataforma y la red.
 *
 * Ninguna habla de una persona ni de cuántos encuentros tiene nadie: las entradas son agregados
 * (por ciudad, por Templo, de toda la casa) y este archivo no recibe otra cosa.
 */
export type LeverInput = {
  openHelp: number;
  openReports: number;
  openPlanRequests: number;
  unverifiedAmantes: number;
  /** Mediana de minutos hasta la respuesta a un mensaje, en toda la casa. */
  replyMinutes: number | null;
  temples: ReadonlyArray<{
    name: string;
    city: string;
    status: "pending" | "affiliated" | "suspended";
    hasHours: boolean;
    hasSpaces: boolean;
    hasRules: boolean;
    upcomingEvents: number;
    /** Media de reseñas en porcentaje; `null` con menos de las mínimas. */
    reviewPct: number | null;
    attendedHelp: number;
  }>;
  /** Conformidad por ciudad en porcentaje; solo ciudades con respuestas suficientes. */
  cityConformity: ReadonlyArray<{ city: string; pct: number }>;
};

export type Lever = { key: string; tone: "urgent" | "act" | "tidy"; text: string };

const LOW_CONFORMITY = 80;
const LOW_REVIEW = 60;
const SLOW_REPLY_MINUTES = 1440;

/** «un Templo» / «3 Templos»; «una denuncia» / «4 denuncias». */
const count = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

function byCity<T extends { city: string }>(items: readonly T[]): Array<[string, number]> {
  const map = new Map<string, number>();
  for (const t of items) map.set(t.city, (map.get(t.city) ?? 0) + 1);
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], "es"));
}

export function leversFor(i: LeverInput): Lever[] {
  const out: Lever[] = [];
  const live = i.temples.filter((t) => t.status === "affiliated");

  if (i.openHelp > 0) {
    out.push({ key: "help", tone: "urgent", text: `Hay ${count(i.openHelp, "una petición de ayuda", "peticiones de ayuda")} sin atender: es lo primero del día.` });
  }
  for (const t of live.filter((x) => x.attendedHelp > 0)) {
    out.push({ key: `help-temple:${t.name}`, tone: "urgent", text: `${t.name} (${t.city}) tiene ${count(t.attendedHelp, "una petición de ayuda atendida", "peticiones de ayuda atendidas")}: decide si su afiliación sigue.` });
  }
  if (i.openReports > 0) {
    out.push({ key: "reports", tone: "act", text: `Hay ${count(i.openReports, "una denuncia abierta", "denuncias abiertas")}: resuélvelas en Administración, las graves primero.` });
  }
  for (const c of i.cityConformity.filter((x) => x.pct < LOW_CONFORMITY)) {
    out.push({ key: `conformity:${c.city}`, tone: "act", text: `En ${c.city} la conformidad está en el ${Math.round(c.pct)} %: revisa las denuncias abiertas de esa ciudad.` });
  }
  for (const t of live.filter((x) => x.reviewPct !== null && x.reviewPct < LOW_REVIEW)) {
    out.push({ key: `review:${t.name}`, tone: "act", text: `${t.name} (${t.city}) tiene las reseñas en el ${Math.round(t.reviewPct!)} %: habla con su responsable de higiene, discreción y trato.` });
  }
  const pending = i.temples.filter((t) => t.status === "pending").length;
  if (pending > 0) {
    out.push({ key: "pending", tone: "act", text: `Hay ${count(pending, "un Templo pendiente", "Templos pendientes")} de afiliar: comprueba titular y licencia antes de que acepte el código.` });
  }
  if (i.openPlanRequests > 0) {
    out.push({ key: "plans", tone: "act", text: `Hay ${count(i.openPlanRequests, "una solicitud de paquete", "solicitudes de paquete")} esperando: actívalas cuando confirmes el pago.` });
  }
  if (i.unverifiedAmantes > 0) {
    out.push({ key: "verify", tone: "act", text: `Hay ${count(i.unverifiedAmantes, "una Amante", "Amantes")} sin verificar: hasta entonces no aparece para nadie.` });
  }
  for (const [city, n] of byCity(live.filter((t) => !t.hasHours))) {
    out.push({ key: `hours:${city}`, tone: "tidy", text: `En ${city} hay ${count(n, "un Templo", "Templos")} sin horario publicado.` });
  }
  for (const [city, n] of byCity(live.filter((t) => !t.hasSpaces || !t.hasRules))) {
    out.push({ key: `card:${city}`, tone: "tidy", text: `En ${city} hay ${count(n, "un Templo", "Templos")} con la ficha a medias: faltan espacios o normas de la casa.` });
  }
  for (const [city, n] of byCity(live.filter((t) => t.upcomingEvents === 0))) {
    out.push({ key: `events:${city}`, tone: "tidy", text: `En ${city} hay ${count(n, "un Templo", "Templos")} sin eventos próximos.` });
  }
  if (i.replyMinutes !== null && i.replyMinutes > SLOW_REPLY_MINUTES) {
    out.push({ key: "reply", tone: "tidy", text: `Un mensaje tarda una mediana de ${replyLabel(i.replyMinutes)} en recibir respuesta: revisa que los avisos de mensajes lleguen.` });
  }
  return out;
}
