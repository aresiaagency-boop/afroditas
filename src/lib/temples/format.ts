/** Fechas de la red de Templos, siempre en hora de España. */
const DAY = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });
const LONG = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });
const EVENT = new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

/** «5 dic», a partir de una fecha AAAA-MM-DD (sin hora: no depende de la zona). */
export const fmtDay = (isoDate: string) => DAY.format(new Date(`${isoDate}T12:00:00Z`));

/** «Está ahora · hasta el 19 dic» o «Del 12 dic al 16 dic». */
export function fmtPresence(p: { startsOn: string; endsOn: string; here: boolean }): string {
  if (p.here) return `Está ahora · hasta el ${fmtDay(p.endsOn)}`;
  return p.startsOn === p.endsOn ? `El ${fmtDay(p.startsOn)}` : `Del ${fmtDay(p.startsOn)} al ${fmtDay(p.endsOn)}`;
}

export const fmtLong = (iso: string) => LONG.format(new Date(iso));
export const fmtEvent = (iso: string) => EVENT.format(new Date(iso));
