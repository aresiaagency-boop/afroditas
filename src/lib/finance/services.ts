/**
 * Planes de placer: el catálogo de la casa.
 *
 * Un plan de placer es contenido o un servicio A DISTANCIA que ofrece una Amante y que un Amado con match puede pedir.
 * Todos se entregan con lo que la app ya tiene: el chat y Reservado. Ninguno es un plan para verse: eso no pasa por
 * AFRODITAS, no tiene precio aquí y la casa no cobra nada por ello (`inPersonError` vigila los textos de ella).
 *
 * Los tipos los define la casa, aquí. La Amante elige cuáles ofrece, con qué título y a qué precio.
 */
export type PlanChannel = "chat" | "reservado";

export type PlanGuide = {
  /** Qué necesitas. */
  needs: readonly string[];
  /** Dónde conseguirlo: tipo de tienda o de herramienta, sin marcas. */
  where: readonly string[];
  /** Cómo se hace, en pasos. */
  steps: readonly string[];
  /** Cómo ponerle precio. */
  pricing: readonly string[];
  /** Lo que no. */
  never: readonly string[];
};

export type PlanKind = {
  id: string;
  name: string;
  /** Qué es, en una frase. */
  what: string;
  /** Qué recibe el Amado. */
  gets: string;
  /** Cómo se entrega. */
  delivery: string;
  /** Por dónde llega: el chat de la app o Reservado. */
  channel: PlanChannel;
  /** Plazo orientativo de entrega, contado desde que la casa confirma el cobro. */
  turnaround: string;
  /** Rango de precio sugerido, en céntimos y sin IVA. Es una orientación: el precio lo pone ella. */
  suggested: readonly [number, number];
  guide: PlanGuide;
};

/** Precio de un plan, en céntimos y sin IVA: de 5 € a 5.000 €. Los mismos límites están en la base de datos. */
export const MIN_PRICE_CENTS = 500;
export const MAX_PRICE_CENTS = 500_000;

/**
 * Reservado guarda hoy la ficha de cada pieza (título, tipo y a quién se abre) con una joya de muestra, no el archivo:
 * la subida de fotos, vídeo y audio todavía no está abierta. Se dice tal cual a las dos partes en los planes que
 * se entregan por Reservado.
 */
export const MEDIA_STORAGE_READY = false;
export const RESERVADO_NOTE =
  "Hoy Reservado guarda la ficha de la pieza, no el archivo: la subida de fotos, vídeo y audio todavía no está abierta. Hasta que lo esté, este plan no se puede entregar entero dentro de la app.";

const HOUSE_SPLIT = "Del precio sin IVA, el 80 % es para ti y el 20 % para la casa. El IVA va aparte.";
const NOT_IN_PERSON = "Nada de verse: un plan de placer es a distancia. Lo demás lo habláis vosotros y no pasa por aquí.";
const NO_THIRD_PARTIES = "Nadie más en la pieza: ni su voz, ni su cara, ni su nombre.";
const NO_PERSONAL_DATA = "Ni tu nombre real, ni tu calle, ni nada que diga dónde vives.";

