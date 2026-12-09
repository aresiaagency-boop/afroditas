/**
 * Publicidad en el modo gratis: categorías, sitios donde sale y lo que no se admite.
 *
 * Reglas que este archivo y los que lo usan respetan:
 *  - La ven solo los Amados sin paquete activo. Con cualquier paquete, ninguna.
 *  - Para elegir un anuncio se usan dos cosas: la sección de la pantalla y los intereses que la persona ha marcado
 *    ella misma en Ajustes. Nunca sus 33 experiencias, sus Redside, sus llamas, sus mensajes ni a quién sigue.
 *  - La empresa recibe cifras sumadas (veces que se enseñó, veces que se pulsó). Nunca datos de una persona.
 *  - Toda campaña la revisa y la activa Dirección. Siempre lleva la palabra «Publicidad» y el nombre de quien paga.
 *  - No se anuncian servicios sexuales, contactos ni encuentros, ni juego, préstamos, medicamentos, tabaco o alcohol fuerte.
 */
export type AdCategoryId = "moda" | "perfumeria" | "gastronomia" | "hoteles" | "viajes" | "bienestar" | "motor" | "relojeria" | "tecnologia" | "ocio" | "boutique";

export type AdCategory = {
  id: AdCategoryId;
  name: string;
  /** La persona puede marcarla como interés. «boutique» no: sería un dato sobre su vida íntima. */
  declarable: boolean;
};

export const AD_CATEGORIES: Record<AdCategoryId, AdCategory> = {
  moda: { id: "moda", name: "Moda y complementos", declarable: true },
  perfumeria: { id: "perfumeria", name: "Perfumería y cosmética", declarable: true },
  gastronomia: { id: "gastronomia", name: "Restaurantes y gastronomía", declarable: true },
  hoteles: { id: "hoteles", name: "Hoteles y escapadas", declarable: true },
  viajes: { id: "viajes", name: "Viajes", declarable: true },
  bienestar: { id: "bienestar", name: "Spa y bienestar", declarable: true },
  motor: { id: "motor", name: "Motor", declarable: true },
  relojeria: { id: "relojeria", name: "Joyería y relojería", declarable: true },
  tecnologia: { id: "tecnologia", name: "Tecnología", declarable: true },
  ocio: { id: "ocio", name: "Ocio y espectáculos", declarable: true },
  boutique: { id: "boutique", name: "Boutique erótica y lencería", declarable: false },
};

export const AD_CATEGORY_IDS = Object.keys(AD_CATEGORIES) as AdCategoryId[];
export const DECLARABLE_IDS = AD_CATEGORY_IDS.filter((id) => AD_CATEGORIES[id].declarable);

export function getAdCategory(id: string | null | undefined): AdCategory | undefined {
  return id && id in AD_CATEGORIES ? AD_CATEGORIES[id as AdCategoryId] : undefined;
}

/** Dónde puede salir un anuncio, y qué categorías van con la sección (publicidad por contexto, sin datos de nadie). */
export type AdPlacement = "feed" | "explorar";
export const AD_PLACEMENTS: Record<AdPlacement, { name: string; context: readonly AdCategoryId[] }> = {
  feed: { name: "Inicio", context: [] },
  explorar: { name: "Explorar", context: ["hoteles", "gastronomia", "viajes", "ocio"] },
};

/** Por debajo de este número de personas, una cifra de audiencia no se enseña: podría señalar a alguien. */
export const MIN_AUDIENCE = 5;
/** Intereses que una persona puede marcar a la vez. */
export const MAX_INTERESTS = 5;
/** Solicitudes de campaña que pueden estar esperando revisión. Con más, el formulario se cierra hasta que Dirección atienda. */
export const MAX_OPEN_REQUESTS = 100;
/** Días que puede durar una campaña. */
export const MAX_CAMPAIGN_DAYS = 90;

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Lo que no se anuncia aquí. Es la primera barrera; la segunda es la persona de Dirección que revisa cada campaña.
 * Cada regla devuelve la frase que lee la empresa.
 */
