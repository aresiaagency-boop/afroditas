import { createHash } from "node:crypto";
import { PLANS, type PlanId } from "../billing/plans.ts";

/**
 * La red de Templos de Placer: quién entra, qué abre cada paquete, el pasaporte y el código de afiliación.
 *
 * Un Templo es un espacio afiliado: pone el sitio, la hostelería y la seguridad. No dirige a nadie.
 * Aquí no hay, ni puede haber, turnos, asignaciones, cuenta de servicios, caja, cuotas ni multas.
 */

/** Rango mínimo de paquete para que un Amado vea la red: Ultra. */
export const NETWORK_MIN_RANK = PLANS.ultra.rank;
/** Amantes y administración ven todos los eventos: el rango es cosa de los paquetes de los Amados. */
export const ALL_EVENTS_RANK = PLANS["portal-rojo"].rank;
/** Una presencia dura, como mucho, estos días. */
export const MAX_PRESENCE_DAYS = 60;
/** Y no se anuncia con más antelación que esta. */
export const MAX_PRESENCE_AHEAD_DAYS = 120;
/** Presencias vivas (de hoy en adelante) que una Amante puede tener anunciadas a la vez. */
export const MAX_LIVE_PRESENCES = 6;

export type Role = "admin" | "professional" | "member";

/** ¿Ve la red? Todas las Amantes y administración; un Amado, con paquete vigente de rango Ultra o superior. */
export function seesNetwork(role: Role, memberRank: number): boolean {
  return role === "member" ? memberRank >= NETWORK_MIN_RANK : true;
}

/** Rango con el que alguien mira los eventos. */
export function eventRank(role: Role, memberRank: number): number {
  return role === "member" ? memberRank : ALL_EVENTS_RANK;
}

export function eventVisible(minRank: number, viewerRank: number): boolean {
  return viewerRank >= NETWORK_MIN_RANK && viewerRank >= minRank;
}

export const EVENT_RANKS = [2, 3, 4] as const;
export type EventRank = (typeof EVENT_RANKS)[number];
export const EVENT_RANK_LABEL: Record<EventRank, string> = {
  2: "Abierto · desde Ultra",
  3: "Privado · desde Macho Alfa",
  4: "Velada · solo El Portal Rojo",
};

/** Lo que abre cada paquete en la red (tabla 5.3 de la propuesta aprobada). */
export const NETWORK_BY_PLAN: ReadonlyArray<readonly [PlanId, string]> = [
  ["oro", "No entra en la red de Templos: solo las Amantes de la red social."],
  ["ultra", "La red completa: fichas, horarios, quién ha anunciado que está y eventos abiertos."],
  ["macho-alfa", "Lo de Ultra, más los eventos privados de la red y zona reservada donde la haya."],
  ["portal-rojo", "Lo de Macho Alfa, más la conserjería de la casa y las veladas de El Portal Rojo."],
];

/**
 * Cortesías de hostelería por paquete. Son de la casa (una copa, el guardarropa, una zona, el spa, la conserjería).
 * Nunca un servicio de una persona.
 */
const PERKS_ULTRA = ["Copa de bienvenida", "Guardarropa"] as const;
const PERKS_ALFA = [...PERKS_ULTRA, "Zona reservada, donde la haya", "Spa de la casa, donde lo haya"] as const;
const PERKS_PORTAL = [...PERKS_ALFA, "Conserjería de la casa"] as const;
export const TEMPLE_PERKS: Record<PlanId, readonly string[]> = {
  oro: [],
  ultra: PERKS_ULTRA,
  "macho-alfa": PERKS_ALFA,
  "portal-rojo": PERKS_PORTAL,
  "diosa-gestion": [],
};

/** Nivel del pasaporte: sale de cuántos Templos distintos ha sellado. */
export const PASSPORT_LEVELS = [
  { min: 0, name: "Sin sellos" },
  { min: 1, name: "Invitado" },
  { min: 2, name: "Viajero" },
  { min: 3, name: "Conocedor" },
  { min: 4, name: "Embajador de la red" },
] as const;

export function passportLevel(distinctTemples: number): { level: number; name: string; next: number | null } {
  let level = 0;
  for (const [i, l] of PASSPORT_LEVELS.entries()) if (distinctTemples >= l.min) level = i;
  const next = PASSPORT_LEVELS[level + 1];
  return { level, name: PASSPORT_LEVELS[level]!.name, next: next ? next.min - distinctTemples : null };
}

