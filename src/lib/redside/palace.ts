/**
 * El palacio de El Portal Rojo: sus salas, el guion del chambelán y las guías de rodaje.
 *
 * Todo lo que hay aquí es texto de la casa y reglas fijas: no llama a ningún modelo y no guarda nada.
 * La narrativa se apoya en lo que la sexología describe del deseo (ver `docs/PORTAL_ROJO.md`):
 *  - el deseo crece con la espera y con un obstáculo que salvar;
 *  - se enciende cuando hay permiso para decir lo que fuera se calla;
 *  - se suelta cuando la persona se siente segura: por eso el pacto firmado va antes y no después.
 * No se usa nada de eso para retener a nadie: no hay cuentas atrás falsas, ni rachas, ni avisos insistentes.
 */
export type PalaceRole = "member" | "professional";

export const SALAS = ["vestibulo", "galeria", "pactos", "camara", "boveda", "reglas"] as const;
export type Sala = (typeof SALAS)[number];

export const SALA_NAME: Record<Sala, string> = {
  vestibulo: "El Vestíbulo",
  galeria: "La Galería de las 33 Redside",
  pactos: "El Gabinete de los Pactos",
  camara: "La Cámara",
  boveda: "La Bóveda Roja",
  reglas: "Las Reglas de la Casa",
};

export const SALA_HINT: Record<Sala, Record<PalaceRole, string>> = {
  vestibulo: { member: "Lo que abre tu llave, y por dónde empezar", professional: "Tu palacio: lo que aquí decides tú" },
  galeria: { member: "Treinta y tres juegos, cada uno con su guion de rol", professional: "Treinta y tres juegos: marca de cuáles quieres hablar" },
  pactos: { member: "Tú propones, ella dispone, y los dos firmáis", professional: "Él propone, tú dispones, y los dos firmáis" },
  camara: { member: "Pedir la cámara, grabar y rodar bien", professional: "Conceder la cámara, grabar y rodar bien" },
  boveda: { member: "Lo que ella te ha abierto, y hasta cuándo", professional: "Tu material: quién lo ve y cuánto tiempo" },
  reglas: { member: "Lo que no entra, y qué vale un acuerdo", professional: "Lo que no entra, y qué vale un acuerdo" },
};

/* ── La puerta ──────────────────────────────────────────────── */
export const GATE: Record<PalaceRole, { lead: string; body: string; key: string }> = {
  member: {
    lead: "Detrás de estas puertas se dice en voz alta lo que fuera se calla.",
    body: "Has llegado hasta aquí porque quieres algo más que mirar. Dentro te esperan treinta y tres juegos contados sin rodeos, mujeres que eligen cuáles quieren jugar contigo y una casa que guarda vuestro secreto bajo llave.",
    key: "Esta puerta no se abre con la sesión de fuera. Vuelve a identificarte con la cuenta que tiene El Portal Rojo.",
  },
  professional: {
    lead: "Este palacio es tuyo. Dentro, quien dispone eres tú.",
    body: "Tú eliges de qué se habla, con quién, qué se pacta, qué se graba y quién vuelve a verlo. Él propone. Todo lo demás lo decides tú, y lo puedes cambiar cuando quieras.",
    key: "Esta puerta no se abre con la sesión de fuera. Vuelve a identificarte con tu cuenta de Amante.",
  },
};

/* ── El Vestíbulo ───────────────────────────────────────────── */
export const WELCOME: Record<PalaceRole, readonly string[]> = {
  member: [
    "Deja el reloj en la puerta. Aquí nada corre: el deseo sube mejor despacio.",
    "Primero eliges lo que te enciende. Después se lo propones a ella. Y luego esperas su respuesta, que esa espera ya es parte del juego.",
    "Lo que ella acepte queda escrito y firmado por los dos. Con el pacto en la mano os podéis soltar: sabéis hasta dónde llega, y sabéis la palabra que lo detiene todo.",
  ],
  professional: [
    "Aquí no vienes a que te elijan. Vienes a elegir.",
    "Marca los juegos de los que te apetece hablar: él solo verá los que coincidan con los suyos. Cuando te proponga algo, aceptas todo, una parte, o nada, sin dar motivos.",
    "Lo que aceptes queda escrito con tus límites y tu palabra de seguridad. Y lo que se grabe es tuyo: tú decides quién lo ve, cuántos días y si alguna vez se regala.",
  ],
};

/**
 * Lo que abre la llave: solo cosas que existen en la app. Tres razones, no una lista de adjetivos.
 * El precio sale de `PLANS["portal-rojo"]`; aquí no se repite la cifra.
 */