const FORBIDDEN: readonly { re: RegExp; why: string }[] = [
  { re: /\b(escorts?|scorts?|acompanantes?|prostitu\w*|putas?|chicas? de compania|contactos? (?:eroticos?|sexuales?|intimos?)|citas? (?:sexuales?|eroticas?|a ciegas)|masajes? (?:eroticos?|tantricos?|con final)|sexo (?:real|en persona|ya)|encuentros? (?:sexuales?|intimos?|discretos?)|webcam|camgirls?|onlyfans)\b/, why: "No se anuncian servicios sexuales, contactos ni encuentros." },
  { re: /\b(apuestas?|casino|poker|tragaperras|ruleta|bingo|loterias?|slots?)\b/, why: "No se anuncia juego ni apuestas." },
  { re: /\b(prestamos?|creditos? rapidos?|microcreditos?|criptomonedas?|bitcoin|cripto|forex|trading|inversion(?:es)? garantizadas?|rentabilidad garantizada|dinero facil|hazte rico)\b/, why: "No se anuncian préstamos, criptomonedas ni inversiones." },
  { re: /\b(viagra|cialis|sildenafil\w*|tadalafil\w*|poppers?|anabolizantes?|esteroides?|pastillas?|medicamentos?|sin receta|adelgaza\w*|quema ?grasas?|potenciador(?:es)? sexual(?:es)?|alarga\w* (?:el |tu )?pene|cura(?:r|mos)?)\b/, why: "No se anuncian medicamentos, potenciadores ni productos con promesas de salud." },
  { re: /\b(tabaco|cigarrillos?|habanos?|vape\w*|vapeo|cachimbas?|whisky|vodka|ginebra|tequila|licor(?:es)?|chupitos?|cannabis|cbd|marihuana)\b/, why: "No se anuncia tabaco, vapeo, cannabis ni alcohol de alta graduación." },
  { re: /\b(armas?|pistolas?|navajas?|municion)\b/, why: "No se anuncian armas." },
  { re: /\b(vota|elecciones|partido politico|candidat[oa]s?)\b/, why: "No se admite publicidad política." },
  { re: /\b(100 ?% (?:segur[oa]s?|garantizad[oa]s?|efectiv[oa]s?)|garantia total|milagros?o?s?)\b/, why: "No se admiten promesas absolutas." },
];

/** El texto de un anuncio. Devuelve la frase del rechazo o `null`. */
export function adTextError(text: string): string | null {
  const t = norm(text);
  for (const rule of FORBIDDEN) if (rule.re.test(t)) return rule.why;
  return null;
}

/** El enlace de un anuncio: https, a un dominio con nombre, sin usuario ni contraseña dentro y sin puertos raros. */
export function adUrlError(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "El enlace no es una dirección válida.";
  }
  if (url.protocol !== "https:") return "El enlace tiene que empezar por https://.";
  if (url.username || url.password) return "El enlace no puede llevar usuario ni contraseña.";
  if (url.port && url.port !== "443") return "El enlace no puede llevar un puerto.";
  const host = url.hostname;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i.test(host)) return "El enlace tiene que apuntar a un dominio con nombre.";
  if (/(^|\.)(localhost|local|internal|test|invalid)$/i.test(host)) return "Ese dominio no es público.";
  if (raw.length > 300) return "El enlace es demasiado largo.";
  return null;
}

/** Por qué se enseña un anuncio a una persona. Se le dice siempre. */
export type AdReason = "interest" | "context" | "rotation";

export function adReasonText(reason: AdReason, category: AdCategoryId, placement: AdPlacement): string {
  const name = AD_CATEGORIES[category].name;
  if (reason === "interest") return `Lo ves porque marcaste «${name}» en tus intereses de publicidad. Puedes quitarlo en Ajustes.`;
  if (reason === "context") return `Lo ves por la sección en la que estás (${AD_PLACEMENTS[placement].name}), no por nada que sepamos de ti.`;
  return "Se enseña por turno a las cuentas sin paquete. No se ha elegido para ti.";
}

/**
 * Paquetes de pauta: lo que Dirección ofrece a una empresa. Los precios son la tarifa orientativa de la casa, sin IVA;
 * el precio final de cada campaña lo fija Dirección al activarla. Solo se enseñan en el panel de Dirección.
 */
export type AdPackage = { id: string; name: string; days: number; placements: readonly AdPlacement[]; impressionCap: number | null; priceCents: number; forWhom: string };
export const AD_PACKAGES: readonly AdPackage[] = [
  { id: "presentacion", name: "Presentación", days: 7, placements: ["feed"], impressionCap: 2000, priceCents: 19000, forWhom: "Una marca que quiere probar: una semana en Inicio." },
  { id: "presencia", name: "Presencia", days: 30, placements: ["feed", "explorar"], impressionCap: 10000, priceCents: 59000, forWhom: "Un mes en Inicio y Explorar. El paquete normal." },
  { id: "patrocinio", name: "Patrocinio", days: 90, placements: ["feed", "explorar"], impressionCap: null, priceCents: 149000, forWhom: "Un trimestre sin tope de impresiones, para una marca de la casa." },
];