export const PLAN_KINDS: readonly PlanKind[] = [
  {
    id: "pieza-a-medida",
    name: "Pieza a medida",
    what: "Un vídeo corto pensado para él: un personaje, un guion y su nombre dicho por ti.",
    gets: "Un vídeo de uno a tres minutos, hecho solo para él.",
    delivery: "Se abre a su nombre en Reservado, con el plazo que tú decidas.",
    channel: "reservado",
    turnaround: "De 3 a 5 días",
    suggested: [8_000, 30_000],
    guide: {
      needs: ["Un móvil con buena cámara y un trípode.", "Luz suave y de frente: un aro de luz o una ventana.", "Un fondo limpio y un vestuario para el personaje.", "Un guion de diez líneas."],
      where: ["Trípode y aro de luz: tienda de fotografía o de electrónica.", "Vestuario: lencería, mercería o tienda de disfraces.", "Montaje: el editor de vídeo que ya trae el móvil."],
      steps: ["Pregúntale por el chat qué personaje quiere y qué no.", "Escribe el guion y enséñale solo el arranque.", "Graba dos tomas enteras, en vertical.", "Corta el principio y el final, y revisa el sonido.", "Crea la ficha en Reservado, ábrela a su nombre y marca el pedido como entregado."],
      pricing: ["Cuenta el tiempo entero: guion, vestuario, grabación y montaje.", "Sube el precio si pide repetir o cambiar el guion.", HOUSE_SPLIT],
      never: [NOT_IN_PERSON, NO_THIRD_PARTIES, NO_PERSONAL_DATA, "No entregues nada fuera de la app: aquí queda constancia de lo que se pidió y de lo que se entregó."],
    },
  },
  {
    id: "sesion-de-fotos",
    name: "Sesión de fotos temática",
    what: "Una serie de fotos con el tema que él elija: un vestuario, un ambiente, una historia.",
    gets: "Una serie de ocho a doce fotos, hecha para él.",
    delivery: "Se abre a su nombre en Reservado, con el plazo que tú decidas.",
    channel: "reservado",
    turnaround: "De 2 a 4 días",
    suggested: [6_000, 25_000],
    guide: {
      needs: ["Móvil o cámara, y un trípode con disparador.", "Luz suave: ventana con cortina o aro de luz.", "Dos o tres cambios de vestuario para el tema.", "Un rincón ordenado, sin objetos personales a la vista."],
      where: ["Trípode, disparador y luz: tienda de fotografía o de electrónica.", "Vestuario y telas: lencería, mercería o tienda de segunda mano.", "Retoque: el editor de fotos del móvil."],
      steps: ["Acordad el tema por el chat, con dos o tres palabras.", "Prepara el rincón y prueba la luz con tres fotos.", "Dispara de más y quédate con las mejores.", "Iguala el color de toda la serie.", "Crea las fichas en Reservado, ábrelas a su nombre y marca el pedido como entregado."],
      pricing: ["Pon precio a la serie, no a cada foto.", "Un vestuario nuevo es un gasto: apúntalo en Gastos y tenlo en cuenta.", HOUSE_SPLIT],
      never: [NOT_IN_PERSON, NO_THIRD_PARTIES, "Quita de la foto todo lo que te sitúe: cartas, ventanas reconocibles, matrículas.", NO_PERSONAL_DATA],
    },
  },
  {
    id: "audio-al-oido",
    name: "Audio al oído",
    what: "Un audio grabado para él, con su nombre y el tono que pida.",
    gets: "Un audio de tres a ocho minutos, solo para él.",
    delivery: "Se abre a su nombre en Reservado, con el plazo que tú decidas.",
    channel: "reservado",
    turnaround: "De 1 a 2 días",
    suggested: [2_500, 9_000],
    guide: {
      needs: ["Un móvil y unos auriculares con micrófono.", "Una habitación en silencio, con telas que apaguen el eco.", "Un guion corto, o tres ideas apuntadas."],
      where: ["Auriculares con micrófono: tienda de electrónica.", "Grabadora: la aplicación de notas de voz del móvil.", "Para quitar ruido: un editor de audio gratuito."],
      steps: ["Pregúntale qué quiere oír y cómo quiere que le llames.", "Graba cerca del micrófono, despacio y sin leer.", "Escúchalo entero con auriculares antes de darlo por bueno.", "Crea la ficha en Reservado, ábrela a su nombre y marca el pedido como entregado."],
      pricing: ["Es el plan más rápido de hacer: buen primer precio.", "Cobra más si pide un guion suyo o más minutos.", HOUSE_SPLIT],
      never: [NOT_IN_PERSON, NO_THIRD_PARTIES, NO_PERSONAL_DATA],
    },
  },
  {
    id: "carta-de-deseo",
    name: "Carta de deseo",
    what: "Un relato erótico escrito para él, con lo que le gusta y con su nombre.",
    gets: "Un relato de entre 600 y 1.500 palabras, escrito solo para él.",
    delivery: "Llega por el chat de la app, en uno o varios mensajes.",
    channel: "chat",
    turnaround: "De 2 a 3 días",
    suggested: [3_000, 12_000],
    guide: {
      needs: ["Tres datos suyos: qué le gusta, qué no y cómo quiere que le llames.", "Una hora tranquila para escribir.", "Un sitio donde escribir y guardar el borrador."],
      where: ["Borrador: la aplicación de notas del móvil o un procesador de textos.", "Ideas: tus 33 experiencias y las que coinciden con las suyas.", "Repaso: el corrector ortográfico que ya trae el móvil."],
      steps: ["Hazle tres preguntas por el chat.", "Escribe en segunda persona y en presente.", "Léelo en voz alta y quita lo que sobre.", "Pártelo en mensajes: en cada uno caben 2.000 caracteres.", "Envíalo por el chat y marca el pedido como entregado."],
      pricing: ["Pon precio por relato, no por palabra.", "Una segunda parte es otro pedido.", HOUSE_SPLIT],
      never: [NOT_IN_PERSON, "Solo personajes adultos, y nada que no cuente con el sí de todos.", "No pongas a personas reales con nombre y apellidos.", NO_PERSONAL_DATA],
    },
  },
  {
    id: "rol-por-mensajes",
    name: "Rol por mensajes",
    what: "Una sesión de rol por el chat de la app, con un personaje, unas reglas y un tiempo pactado.",
    gets: "Una sesión de 30 a 60 minutos por el chat, en directo contigo.",
    delivery: "Por el chat de la app, a la hora que acordéis allí.",
    channel: "chat",
    turnaround: "En la semana, el día que acordéis",
    suggested: [4_000, 15_000],
    guide: {
      needs: ["Un personaje y tres reglas claras.", "Una palabra para parar, que valga para los dos.", "Un rato sin interrupciones y el móvil cargado."],
      where: ["Personajes: tus 33 experiencias y lo que él ha marcado.", "Chispas para arrancar: Hermes, en el propio chat.", "Tiempo: el temporizador del móvil."],
      steps: ["Acordad por el chat el personaje, lo que entra y lo que no.", "Fijad día, hora y minutos.", "Abre la sesión en el papel y ciérrala fuera de él, con una frase tuya.", "Al terminar, marca el pedido como entregado."],
      pricing: ["Pon precio por sesión, con los minutos dichos.", "Los minutos de más son otro pedido.", HOUSE_SPLIT],
      never: [NOT_IN_PERSON, "Si alguien dice la palabra de parar, se para.", "Solo personajes adultos.", "El rol no sale del chat de la app: ni teléfono ni otras aplicaciones."],
    },
  },
  {
    id: "diario-de-la-semana",
    name: "Diario de la semana",
    what: "Siete días seguidos con un mensaje privado tuyo cada día, escrito para él.",
    gets: "Un mensaje al día durante siete días: cómo va tu día, qué has pensado, qué te apetece.",
    delivery: "Por el chat de la app, un mensaje cada día.",
    channel: "chat",
    turnaround: "Siete días desde que empieza",
    suggested: [9_000, 35_000],
    guide: {
      needs: ["Un hilo para la semana: un tema o una cuenta atrás.", "Siete ideas apuntadas antes de empezar.", "Diez minutos al día, siempre a la misma hora."],
      where: ["Ideas y borradores: la aplicación de notas del móvil.", "Para no saltarte un día: una alarma diaria.", "Tono: Musa, en Agentes de IA, te propone frases; tú las apruebas y las envías."],
      steps: ["Dile el primer día qué va a recibir y a qué hora.", "Escribe los siete borradores de antemano y retócalos cada día.", "Envía cada mensaje tú, a mano.", "El séptimo día cierra el diario y marca el pedido como entregado."],
      pricing: ["Son siete entregas: no lo pongas al precio de una.", "Si falla un día, se recupera al siguiente con dos.", HOUSE_SPLIT],
      never: [NOT_IN_PERSON, "Nada automático: cada mensaje lo escribes y lo envías tú.", "No cuentes dónde estás ni tus horarios.", NO_PERSONAL_DATA],
    },
  },
  {
    id: "guion-de-fantasia",
    name: "Guion de fantasía",
    what: "Le escribes un guion de juego a su medida: escenas, frases y reglas para que lo viva a su manera.",
    gets: "Un guion de tres a cinco escenas, con sus frases, sus pausas y una palabra para parar.",
    delivery: "Llega por el chat de la app, en uno o varios mensajes.",
    channel: "chat",
    turnaround: "De 3 a 4 días",
    suggested: [5_000, 18_000],
    guide: {
      needs: ["Saber qué fantasía quiere y hasta dónde.", "Una estructura: arranque, tres escenas y cierre.", "Una palabra para parar, escrita en el propio guion."],
      where: ["Estructura: cualquier manual de escritura de escenas sirve.", "Ideas: Cupido le ayuda a él a enfocar la suya; pídele que te la cuente.", "Borrador: un procesador de textos o la aplicación de notas."],
      steps: ["Pídele la idea por el chat y repítesela con tus palabras.", "Escribe cada escena con qué pasa, qué se dice y cuándo se para.", "Añade al principio los cuidados y la palabra de parar.", "Pártelo en mensajes de 2.000 caracteres, envíalo y marca el pedido como entregado."],
      pricing: ["Más escenas, más precio.", "Adaptarlo después es otro pedido.", HOUSE_SPLIT],
      never: [NOT_IN_PERSON, "El guion es para que él lo use como quiera; no incluye que tú estés.", "Solo personajes adultos y escenas donde el no cuenta.", "Nada de lo que queda fuera de El Portal Rojo: sustancias, asfixia, sangre."],
    },
  },
  {
    id: "boveda-abierta",
    name: "Bóveda abierta",
    what: "Treinta días con todo tu Reservado abierto para él.",
    gets: "Acceso durante 30 días a las piezas de tu Reservado, incluidas las que añadas en ese tiempo.",
    delivery: "Abres cada pieza a su nombre en Reservado, con plazo de 30 días.",
    channel: "reservado",
    turnaround: "El mismo día",
    suggested: [3_000, 12_000],
    guide: {
      needs: ["Un Reservado con piezas suficientes para un mes.", "Una pieza nueva cada semana, como poco.", "Un apunte de qué día termina su acceso."],
      where: ["Piezas: tu pestaña Reservado.", "Recordatorio del día de fin: el calendario del móvil.", "Ideas para piezas nuevas: Contenido, en tu panel."],
      steps: ["En Reservado, abre cada pieza a su nombre y elige 30 días.", "Marca el pedido como entregado.", "Cada pieza nueva de ese mes, ábresela también.", "Al acabar el plazo el permiso caduca solo."],
      pricing: ["Mira cuántas piezas tienes: con pocas, precio bajo.", "No lo pongas por debajo de lo que cobras por una pieza suelta.", HOUSE_SPLIT],
      never: [NOT_IN_PERSON, "No prometas un número de piezas nuevas que no vayas a hacer.", NO_THIRD_PARTIES, NO_PERSONAL_DATA],
    },
  },
];

export const PLAN_KIND_IDS: readonly string[] = PLAN_KINDS.map((k) => k.id);

export function getPlanKind(id: string | null | undefined): PlanKind | undefined {
  return id ? PLAN_KINDS.find((k) => k.id === id) : undefined;
}

/** La nota honesta de un tipo: solo la llevan los que se entregan por Reservado mientras no haya subida de archivos. */
export function deliveryNote(kind: PlanKind): string | null {
  return kind.channel === "reservado" && !MEDIA_STORAGE_READY ? RESERVADO_NOTE : null;
}

/** Los apartados de la guía, en el orden en que se leen. */
export const GUIDE_SECTIONS: ReadonlyArray<{ key: keyof PlanGuide; title: string; ordered?: boolean }> = [
  { key: "needs", title: "Qué necesitas" },
  { key: "where", title: "Dónde conseguirlo" },
  { key: "steps", title: "Cómo se hace", ordered: true },
  { key: "pricing", title: "Cómo ponerle precio" },
  { key: "never", title: "Lo que no" },
];