export const KEY_OPENS: ReadonlyArray<{ title: string; line: string; items: readonly string[] }> = [
  {
    title: "Entrar donde casi nadie entra",
    line: "El palacio tiene su propia puerta y su propio pase. Dentro solo hay Amantes verificadas que han querido abrir aquí su Portal Rojo.",
    items: [
      "Las 33 Redside, cada una con su guion de rol, su raíz histórica y sus cuidados",
      "Solo ves de ella lo que coincide con lo tuyo, y ella de ti",
      "Llamas sin límite y tu llama la primera de la fila, como en Macho Alfa",
    ],
  },
  {
    title: "Atreverte con red",
    line: "Decir lo que deseas cuesta menos cuando sabes que hay reglas, y que ella las ha puesto.",
    items: [
      "Propuestas de hasta seis prácticas, con tu idea escrita",
      "Acuerdo firmado por los dos, con huella SHA-256 y palabra de seguridad",
      "Cupido sin tope de intensidad y un chambelán que te lleva sala a sala",
    ],
  },
  {
    title: "Guardarlo para volver",
    line: "Lo que se rueda aquí no se pierde ni se escapa: vive en La Bóveda Roja, y ella tiene la llave.",
    items: [
      "La Cámara: grabar dentro de la app, con el permiso que ella concede antes",
      "La Bóveda Roja: las piezas que ella te abre, mientras sigas dentro del palacio",
      "Guía de rodaje paso a paso, del trípode a la luz",
    ],
  },
];

export const NO_PRICE_NOTE =
  "El paquete paga la entrada al palacio y todo lo de arriba. AFRODITAS no pone precio a ninguna práctica ni a ninguna grabación, no reserva y no cobra encuentros.";

/* ── El chambelán ───────────────────────────────────────────── */
export type GuideState = {
  role: PalaceRole;
  name: string;
  /** Prácticas marcadas, de 0 a 33. */
  chosen: number;
  /** Personas con las que puede hablar dentro. */
  partners: number;
  proposalsPending: number;
  proposalsTotal: number;
  agreementsToSign: number;
  agreementsInForce: number;
  conventionSigned: boolean;
  permitsPending: number;
  permitsLive: number;
  /** Amado: piezas que puede ver ahora. Amante: piezas vivas en su bóveda. */
  pieces: number;
  /** Amado: la primera pieza abierta, para enseñársela. */
  reveal: { title: string; by: string } | null;
  /** Amante: peticiones de «regálame todo» sin responder. */
  requestsPending: number;
};

export type GuideStep = {
  sala: Sala;
  /** De 1 a 5: por dónde va en el recorrido. */
  step: number;
  say: string;
  cta: string;
};

export const GUIDE_STEPS = 5;

/**
 * El chambelán mira por dónde va cada persona y le dice el siguiente paso. Reglas fijas, en orden:
 * lo que espera respuesta de alguien va antes que lo que solo depende de ti.
 */