/** Canal de la Policía Nacional contra la trata de seres humanos: atiende todos los días, también de forma anónima. */
export const POLICE_LINE = { phone: "900 10 50 90", tel: "+34900105090", email: "trata@policia.es" } as const;

/** Fecha de hoy en España (AAAA-MM-DD): un sello es por Templo y día de aquí, no del reloj del servidor. */
export function madridToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * «2026-12-20T21:00» escrito en un formulario es hora de España, no la del servidor.
 * Devuelve el instante en ISO, o `null` si no es una fecha y hora.
 */
export function madridLocalToIso(local: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) return null;
  const wall = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  if (Number.isNaN(wall)) return null;
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Madrid", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const offset = (t: number) => {
    const part = Object.fromEntries(fmt.formatToParts(new Date(t)).map((p) => [p.type, Number(p.value)]));
    return Date.UTC(part.year!, part.month! - 1, part.day!, part.hour!, part.minute!) - t;
  };
  return new Date(wall - offset(wall - offset(wall))).toISOString();
}

const DAY_MS = 86_400_000;
export const isIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

export type PresenceDatesError = "format" | "order" | "past" | "long" | "far";

/** Fechas de una presencia: ordenadas, sin terminar en el pasado, como mucho 60 días y con 120 de antelación como mucho. */
export function checkPresenceDates(startsOn: string, endsOn: string, today: string): PresenceDatesError | null {
  if (!isIsoDate(startsOn) || !isIsoDate(endsOn)) return "format";
  if (daysBetween(startsOn, endsOn) < 0) return "order";
  if (daysBetween(today, endsOn) < 0) return "past";
  if (daysBetween(startsOn, endsOn) > MAX_PRESENCE_DAYS) return "long";
  if (daysBetween(today, startsOn) > MAX_PRESENCE_AHEAD_DAYS) return "far";
  return null;
}

/* ── Código de afiliación ───────────────────────────────────── */
export const AFFILIATION_VERSION = "templos-1";

/** Lo que un Templo acepta para estar en la red. Cada cláusula es una frase que se puede comprobar. */
export const AFFILIATION_CLAUSES = [
  "Ninguna Amante debe nada a la casa por estar en ella: ni alquiler, ni porcentaje, ni plaza.",
  "Nadie guarda ni retiene la documentación de una Amante.",
  "No hay cuotas de servicios, ni mínimos, ni multas.",
  "Cada Amante entra y sale cuando quiere. La casa no fija sus horarios, ni con quién está, ni qué hace.",
  "Solo personas adultas, sin excepción.",
  "La casa cobra su hostelería: barra, spa, guardarropa y eventos. Nunca una parte de lo que una Amante acuerde.",
  "La casa no ve mensajes, acuerdos, ingresos ni agenda de ninguna Amante.",
  "Moderación de AFRODITAS puede suspender la afiliación en cualquier momento.",
] as const;

export type AffiliationInput = { slug: string; signer: string; acceptedAt: string };

/** Texto canónico del código que acepta un Templo. Mismas entradas, mismo texto, misma huella. */
export function buildAffiliation(a: AffiliationInput, version: string = AFFILIATION_VERSION): string {
  const clean = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim();
  return [
    "CÓDIGO DE AFILIACIÓN · TEMPLOS DE PLACER · AFRODITAS",
    `Versión: ${version}`,
    `Templo: ${a.slug}`,
    `Responsable que lo acepta: ${clean(a.signer)}`,
    `Fecha: ${a.acceptedAt}`,
    "",
    "Un Templo es un espacio afiliado: pone el sitio, la hostelería y la seguridad. Cada Amante es independiente.",
    "",
    ...AFFILIATION_CLAUSES.map((c, i) => `${i + 1}. ${c}`),
  ].join("\n");
}

export function affiliationHash(a: AffiliationInput, version: string = AFFILIATION_VERSION): string {
  return createHash("sha256").update(buildAffiliation(a, version), "utf8").digest("hex");
}

/** ¿El código guardado corresponde a esta versión del texto, a este Templo, a quien lo aceptó y a cuándo? */
export function affiliationIntact(a: AffiliationInput, version: string | null, storedHash: string | null): boolean {
  return !!version && !!storedHash && version === AFFILIATION_VERSION && affiliationHash(a, version) === storedHash;
}

/** Código de recepción nuevo: ocho caracteres sin letras que se confundan al dictarlos. */
export function newReceptionCode(random: (n: number) => Uint8Array): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(random(8), (b) => alphabet[b % alphabet.length]).join("");
}

export const normalizeCode = (s: string) => s.normalize("NFKC").replace(/\s+/g, "").toUpperCase();
