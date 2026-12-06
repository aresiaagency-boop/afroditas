import type { Universe } from "@/lib/types";

/**
 * Las 33 Redside: el catálogo de El Portal Rojo.
 *
 * Son prácticas de alta intensidad entre personas adultas, contadas sin rodeos. Cada una separa:
 *  - `line`  → qué es, en una frase.
 *  - `play`  → cómo se juega hoy.
 *  - `root`  → de dónde viene la idea. Empieza siempre por «Hecho:», «Leyenda:» o «Inspiración:»;
 *              cuando no hay fuente antigua se dice, no se inventa.
 *  - `care`  → cuidados y límites, para los dos.
 *
 * Reglas de la casa, que valen para las 33 Redside:
 *  - Nada ocurre sin un acuerdo firmado por los dos y una palabra de seguridad.
 *  - La plataforma no pone precio, no reserva y no cobra ninguna práctica. Aquí no hay tarifas:
 *    `intensity` y `commitment` miden cuánto exige cada una, no cuánto cuesta.
 *  - Lo que queda fuera está en `REDSIDE_EXCLUDED`, con su motivo.
 */
export type RedsideKind = "cuerpo" | "poder" | "sentidos" | "mirada" | "juguetes";

export type RedsidePractice = {
  id: string;
  n: number;
  name: string;
  universe: Universe;
  kind: RedsideKind;
  line: string;
  play: string;
  root: string;
  care: string;
  /** 1 suave · 2 sugerente · 3 intensa · 4 atrevida · 5 extrema. */
  intensity: 1 | 2 | 3 | 4 | 5;
  /** Preparación, tiempo y cuidado posterior que pide: de 1 a 5. */
  commitment: 1 | 2 | 3 | 4 | 5;
};

export const REDSIDE_KIND_NAME: Record<RedsideKind, string> = {
  cuerpo: "Cuerpo",
  poder: "Poder",
  sentidos: "Sentidos",
  mirada: "Mirada",
  juguetes: "Juguetes",
};

export const REDSIDE_LEVEL_NAME = { 1: "Suave", 2: "Sugerente", 3: "Intensa", 4: "Atrevida", 5: "Extrema" } as const;
export type RedsideLevel = keyof typeof REDSIDE_LEVEL_NAME;

/** Índice Redside, de 20 a 100: cuánto exige una práctica. No es un precio. */
export function redsideIndex(p: Pick<RedsidePractice, "intensity" | "commitment">): number {
  return p.intensity * 12 + p.commitment * 8;
}

/** Lo que no entra en El Portal Rojo, y por qué. Se enseña tal cual en la sección. */
export const REDSIDE_EXCLUDED: ReadonlyArray<readonly [string, string]> = [
  ["Poppers y cualquier otra sustancia", "Bajan la tensión de golpe y con algunos medicamentos pueden matar. Además tapan el dolor, que es la señal para parar."],
  ["Asfixia y presión en el cuello", "No existe una forma segura de hacerlo."],
  ["Sangre, agujas y cortes", "Riesgo de infección y de lesión permanente."],
  ["Heces", "Riesgo sanitario serio."],
  ["Juegos de edad", "AFRODITAS es solo para adultos, también en la fantasía."],
  ["Cualquier escena en la que el «no» no cuente", "Aquí el «no» y la palabra de seguridad cuentan siempre."],
];

type Raw = Omit<RedsidePractice, "n">;