export function palaceGuide(s: GuideState): GuideStep {
  if (s.role === "professional") {
    if (s.proposalsPending > 0) {
      return { sala: "pactos", step: 3, say: `${s.name}, ${s.proposalsPending === 1 ? "hay una propuesta esperándote" : `hay ${s.proposalsPending} propuestas esperándote`}. Léela con calma: aceptas todo, una parte o nada.`, cta: "Ver las propuestas" };
    }
    if (s.agreementsToSign > 0) return { sala: "pactos", step: 3, say: "Tienes un acuerdo a falta de tu firma. Sin las dos firmas no vale.", cta: "Ir a los acuerdos" };
    if (s.permitsPending > 0) return { sala: "camara", step: 4, say: "Te han pedido abrir la cámara. Se enciende solo si tú lo concedes, y por las horas que tú digas.", cta: "Decidir sobre la cámara" };
    if (s.requestsPending > 0) return { sala: "boveda", step: 5, say: "Te han pedido una copia de lo que habéis creado. Solo tú puedes regalarla.", cta: "Abrir La Bóveda Roja" };
    if (s.chosen === 0) return { sala: "galeria", step: 2, say: `Bienvenida a tu palacio, ${s.name}. Empieza por la galería: toca la puerta de los juegos de los que te apetece hablar. Nadie verá los que no coincidan con los suyos.`, cta: "Recorrer la galería" };
    if (!s.conventionSigned) return { sala: "boveda", step: 5, say: "Si quieres grabar y guardar material, antes se firma tu convenio con la casa. Léelo entero: dice quién lo ve, quién lo regala y cómo lo retiras.", cta: "Leer el convenio" };
    if (s.pieces === 0) return { sala: "camara", step: 4, say: "Tu bóveda está vacía. Una pieza corta, con personaje y una sola práctica, dice más que una larga. La guía de rodaje te lleva de la mano.", cta: "Ir a La Cámara" };
    return { sala: "boveda", step: 5, say: `Tienes ${s.pieces === 1 ? "una pieza" : `${s.pieces} piezas`} en la bóveda. Tú decides a quién se abre cada una y cuántos días.`, cta: "Abrir La Bóveda Roja" };
  }

  if (s.agreementsToSign > 0) return { sala: "pactos", step: 3, say: `${s.name}, ella ya ha dicho que sí. Falta tu firma en el acuerdo: léelo entero antes.`, cta: "Ir a los acuerdos" };
  if (s.reveal) {
    return { sala: "boveda", step: 5, say: `${s.reveal.by} te ha abierto «${s.reveal.title}». Tiene fecha de cierre: mírala mientras está abierta.`, cta: "Abrir La Bóveda Roja" };
  }
  if (s.chosen === 0) return { sala: "galeria", step: 2, say: `Bienvenido, ${s.name}. Empieza por la galería: treinta y tres puertas. Toca las que te encienden y abre el guion de las que te intriguen.`, cta: "Recorrer la galería" };
  if (s.partners === 0) return { sala: "vestibulo", step: 1, say: "Ya sabes lo que deseas. Ahora falta con quién: enciende una llama fuera del palacio y vuelve cuando haya match con una Amante que tenga su Portal Rojo abierto.", cta: "Volver al vestíbulo" };
  if (s.proposalsTotal === 0) return { sala: "pactos", step: 3, say: "Hay alguien dentro con quien coincides. Proponle una o dos prácticas, no seis: lo que se pide con precisión se concede mejor.", cta: "Hacer una propuesta" };
  if (s.proposalsPending > 0) return { sala: "pactos", step: 3, say: "Tu propuesta está en sus manos. No insistas: aquí la espera forma parte del juego.", cta: "Ver mis propuestas" };
  if (s.permitsLive > 0) return { sala: "camara", step: 4, say: "La cámara está concedida y el permiso caduca solo. Antes de grabar, lee la guía de rodaje: dos minutos que cambian la pieza.", cta: "Ir a La Cámara" };
  if (s.agreementsInForce > 0 && s.permitsPending === 0) return { sala: "camara", step: 4, say: "Tenéis un acuerdo firmado. Si los dos queréis guardarlo, pídele la cámara: ella decide si se enciende.", cta: "Pedir la cámara" };
  return { sala: "galeria", step: 2, say: "Vuelve a la galería cuando quieras: lo que deseas cambia, y aquí puedes cambiarlo.", cta: "Recorrer la galería" };
}

/* ── La Cámara: guía de rodaje ──────────────────────────────── */
export type GuideBlock = { title: string; hint: string; points: readonly string[] };

