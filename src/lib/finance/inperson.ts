/**
 * Barrera contra el encuentro en persona en los planes de placer.
 *
 * Un plan de placer es contenido o un servicio a distancia. Si el título, la descripción o la nota de un pedido
 * hablan de verse (una cita, un hotel, «a domicilio»…), no se guarda: la plataforma no pone precio, no reserva y no
 * cobra nada por un encuentro. Es una lista fija de términos, determinista y sin modelo detrás: la primera barrera,
 * no la única (dirección puede pausar o borrar cualquier plan).
 *
 * Prefiere pasarse a quedarse corta: «masaje» o «viaje» se rechazan aunque alguna vez se digan en otro sentido.
 * Lo que no hace es cortar palabras por dentro: «reencuentro», «escena» o «explícita» pasan.
 */
const TERMS: ReadonlyArray<[RegExp, string]> = [
  [/\bcitas?\b/, "cita"],
  [/\bencuentros?\b/, "encuentro"],
  [/\bqued(ar|arnos|amos|emos|adas?)\b/, "quedar"],
  [/\b(nos vemos|vernos|verte en|verme en|conocernos)\b/, "vernos"],
  [/\b(hotel(es)?|motel(es)?|hostal(es)?)\b/, "hotel"],
  [/\bdomicilios?\b/, "a domicilio"],
  [/\bpresencial(es|mente)?\b/, "presencial"],
  [/\b(en persona|cara a cara|in person)\b/, "en persona"],
  [/\ben mi (piso|casa|apartamento)\b/, "en mi piso"],
  [/\ben (tu|su) (piso|casa|apartamento|habitacion|ciudad)\b/, "en tu casa"],
  [/\bsalidas?\b/, "salida"],
  [/\b(cenas?|cenar)\b/, "cena"],
  [/\b(escorts?|acompanamientos?|acompanantes?|acompanarte|te acompano)\b/, "acompañamiento"],
  [/\b(visitas?|visitarte|visitarme|desplazamientos?|incall|outcall)\b/, "visita"],
  [/\b(masajes?|noche completa|viajes?|escapadas?)\b/, "servicio presencial"],
  [/\b(meet|meeting|meetup|date night)\b/, "cita"],
];

/** Minúsculas, sin tildes y sin signos: «Cíta», «CITA» y «c-i-t-a» no se cuelan por la forma. */
function normalize(text: string): string {
  const plain = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  // Letras sueltas seguidas («c i t a») se leen como una palabra.
  return plain.replace(/\b[a-z](?: [a-z]\b){2,}/g, (run) => run.replace(/ /g, ""));
}

/** El término de encuentro en persona que aparece en el texto, o `null` si no hay ninguno. */
export function inPersonTerm(text: string): string | null {
  const t = normalize(text);
  for (const [re, label] of TERMS) if (re.test(t)) return label;
  return null;
}

export const IN_PERSON_MESSAGE =
  "Un plan de placer es solo contenido o un servicio a distancia. Quita lo que hable de verse en persona («cita», «hotel», «a domicilio»…): eso no pasa por AFRODITAS.";

/** Mensaje de error si el texto habla de un encuentro en persona; `null` si se puede guardar. */
export function inPersonError(text: string): string | null {
  return inPersonTerm(text) ? IN_PERSON_MESSAGE : null;
}