const R: Raw[] = [
  /* ── Venus · Roma ─────────────────────────────────────────── */
  {
    id: "azotes-lupercalia",
    name: "Azotes de Lupercalia",
    universe: "venus",
    kind: "poder",
    line: "Azotes en las nalgas: primero con la mano, después con pala o fusta blanda.",
    play: "Se empieza suave y se sube por escalones. Quien recibe canta un número del 1 al 10 después de cada tanda; quien da no pasa del número pactado.",
    root: "Hecho: en las Lupercales, cada febrero, los lupercos corrían por Roma golpeando con tiras de piel de cabra a quien se acercaba. Plutarco cuenta que las mujeres ofrecían las manos porque se creía que daba fertilidad.",
    care: "Solo en nalgas y muslos: nunca riñones, columna ni articulaciones. Calentar antes, crema y agua después. Las marcas se hablan antes: si no pueden quedar, se dice.",
    intensity: 3,
    commitment: 2,
  },
  {
    id: "amo-por-una-noche",
    name: "Amo por una Noche",
    universe: "venus",
    kind: "poder",
    line: "Dominación y sumisión con papeles pactados: una persona manda y la otra obedece.",
    play: "Se decide quién manda, cómo se le llama y qué órdenes entran: posturas, tareas, pedir permiso para todo. Dura lo que se haya acordado y se sale del papel con una palabra.",
    root: "Hecho: en las Saturnales, en diciembre, Roma daba la vuelta a los papeles: se cuenta que los amos servían la mesa a sus esclavos y se permitía la burla.",
    care: "Lista de órdenes que sí y que no, por escrito. Al terminar, diez minutos fuera del papel para hablar de cómo ha ido.",
    intensity: 3,
    commitment: 3,
  },
  {
    id: "a-sus-pies",
    name: "A sus Pies",
    universe: "venus",
    kind: "cuerpo",
    line: "Adoración de pies: besarlos, lamerlos, masajearlos y comer o beber lo que ella sirva sobre ellos.",
    play: "Ella sentada, él de rodillas. Baño de pies tibio, masaje con aceite y después fruta, nata o champán servidos sobre el empeine. Ella marca el ritmo y decide cuándo termina.",
    root: "Hecho: Suetonio cuenta que Lucio Vitelio pidió a Mesalina que le dejara descalzarla, y que llevaba su sandalia entre la toga y la túnica y la besaba.",
    care: "Pies recién lavados y uñas cuidadas. Nada caliente sobre la piel. Si hay heridas o hongos, se deja para otro día.",
    intensity: 2,
    commitment: 2,
  },
  {
    id: "banquete-sobre-la-piel",
    name: "Banquete sobre la Piel",
    universe: "venus",
    kind: "sentidos",
    line: "Su cuerpo desnudo es la mesa: se come sobre ella, sin cubiertos y sin manos.",
    play: "Ella tumbada y quieta; sobre su piel, fruta, chocolate y pequeños bocados fríos. Él come despacio, solo con la boca. El postre lo elige ella.",
    root: "Hecho: en el triclinio romano se comía recostado, durante horas. Servir sobre el cuerpo es una reinterpretación de hoy.",
    care: "Preguntar por alergias. Nada caliente, nada pegajoso cerca de los genitales. Toallas templadas a mano y ducha después.",
    intensity: 2,
    commitment: 2,
  },
  {
    id: "sala-de-espejos",
    name: "Sala de Espejos",
    universe: "venus",
    kind: "mirada",
    line: "Sexo rodeados de espejos: verse desde todos los ángulos mientras ocurre.",
    play: "Espejos de pie alrededor de la cama y luz baja. La regla es mirar: a ella, a uno mismo, a los dos. Quien cierra los ojos pierde una prenda o un turno.",
    root: "Hecho: Séneca cuenta que Hostio Cuadra, en tiempos de Augusto, rodeó su alcoba de espejos de aumento para mirarse en el acto.",
    care: "Sin cámaras ni móviles en la habitación: se mira, no se graba. Espejos bien sujetos.",
    intensity: 2,
    commitment: 2,
  },
  {
    id: "juguetes-de-bronce",
    name: "Juguetes de Bronce",
    universe: "venus",
    kind: "juguetes",
    line: "Sesión con juguetes: vibradores, dildos, anillos y succionadores, para ella y para él.",
    play: "Ella abre el cajón y elige el orden. Cada juguete se usa en los dos: lo que prueba uno lo prueba el otro. Gana quien aguante más sin pedir el siguiente.",
    root: "Hecho: el fascinus, un falo de bronce, colgaba en casas, tiendas y cruces de Pompeya como amuleto de buena suerte.",
    care: "Preservativo en cada juguete y uno nuevo al cambiar de persona o de zona. Lubricante de base agua. Limpieza antes y después.",
    intensity: 2,
    commitment: 1,
  },
  {
    id: "cera-tibia",
    name: "Cera Tibia",
    universe: "venus",
    kind: "sentidos",
    line: "Gotas de cera caliente sobre la piel, alternadas con hielo.",
    play: "Velas de masaje o de soja, que funden a baja temperatura. Se deja caer desde alto, primero en la espalda y los muslos. Cada gota, una pausa; después, hielo sobre el mismo punto.",
    root: "Inspiración: las lucernas de aceite que alumbraban las alcobas romanas. El juego con cera es de hoy; no hay fuente antigua.",
    care: "Solo velas pensadas para la piel: las de parafina normal queman. Probar antes en el antebrazo. Lejos de cara, pelo y genitales. Agua fría a mano.",
    intensity: 3,
    commitment: 2,
  },
  {
    id: "garganta-profunda",
    name: "Garganta Profunda",
    universe: "venus",
    kind: "cuerpo",
    line: "Sexo oral profundo, con quien lo recibe marcando el ritmo.",
    play: "Quien lo hace tiene siempre una mano libre: dos toques en el muslo significan parar ya. Se avanza poco a poco y se respira entre tandas.",
    root: "Hecho: los grafitis de Pompeya y los epigramas de Marcial hablan del sexo oral sin ningún rodeo.",
    care: "Con la boca ocupada la palabra de seguridad no sirve: la señal es el toque, y se ensaya antes. Preservativo. Nunca empujar la cabeza.",
    intensity: 3,
    commitment: 2,
  },

  /* ── Hathor · Egipto ──────────────────────────────────────── */
  {
    id: "papiro-prohibido",
    name: "El Papiro Prohibido",
    universe: "hathor",
    kind: "cuerpo",
    line: "Una ruta de posturas difíciles: de pie, en el borde, a contrapelo.",
    play: "Se eligen cinco posturas y se sortea el orden. Cada una dura lo que dura una canción. Si una no sale, se ríe y se pasa a la siguiente.",
    root: "Hecho: el Papiro Erótico de Turín, de hacia 1150 a. C., muestra doce escenas de posturas, varias de ellas acrobáticas.",
    care: "Calentar. Nada de aguantar una postura con dolor de espalda o de rodillas. Superficies firmes, sin muebles que se muevan.",
    intensity: 2,
    commitment: 2,
  },
  {
    id: "miel-hasta-el-final",
    name: "Miel hasta el Final",
    universe: "hathor",
    kind: "sentidos",
    line: "Untar el cuerpo de miel, nata o chocolate y limpiarlo entero con la boca.",
    play: "Ella unta donde quiere y señala el camino. Él no usa las manos. Después se cambian los papeles, o no: lo decide ella.",
    root: "Hecho: en Egipto la miel era ofrenda, medicina y cosmético. El baño de leche de Cleopatra es una tradición muy posterior.",
    care: "Nada con azúcar dentro de la vagina ni del ano: provoca infecciones. Sábana impermeable y ducha después.",
    intensity: 2,
    commitment: 2,
  },
  {
    id: "la-momia",
    name: "La Momia",
    universe: "hathor",
    kind: "poder",
    line: "Envolver el cuerpo entero con vendas o film hasta que no pueda moverse.",
    play: "De los tobillos a los hombros, con la cara siempre libre. Una vez envuelto, ella abre huecos donde quiere y juega con lo que queda al aire.",
    root: "Inspiración: el vendaje ritual de las momias egipcias. Como juego es de hoy; no hay fuente antigua.",
    care: "Nunca cubrir cara ni cuello. Tijeras de punta roma al alcance. Sin apretar en el pecho. Máximo veinte minutos: el cuerpo se calienta deprisa. Nunca dejar sola a la persona envuelta.",
    intensity: 4,
    commitment: 4,
  },
  {
    id: "hielo-y-fuego",
    name: "Hielo y Fuego",
    universe: "hathor",
    kind: "sentidos",
    line: "Juego de temperatura con los ojos vendados: hielo, aliento caliente, metal frío, aceite templado.",
    play: "Quien recibe no ve nada y no sabe qué viene. Se alterna frío y calor por el mismo camino del cuerpo, cada vez más cerca de donde más se nota.",
    root: "Inspiración: el contraste entre el día y la noche del desierto. Como juego es de hoy.",
    care: "El hielo, siempre en movimiento: nunca quieto sobre la piel. Aceite templado, no caliente. Probar todo antes en la muñeca.",
    intensity: 2,
    commitment: 2,
  },
  {
    id: "vibracion-de-cleopatra",
    name: "Vibración de Cleopatra",
    universe: "hathor",
    kind: "juguetes",
    line: "Un vibrador con mando a distancia: una persona lo lleva puesto y la otra tiene el mando.",
    play: "Se decide quién lo lleva. En casa o durante una cena, el mando sube y baja sin avisar. Quien lo lleva no puede pedir nada: solo aguantar el gesto.",
    root: "Leyenda: se repite que Cleopatra usaba una calabaza llena de abejas. Es un cuento moderno; ninguna fuente antigua lo dice.",
    care: "En público, discreción total: nadie más forma parte del juego. Una seña para apagarlo. Batería cargada y juguete limpio.",
    intensity: 3,
    commitment: 2,
  },
  {
    id: "crecida-del-nilo",
    name: "La Crecida del Nilo",
    universe: "hathor",
    kind: "poder",
    line: "Control del orgasmo: llevarle al borde una y otra vez, y que sea ella quien decida cuándo.",
    play: "Él avisa cuando está a punto y ella para. Se cuentan las veces. El final llega con su permiso, o no llega hoy: eso también se pacta.",
    root: "Hecho: la crecida anual del Nilo marcaba el calendario egipcio y se esperaba durante meses. Contener y soltar es la metáfora.",
    care: "Pactar antes si puede terminar sin final. Pausas con agua. Si aparece dolor, se acaba el juego.",
    intensity: 3,
    commitment: 2,
  },
  {
    id: "culto-de-isis",
    name: "El Culto de Isis",
    universe: "hathor",
    kind: "juguetes",
    line: "Ella lo penetra a él con un arnés.",
    play: "Se empieza con un dedo, luego un juguete pequeño, y solo después el arnés. Él elige la postura; ella, la velocidad. Se habla todo el rato.",
    root: "Leyenda: Plutarco cuenta que Isis recompuso el cuerpo de Osiris y que, como faltaba el falo, modeló uno nuevo y lo consagró.",
    care: "Mucho lubricante y ninguna prisa. Preservativo en el juguete. Si duele se para: el dolor aquí no forma parte del juego. Higiene antes.",
    intensity: 4,
    commitment: 3,
  },
  {
    id: "puertas-de-duat",
    name: "Las Puertas de Duat",
    universe: "hathor",
    kind: "juguetes",
    line: "Dilatación anal progresiva con dilatadores, de pequeño a grande.",
    play: "Un juego de dilatadores en fila. Se cruza una «puerta» cada vez: respirar, entrar despacio, esperar, y solo entonces pasar a la siguiente. Se llega hasta donde hoy se llegue.",
    root: "Inspiración: en el Libro de las Puertas el viaje nocturno del sol cruza el Duat por doce puertas, una a una.",
    care: "Lubricante en cantidad y reposición constante. Solo juguetes con base ancha. Sin cremas anestésicas y sin poppers: tapan el dolor, que es la señal para parar. Con sangre o dolor agudo se termina.",
    intensity: 4,
    commitment: 4,
  },

  /* ── Ishtar · Babilonia ───────────────────────────────────── */
  {
    id: "desnudo-ante-la-reina",
    name: "Desnudo ante la Reina",
    universe: "ishtar",
    kind: "mirada",
    line: "Él desnudo, ella vestida: lo mira, lo examina y le da órdenes.",
    play: "Él se quita una prenda en cada «puerta» que ella nombra, hasta quedar sin nada. Ella sigue vestida todo el tiempo y decide qué hace él con las manos.",
    root: "Leyenda: en el Descenso de Ishtar, la diosa deja una prenda en cada una de las siete puertas del inframundo hasta quedar desnuda.",
    care: "Qué se puede decir y qué no, pactado antes: mirar no es humillar si no se ha pedido. Habitación caliente.",
    intensity: 3,
    commitment: 2,
  },
  {
    id: "leon-de-ishtar",
    name: "El León de Ishtar",
    universe: "ishtar",
    kind: "poder",
    line: "Juego de mascota: él a cuatro patas con collar y correa; ella lo pasea, lo premia y lo corrige.",
    play: "Mientras lleve el collar no habla ni se pone de pie. Aprende tres órdenes; cada una bien hecha tiene premio, cada fallo se repite.",
    root: "Hecho: Ishtar se representa de pie sobre un león, y los leones de la Vía Procesional de Babilonia son su animal.",
    care: "Collar holgado: caben dos dedos. Nunca tirar del cuello. Rodilleras o alfombra. Se sale del papel al quitar el collar.",
    intensity: 4,
    commitment: 3,
  },
  {
    id: "reina-sentada",
    name: "Reina Sentada",
    universe: "ishtar",
    kind: "cuerpo",
    line: "Ella se sienta sobre su cara y él le da sexo oral hasta que ella diga.",
    play: "Él tumbado boca arriba; ella encima, mirando a donde quiera. Ella controla el peso, el ritmo y la duración. Él solo usa la boca.",
    root: "Inspiración: el trono de la diosa. Para la práctica no hay fuente antigua.",
    care: "Ella apoya el peso en las rodillas, no en su cara. Él tiene las manos libres: dos toques en el muslo y ella se levanta al instante.",
    intensity: 3,
    commitment: 2,
  },
  {
    id: "codigo-de-la-reina",
    name: "El Código de la Reina",
    universe: "ishtar",
    kind: "poder",
    line: "Castidad pactada: él no se toca, o lleva una jaula de castidad, durante el plazo que ella fije.",
    play: "Ella dicta sus leyes: cuánto dura, qué tareas hay que cumplir y cómo se gana el permiso. El plazo y las reglas quedan escritos en el acuerdo.",
    root: "Hecho: el Código de Hammurabi, de hacia 1754 a. C., grabó 282 leyes en una estela de piedra.",
    care: "Jaula de la talla correcta y limpieza diaria. Fuera al menor dolor, hinchazón o cambio de color. Plazos cortos al principio. Él conserva siempre una llave de emergencia.",
    intensity: 4,
    commitment: 5,
  },
  {
    id: "jardines-colgantes",
    name: "Jardines Colgantes",
    universe: "ishtar",
    kind: "cuerpo",
    line: "Sexo en columpio: el cuerpo suspendido, sin peso, a la altura que se quiera.",
    play: "Uno de los dos va en el columpio, con piernas en los estribos. El otro lo mueve, lo gira y lo acerca. Se prueban tres alturas.",
    root: "Leyenda: los Jardines Colgantes de Babilonia, una de las siete maravillas. Nadie ha encontrado todavía sus restos.",
    care: "Columpio homologado y anclaje revisado, con el peso máximo a la vista. Nunca colgar de una puerta o de una lámpara. Entrar y salir siempre con ayuda.",
    intensity: 3,
    commitment: 3,
  },
  {
    id: "cuerdas-del-zigurat",
    name: "Cuerdas del Zigurat",
    universe: "ishtar",
    kind: "poder",
    line: "Ataduras con cuerda por todo el cuerpo: muñecas, pecho y piernas, hasta quedar inmóvil.",
    play: "Se ata por pisos, como un zigurat: primero muñecas, luego torso, luego piernas. En cada piso se pregunta. Atado, todo lo demás lo decide quien tiene las cuerdas.",
    root: "Inspiración: las terrazas escalonadas de los zigurats mesopotámicos. Como práctica es de hoy.",
    care: "Cuerda de algodón o yute, nunca cordel fino. Dos dedos de holgura. Vigilar hormigueo y manos frías. Tijeras de seguridad a mano. Nunca dejar sola a una persona atada.",
    intensity: 4,
    commitment: 4,
  },
  {
    id: "sado-a-medida",
    name: "Sado a Medida",
    universe: "ishtar",
    kind: "poder",
    line: "Sadomasoquismo: dolor buscado y dosificado, con pinzas, fusta, pala o látigo de tiras.",
    play: "Antes se dibuja el mapa: zonas que sí, zonas que no, y hasta qué número del 1 al 10. Se sube por escalones y se pregunta el número cada pocos minutos. Quien recibe manda con su palabra.",
    root: "Inspiración: los himnos mesopotámicos llaman a Ishtar señora del combate. La práctica, tal como se hace hoy, es moderna.",
    care: "Nunca cara, cuello, riñones, columna ni articulaciones. Pinzas, quince minutos como mucho. Sin alcohol ni otras sustancias. Después, manta, agua y un rato juntos: el bajón posterior es normal y se acompaña.",
    intensity: 5,
    commitment: 4,
  },
  {
    id: "adoracion",
    name: "Adoración",
    universe: "ishtar",
    kind: "cuerpo",
    line: "Él recorre el cuerpo de ella con la boca, de los pies a la nuca, sin permiso para nada más.",
    play: "Ella tumbada, él de rodillas. Cada parte tiene su tiempo y ella puede pedir que repita. Él no se toca y no pide: solo adora.",
    root: "Hecho: el himno de Iddin-Dagan describe el «matrimonio sagrado», el rito anual en que el rey se unía a la diosa.",
    care: "Ducha antes. Ella dice por dónde no. Termina cuando ella lo dice, no antes.",
    intensity: 2,
    commitment: 2,
  },
  {
    id: "un-dia-a-sus-ordenes",
    name: "Un Día a sus Órdenes",
    universe: "ishtar",
    kind: "poder",
    line: "Servicio erótico de un día entero: él cocina, sirve, da masajes y espera órdenes, con el uniforme que ella elija.",
    play: "Ella entrega la lista por la mañana. Cada tarea bien hecha suma; cada descuido resta. Por la noche se hace la cuenta y ella decide el premio.",
    root: "Hecho: los templos de Ishtar tenían personal consagrado al servicio diario de la diosa.",
    care: "Horario con descansos y comida. Tareas pactadas antes: nada que ponga en riesgo su trabajo, su casa o su salud. Se puede cortar a media jornada.",
    intensity: 3,
    commitment: 4,
  },

  /* ── Aphrodite · Grecia ───────────────────────────────────── */
  {
    id: "lluvia-dorada",
    name: "Lluvia Dorada",
    universe: "aphrodite",
    kind: "cuerpo",
    line: "Orinar sobre el cuerpo del otro, o recibirlo.",
    play: "En la ducha o en la bañera. Se pacta quién da y quién recibe, y hasta dónde: pecho, vientre o piernas. Se termina con una ducha juntos.",
    root: "Leyenda: Zeus llegó hasta Dánae, encerrada en una cámara de bronce, convertido en lluvia de oro.",
    care: "Solo sobre piel sana: nunca en ojos, boca ni heridas. Beber agua antes. Se evita si hay infección de orina. Limpieza completa después.",
    intensity: 4,
    commitment: 3,
  },
  {
    id: "secreto-de-candaules",
    name: "El Secreto de Candaules",
    universe: "aphrodite",
    kind: "mirada",
    line: "Mirar o ser mirado: uno de los dos observa, sin tocar, mientras el otro se muestra.",
    play: "Quien mira tiene su sitio fijo y no interviene. Quien se muestra decide qué enseña y cuánto dura. Solo entran las dos personas del acuerdo.",
    root: "Leyenda: Heródoto cuenta que el rey Candaules escondió a Giges en su alcoba para que viera desnuda a la reina. De ahí viene la palabra candaulismo.",
    care: "Nadie mira sin que la otra persona lo sepa y lo quiera. Sin cámaras ni móviles. Si entrara una tercera persona haría falta otro acuerdo, firmado también por ella.",
    intensity: 3,
    commitment: 3,
  },
  {
    id: "vestido-de-onfale",
    name: "El Vestido de Ónfale",
    universe: "aphrodite",
    kind: "poder",
    line: "Ella lo viste con su ropa: lencería, medias, tacones y maquillaje.",
    play: "Ella elige cada prenda y lo arregla frente al espejo. Vestido así, se mueve y se comporta como ella indique.",
    root: "Leyenda: en las versiones tardías del mito, Heracles sirvió a la reina Ónfale vestido de mujer mientras ella llevaba su piel de león.",
    care: "Sin fotos. Tallas que no aprieten. Se habla antes de qué palabras gustan y cuáles hieren.",
    intensity: 3,
    commitment: 2,
  },
  {
    id: "olisbos",
    name: "Olisbos",
    universe: "aphrodite",
    kind: "juguetes",
    line: "Doble penetración, con un juguete además del cuerpo.",
    play: "Primero cada cosa por separado; después, las dos a la vez, despacio. Quien recibe marca el ritmo con la mano sobre la del otro.",
    root: "Hecho: el olisbos, un falo de cuero, aparece en la Lisístrata de Aristófanes, en los mimos de Herodas y en vasos pintados.",
    care: "Mucho lubricante. Preservativo en el juguete, y uno nuevo si cambia de zona: nunca del ano a la vagina. Parar al primer dolor.",
    intensity: 4,
    commitment: 3,
  },
  {
    id: "beso-negro",
    name: "Beso Negro",
    universe: "aphrodite",
    kind: "cuerpo",
    line: "Sexo oral en el ano.",
    play: "Se pacta quién da y quién recibe. Se llega despacio, por los muslos y las nalgas. Quien recibe decide cuánto dura.",
    root: "Inspiración: el nombre es moderno. Para la práctica no hay ninguna fuente antigua que citar.",
    care: "Ducha justo antes. Barrera de látex para evitar infecciones. No se pasa de ahí a la boca ni a la vagina sin lavar.",
    intensity: 3,
    commitment: 2,
  },
  {
    id: "culto-a-la-calipigia",
    name: "Culto a la Calipigia",
    universe: "aphrodite",
    kind: "cuerpo",
    line: "Sexo anal, con todo el tiempo de preparación que haga falta.",
    play: "Masaje, un dedo, dos, y solo entonces. Quien recibe elige la postura y da la orden de avanzar. Si hoy no entra, hoy no entra.",
    root: "Hecho: la Venus Calipigia, «la de hermosas nalgas», es una estatua helenística que se vuelve a mirarse la espalda. Ateneo cuenta que tuvo templo en Siracusa.",
    care: "Preservativo y mucho lubricante. Sin anestésicos y sin poppers. Nunca del ano a la vagina sin cambiar el preservativo. Con dolor se para.",
    intensity: 4,
    commitment: 3,
  },
  {
    id: "atado-al-mastil",
    name: "Atado al Mástil",
    universe: "aphrodite",
    kind: "sentidos",
    line: "Él atado de pie y ella provocándolo con la voz, el roce y el baile, sin dejarse tocar.",
    play: "Muñecas sujetas a la espalda o a un poste. Ella le habla al oído, se acerca y se aparta. Él puede pedir, pero ella no tiene por qué conceder.",
    root: "Leyenda: Ulises se hizo atar al mástil de su nave para oír el canto de las sirenas sin poder ir hacia ellas.",
    care: "Ataduras holgadas, de las que se abren de un tirón. Como mucho veinte minutos de pie. Si se marea, se suelta y se sienta.",
    intensity: 3,
    commitment: 2,
  },
  {
    id: "menades",
    name: "Ménades",
    universe: "aphrodite",
    kind: "sentidos",
    line: "Mordiscos, arañazos y tirones de pelo durante el sexo, con la fuerza pactada.",
    play: "Se marcan en el cuerpo las zonas permitidas. La intensidad sube con una palabra y baja con otra. Las señales que queden se hablan antes.",
    root: "Leyenda: las ménades, seguidoras de Dioniso, entraban en trance y lo desgarraban todo a su paso.",
    care: "Sin romper la piel. Nunca en cuello ni cara. Uñas limpias y limadas. Si hay que ir a trabajar al día siguiente, se elige dónde no puede verse.",
    intensity: 3,
    commitment: 2,
  },
];

export const REDSIDE: readonly RedsidePractice[] = R.map((x, i) => ({ ...x, n: i + 1 }));
export const REDSIDE_IDS: readonly string[] = REDSIDE.map((x) => x.id);
export const REDSIDE_COUNT = 33;

const BY_ID = new Map(REDSIDE.map((x) => [x.id, x]));
export function getRedside(id: string): RedsidePractice | undefined {
  return BY_ID.get(id);
}