export const FILMING_GUIDE: readonly GuideBlock[] = [
  {
    title: "Antes de encender la cámara",
    hint: "Lo que se dice primero",
    points: [
      "Habladlo con la ropa puesta: qué se graba, qué no, y si salen las caras.",
      "La primera toma es siempre la misma: los dos decís ante la cámara vuestro alias y que queréis grabar. Diez segundos que lo dejan claro para siempre.",
      "Teléfono en modo avión: una llamada corta la grabación y una notificación se cuela en el sonido.",
      "Limpia la lente con un paño. La grasa de los dedos es la causa número uno de una imagen lechosa.",
      "Batería por encima de la mitad y espacio libre de sobra.",
    ],
  },
  {
    title: "El trípode",
    hint: "Dónde va y a qué altura",
    points: [
      "Para la cama en plano general: a dos metros o dos y medio, y a la altura de la cadera (entre 90 y 110 cm).",
      "Más bajo, a 40 cm y mirando hacia arriba, alarga el cuerpo y da poder a quien está de pie.",
      "Para grabar desde arriba hace falta un brazo y un trípode con contrapeso. Nunca un móvil en equilibrio sobre vuestras cabezas.",
      "Siempre en el suelo, nunca sobre el colchón: cada movimiento haría temblar la imagen.",
      "Abre las tres patas del todo, nivela, bloquea la rótula y haz una prueba de diez segundos antes de empezar.",
    ],
  },
  {
    title: "El encuadre",
    hint: "Qué entra en el plano y qué no",
    points: [
      "Horizontal para la cama; vertical si la escena es de pie.",
      "Deja aire arriba y a los lados: os vais a mover más de lo que creéis.",
      "Usa la cámara normal (1x), no el gran angular (0,5x): deforma los cuerpos en los bordes.",
      "Mira el fondo antes que a vosotros. Fuera fotos, correo, ventanas con vistas reconocibles y cualquier cosa con un nombre.",
      "Si se pactó no enseñar la cara, encuadra del cuello hacia abajo desde el principio. No se arregla después.",
    ],
  },
  {
    title: "La luz",
    hint: "Una lámpara bien puesta vale más que cinco",
    points: [
      "Una lámpara cálida a un lado, a 45 grados y a la altura de la cara. Tápala con una tela blanca fina o apúntala a la pared para que la luz rebote suave.",
      "Una segunda luz tenue detrás, fuera de plano, separa los cuerpos del fondo.",
      "La luz del techo sola aplasta y saca ojeras: apágala.",
      "No os pongáis delante de una ventana: quedáis en silueta.",
      "Las velas adornan pero no iluminan. Si las usas, deja que salgan en el plano.",
      "Mantén el dedo pulsado sobre la pantalla para bloquear enfoque y exposición: así la imagen no «respira» cada vez que alguien se mueve.",
    ],
  },
  {
    title: "El sonido",
    hint: "La mitad de la pieza se oye",
    points: [
      "El móvil a menos de metro y medio de vosotros.",
      "Sin música: tapa las voces y la respiración, que es lo que se quiere oír.",
      "Apaga el aire acondicionado, el ventilador y la lavadora.",
      "Hablad. Una orden dicha en voz baja se recuerda más que cualquier plano.",
    ],
  },
  {
    title: "Las tres tomas",
    hint: "General, detalle y mirada",
    points: [
      "La general: trípode fijo, entre treinta segundos y un minuto, que cuente dónde estáis y quién manda.",
      "El detalle: a mano y muy cerca. Unas manos, una boca, la piel que se eriza.",
      "La mirada: lo que ve uno de los dos, con el móvil a la altura del pecho.",
      "Tomas cortas, de veinte a cuarenta segundos. Diez tomas buenas valen más que una de veinte minutos.",
      "Acaba cada toma con un gesto, no con la mano yendo a parar la cámara.",
    ],
  },
  {
    title: "Ajustes del móvil",
    hint: "Lo justo, sin menús raros",
    points: [
      "1080p a 30 fotogramas por segundo: se ve bien y pesa poco.",
      "A 60 fotogramas por segundo solo si después quieres cámara lenta.",
      "Cámara trasera siempre que puedas: es mucho mejor que la frontal.",
      "Estabilización activada si grabas a mano; desactivada sobre trípode.",
    ],
  },
  {
    title: "Después de grabar",
    hint: "Verlo juntos, y decidir",
    points: [
      "Vedlo los dos antes de guardarlo. Lo que cualquiera no quiera, no se guarda.",
      "La pieza entra en La Bóveda Roja de ella. Quien ha grabado no se queda copia.",
      "Ella decide a quién se abre y cuántos días. Cualquiera de los dos que aparezca puede retirarla cuando quiera.",
    ],
  },
];

/** Para la Amante: cómo es una buena pieza de bóveda. */
export const PIECE_GUIDE: readonly GuideBlock[] = [
  {
    title: "Un personaje, no tú",
    hint: "El papel te protege y lo enciende a él",
    points: [
      "Elige el personaje del guion de la práctica, o inventa el tuyo: un nombre, un vestuario y una frase de entrada.",
      "Empieza vestida. Lo que se quita ante la cámara vale más que lo que ya viene quitado.",
      "Habla dentro del papel: ordena, pregunta, nombra lo que haces. El silencio también, si es tuyo y no un descuido.",
    ],
  },
  {
    title: "Tres actos en dos minutos",
    hint: "Llegada, juego y cierre",
    points: [
      "Llegada (10 a 20 segundos): entras en el plano y dices tu frase.",
      "Juego: una sola práctica por pieza, la que da nombre a la pieza.",
      "Cierre: un gesto final y una mirada. No cortes en mitad de un movimiento.",
      "Entre uno y tres minutos. Tres piezas cortas se ven más que una larga.",
    ],
  },
  {
    title: "Tu cara, tus marcas",
    hint: "Decide antes qué te identifica",
    points: [
      "Decide si sale tu cara antes de grabar, no después.",
      "Si no quieres que te reconozcan: encuadre sin cara, tatuajes y cicatrices cubiertos, y nada tuyo en el fondo.",
      "Nadie más en el plano ni en el sonido. Y nadie que no sepa que se está grabando.",
    ],
  },
  {
    title: "Abrir, cerrar y regalar",
    hint: "El tiempo lo pones tú",
    points: [
      "Abre cada pieza a una persona y por pocos días. Lo que tiene fecha de cierre se mira con más ganas.",
      "Puedes cerrar un acceso antes de tiempo, sin dar motivos.",
      "Regalar una pieza es decisión tuya y de nadie más.",
      "Retirar una pieza la quita de la vista en el acto y borra su archivo.",
    ],
  },
];

/** Lo que hoy hace de verdad la cámara de la app. Se enseña junto al botón de grabar. */
export const STORAGE_NOTE =
  "Hoy la casa no tiene todavía almacén privado para vídeo. La cámara graba en tu dispositivo, lo ves aquí y se guarda la ficha de la pieza con su huella SHA-256; el archivo no sale de tu teléfono.";
