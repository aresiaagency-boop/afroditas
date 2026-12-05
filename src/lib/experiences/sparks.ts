import { getExperience } from "./catalog";

/**
 * Chispas: propuestas de frase para abrir o reavivar una conversación tras un match.
 * Son plantillas deterministas (sin modelo): salen de las experiencias que ambos eligieron
 * y del último recuerdo compartido. Nunca se envían solas: quien escribe las edita y decide.
 */
export function sparksFor(opts: {
  shared: string[];
  asAmante: boolean;
  lastMemory: { title: string; experienceId: string | null } | null;
  seed: string;
}): string[] {
  const out: string[] = [];
  let h = 0;
  for (const ch of opts.seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const shared = opts.shared.map(getExperience).filter((x) => !!x);
  const rotated = shared.length ? [...shared.slice(h % shared.length), ...shared.slice(0, h % shared.length)] : [];

  if (opts.lastMemory) {
    out.push(
      opts.asAmante
        ? `Me he acordado de «${opts.lastMemory.title}». Hay un detalle de aquella vez que quiero repetir contigo.`
        : `Sigo pensando en «${opts.lastMemory.title}». ¿Cuándo escribimos el siguiente capítulo?`,
    );
  }
  for (const x of rotated.slice(0, 2)) out.push(x.spark);
  if (rotated[2]) {
    out.push(
      opts.asAmante
        ? `Los dos elegimos «${rotated[2].name}». Tengo una idea para hacerla a mi manera. ¿Te la cuento?`
        : `Los dos elegimos «${rotated[2].name}». Cuéntame cómo la imaginas tú.`,
    );
  }
  if (out.length === 0) {
    out.push(
      opts.asAmante
        ? "Aún no coincidimos en ninguna de las 33 experiencias. Dime qué te da curiosidad y te digo por dónde empezaría."
        : "He estado mirando tus 33 experiencias. ¿Cuál me recomendarías para empezar a conocerte?",
    );
  }
  return out.slice(0, 3);
}
