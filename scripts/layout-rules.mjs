// Reglas de la auditoría de maquetación (`layout-audit.mjs`) y del test que vigila `eval/layout.jsonl`.
// Solo usa módulos de Node: se puede importar desde vitest.
import { readFile } from "node:fs/promises";

/**
 * Pantallas por rol: las mismas que recorren las capturas. Se leen del propio `scripts/screenshots.mjs`
 * para que una pantalla nueva añadida allí entre sola en la auditoría, sin una segunda lista que mantener.
 */
export async function screenshotRoutes() {
  const src = await readFile(new URL("./screenshots.mjs", import.meta.url), "utf8");
  const m = src.match(/const ROUTES = (\{[\s\S]*?\n\});/);
  if (!m) throw new Error("No encuentro `const ROUTES = {…};` en scripts/screenshots.mjs");
  const routes = new Function(`return (${m[1]});`)();
  for (const role of ROLES) if (!Array.isArray(routes[role])) throw new Error(`scripts/screenshots.mjs no tiene rutas para el rol «${role}»`);
  return routes;
}

/** Estados que solo mira la auditoría: listas vacías y pantallas compartidas vistas por otro rol. */
export const EXTRA_AUDIT_ROUTES = {
  member: ["/explorar?q=zzzzzzzz", "/explorar?u=venus&ahora=1"],
  professional: ["/perfil/valeria.noir", "/notificaciones", "/ajustes", "/feed"],
  admin: ["/feed", "/explorar", "/mensajes", "/notificaciones", "/ajustes", "/diosas"],
};

export const CHAT_ROUTE = "/mensajes/00000000-0000-4000-8000-000000004050";

/** Diálogos que se abren para medir lo de dentro: rol, ruta y el nombre accesible del botón que lo abre. */
export const MODALS = [
  { role: "member", route: "/feed", open: "Denunciar publicación" },
  { role: "member", route: "/perfil/valeria.noir", open: "Solicitar cita" },
  { role: "member", route: "/ajustes", open: "Eliminar mi cuenta" },
  { role: "professional", route: "/studio", open: "Añadir cita" },
];

/** `touch`: se miden objetivos táctiles. `only`: el estado solo tiene sentido en esas rutas. */
export const VIEWPORTS = {
  "320x640": { width: 320, height: 640, touch: true },
  "360x740": { width: 360, height: 740, touch: true },
  "390x844": { width: 390, height: 844, touch: true },
  "414x896": { width: 414, height: 896, touch: true },
  "768x1024": { width: 768, height: 1024, touch: true },
  // Móvil en horizontal.
  "844x390": { width: 844, height: 390, touch: true },
  // Teclado abierto en el chat: el teclado se come la mitad de la pantalla.
  "390x480": { width: 390, height: 480, touch: true, only: [CHAT_ROUTE] },
  "1280x800": { width: 1280, height: 800, touch: false },
  "1440x900": { width: 1440, height: 900, touch: false },
  "1920x1080": { width: 1920, height: 1080, touch: false },
};

export const RULES = {
  "overflow-x": "Nada se sale de la pantalla en horizontal: ni el documento ni un elemento suelto.",
  overlap: "Dos elementos visibles (texto, botón, enlace, chip, campo) no se montan uno sobre otro.",
  covered: "Las barras fijas no tapan contenido: nada bajo la cabecera, nada bajo la barra inferior al final, anclas con margen.",
  symmetry: "Márgenes laterales iguales, centrados de verdad, filas con el mismo alto y ancho, listas con el mismo ritmo.",
  "tap-target": "Objetivos táctiles de 44×44 px como mínimo y 8 px de separación entre vecinos.",
  "clipped-text": "Ningún texto se sale de su caja ni queda recortado con puntos suspensivos ocultando información.",
  "safe-area": "La barra inferior y el final de la página respetan env(safe-area-inset-bottom).",
};

/**
 * Lo que se monta o se recorta A PROPÓSITO. Lista corta: cada entrada dice por qué.
 * `rule` + `sub` (opcional) + selector CSS del elemento (y `other` para el segundo de un par).
 */
export const INTENTIONAL = [
  { rule: "tap-target", sub: "spacing", el: ".ld-dock a", other: ".ld-dock a", why: "La barra inferior es un control segmentado: cada celda es el objetivo entero (≥ 44 px) y las celdas se tocan, como en una barra de pestañas nativa." },
  { rule: "tap-target", sub: "size", el: "p a, li > a.underline, span > a.underline, label a", why: "Enlace dentro de una frase: WCAG 2.5.8 exime a los enlaces en línea; agrandarlos rompería el renglón." },
  { rule: "clipped-text", sub: "clamp", el: ".ld-fold-hint", why: "La pista de un pliegue es un resumen de dos líneas; el contenido completo está al abrirlo." },
  { rule: "clipped-text", sub: "ellipsis", el: "[data-excerpt]", why: "Extracto de un texto que se lee entero al abrirlo (último mensaje de un chat, alias largo con el nombre completo en `title`)." },
  { rule: "overlap", el: "[data-overlay]", other: "*", why: "Rótulo superpuesto a propósito sobre una portada generada (chip «Ahora», nombre sobre la imagen)." },
  { rule: "covered", sub: "scroll-x", el: "[data-scroll-strip]", why: "Tira hecha para deslizar de lado (pestañas del panel, historias, colecciones). Lo activo tiene que verse sin deslizar: eso lo vigila `covered/current-hidden`." },
];

/** Excepciones que no dependen de un selector: las aplica el propio código de medición. Se listan aquí para que consten. */
export const BUILT_IN_EXCEPTIONS = [
  { rule: "overlap", why: "Telón de fondo: lo pintado con z-index negativo detrás del contenido (el escenario de la portada) no «se monta» sobre el texto que lleva delante." },
  { rule: "overlap", why: "Con un diálogo abierto solo se mide lo de dentro: la página de detrás queda tapada a propósito." },
  { rule: "symmetry", sub: "row-height", why: "Dos columnas que apilan pliegues, o un pliegue abierto junto a uno cerrado, miden lo que mide su contenido." },
];

export const ROLES = ["anon", "member", "member-oro", "member-free", "professional", "temple", "admin"];
