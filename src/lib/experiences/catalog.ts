import type { Universe } from "@/lib/types";

/**
 * Las 33 experiencias de AFRODITAS.
 *
 * El `name` es el título de hoy, en llano («Cena sin Reloj»). El término antiguo
 * (Convivium, Saturnalia, hetaira…) vive solo en `root`, como origen. Los `id` no cambian.
 *
 * Cada una separa tres cosas:
 *  - `root`  → HECHO histórico documentado, o el aviso expreso de que es leyenda o debate.
 *  - `line`  → la REINTERPRETACIÓN contemporánea que ofrece la casa, entre adultos.
 *  - `story` → relato para el Amado · `guide` → guía práctica para la Amante.
 *
 * Todo ocurre entre adultos, con límites hablados antes y un «para» que siempre se respeta.
 */
export type ExperienceFamily = "compania" | "ritual" | "arte" | "juego" | "poder" | "plural";

export type Experience = {
  id: string;
  n: number;
  name: string;
  universe: Universe;
  family: ExperienceFamily;
  /** Qué es hoy, en una línea sobria. */
  line: string;
  /** Duración orientativa. */
  span: string;
  /** 1 suave · 2 intensa · 3 extrema. */
  intensity: 1 | 2 | 3;
  root: string;
  /** Relato en segunda persona para el Amado. */
  story: string;
  /** Pasos para la Amante. */
  guide: string[];
  /** Cuidado y límites, para los dos. */
  care: string;
  /** Pregunta para abrir conversación tras un match. */
  spark: string;
};

export const FAMILY_NAME: Record<ExperienceFamily, string> = {
  compania: "Compañía",
  ritual: "Ritual",
  arte: "Arte",
  juego: "Juego",
  poder: "Poder",
  plural: "Plural",
};

export const UNIVERSE_ORDER: readonly Universe[] = ["venus", "hathor", "ishtar", "aphrodite"];

/**
 * Las Diosas: las cuatro que dan nombre a los grupos de experiencias.
 * Voz de narradora y palabras llanas. `documented` es lo que cuentan las fuentes;
 * `legend` es mito y se dice como tal («cuentan que…», «dicen que…»). No se mezclan.
 */
export type UniverseMeta = {
  name: string;
  origin: string;
  /** Quién es, en cuatro palabras. */
  epithet: string;
  /** Qué planes hay dentro, en una línea (pista del pliegue). */
  mood: string;
  /** Presentación corta: quién fue y qué vas a encontrar aquí. */
  tale: string;
  documented: string;
  legend: string;
  /** Frase que invita a seguir. */
  hook: string;
};

export const UNIVERSE_META: Record<Universe, UniverseMeta> = {
  venus: {
    name: "Venus",
    origin: "Roma",
    epithet: "La del lujo sin prisa",
    mood: "Cenas largas, baños calientes y fiestas",
    tale: "La del lujo sin prisa. En Roma era la diosa del amor y de la buena vida: cenas largas, baños calientes, fiestas. Aquí están los planes que empiezan con una copa y se olvidan del reloj.",
    documented:
      "En Roma era la diosa del amor, la belleza y la fecundidad. La llamaban Venus Genetrix, «la madre», y Julio César le dedicó un templo en su foro en el año 46 a. C.",
    legend:
      "Cuentan que su hijo Eneas escapó de Troya en llamas y que de él descienden los romanos. Por eso, dicen, toda Roma se sentía un poco hija suya.",
    hook: "Empieza por un café. Lo demás llega solo.",
  },
  hathor: {
    name: "Hathor",
    origin: "Egipto",
    epithet: "La de los cinco sentidos",
    mood: "Masaje, baño, espejo y ritmo lento",
    tale: "La de los cinco sentidos. En Egipto la celebraban con música, perfume y baile hasta el amanecer. Aquí están los planes de piel: masaje, baño, espejo y ritmo lento.",
    documented:
      "Era la diosa egipcia del amor, la música, la danza y la alegría. La pintaban con cuernos de vaca y un disco solar. Sus objetos eran el sistro, que es un sonajero, y el espejo. Su templo mejor conservado está en Dendera.",
    legend:
      "Cuentan que un día su furia estuvo a punto de acabar con todo, y que la calmaron con cerveza teñida de rojo. Bebió, se le pasó el enfado y volvió a ser la diosa de la alegría. De ahí, dicen, viene su fiesta.",
    hook: "Elige un aceite. El resto va despacio.",
  },
  ishtar: {
    name: "Ishtar",
    origin: "Babilonia",
    epithet: "La que manda",
    mood: "Juegos con reglas pactadas: roles y poder",
    tale: "La que manda. Diosa del deseo y de la batalla: cuentan que bajó al inframundo y volvió. Aquí están los juegos con reglas pactadas: roles, poder y quién obedece hoy.",
    documented:
      "Diosa de Mesopotamia del amor y de la guerra, heredera de la Inanna de los sumerios. Su emblema es la estrella de ocho puntas, que también es el de AFRODITAS. La Puerta de Ishtar de Babilonia se levantó hacia el 575 a. C.",
    legend:
      "Cuentan que bajó al inframundo y que en cada una de sus siete puertas tuvo que dejar una joya o una prenda. Llegó sin nada. Y aun así volvió.",
    hook: "Primero se pacta todo. Después, alguien manda.",
  },
  aphrodite: {
    name: "Aphrodite",
    origin: "Grecia",
    epithet: "La de la complicidad",
    mood: "Planes de pareja, de gala y de fiesta",
    tale: "La de la complicidad. Dicen que nació de la espuma del mar. Aquí están los planes de pareja: la cita de gala, la novia por una tarde, la fiesta entre amigos.",
    documented:
      "Diosa griega del amor y la belleza. Su gran santuario estuvo en Pafos, en la isla de Chipre. La estatua que le hizo Praxíteles en el siglo IV a. C., la Afrodita de Cnido, fue un hito del desnudo femenino en la escultura griega.",
    legend:
      "Dicen que nació de la espuma del mar: así lo cuenta el poeta Hesíodo. Y que tenía un ceñidor bordado que volvía irresistible a quien lo llevaba puesto.",
    hook: "Mira cuál te apetece hoy y enciéndela.",
  },
};

export const INTENSITY_NAME = { 1: "Suave", 2: "Intensa", 3: "Extrema" } as const;

const X: Array<Omit<Experience, "n">> = [
  /* ── VENUS · ROMA ─────────────────────────────────────────── */
  {
    id: "primer-cafe",
    name: "Café con Chispa",
    universe: "venus",
    family: "compania",
    line: "Una hora en una terraza para mirarse antes de todo lo demás.",
    span: "1 hora",
    intensity: 1,
    root: "Ovidio, en el Ars Amatoria (hacia el año 2 a. C.), aconseja buscar el encuentro en lugares públicos: los pórticos, el teatro, el circo.",
    story:
      "Llegas antes y eliges la mesa del fondo. Ella entra sin buscarte, como si ya supiera dónde estás. Pide lo mismo que tú. Habláis de la ciudad, de nada, y mientras tanto su rodilla encuentra la tuya bajo la mesa y no se aparta. Cuando remueve el café te mira por encima de la taza. Todavía no ha pasado nada. Ya ha empezado todo.",
    guide: [
      "Elige tú el sitio: uno donde te conozcan y te sientas en casa.",
      "Llega con la conversación preparada: dos preguntas que de verdad te interesen sobre él.",
      "Un solo contacto, breve y deliberado. La contención es lo que se recuerda.",
      "Despídete tú primero y deja una frase a medias para la próxima vez.",
    ],
    care: "Lugar público, hora acordada y alguien de confianza que sepa dónde estás.",
    spark: "Si empezáramos por un café, ¿en qué terraza de tu ciudad me esperarías?",
  },
  {
    id: "convivium",
    name: "Cena sin Reloj",
    universe: "venus",
    family: "compania",
    line: "Una cena larga, sin reloj, donde el postre no está en la carta.",
    span: "3–4 horas",
    intensity: 1,
    root: "El convivium romano era una cena larga: los invitados comían reclinados en el triclinio, con música y conversación entre plato y plato.",
    story:
      "La mesa es para dos y nadie tiene prisa. Ella te da a probar de su tenedor y se queda mirando cómo lo haces. El vino va despacio. A la altura del segundo plato ya no recuerdas qué pediste: recuerdas su hombro, la forma en que se inclina para contarte algo en voz baja, la mano que deja sobre tu muñeca. Pedís la cuenta sin postre. El postre os espera arriba.",
    guide: [
      "Reserva tú o propón dos restaurantes: decidir es parte del papel.",
      "Come de verdad y disfrútalo; el apetito se contagia.",
      "Usa la voz baja para una sola confidencia en toda la cena.",
      "Marca el final de la mesa con un gesto claro: la servilleta, la mirada, «¿subimos?».",
    ],
    care: "Acordad antes qué incluye la velada y hasta qué hora. El alcohol, con medida para los dos.",
    spark: "Cena larga, sin reloj. ¿Qué pedimos para compartir?",
  },
  {
    id: "termas",
    name: "Spa para Dos",
    universe: "venus",
    family: "ritual",
    line: "Baño compartido: agua caliente, vapor, aceite y manos sin prisa.",
    span: "90 minutos",
    intensity: 2,
    root: "Las termas eran el centro de la vida social romana: se pasaba del agua caliente a la tibia y a la fría, con aceites y masaje.",
    story:
      "El vapor borra los bordes de la habitación. Ella prueba el agua con la mano antes de dejarte entrar y se sienta detrás de ti. Te lava los hombros despacio, como si te quitara el día entero de encima. Después cambia el agua por aceite tibio y sus manos bajan sin prisa. Cuando por fin te das la vuelta, el espejo está empañado y no hace falta verlo.",
    guide: [
      "Prepara el baño antes de que llegue: temperatura, toallas templadas, luz baja.",
      "Empieza por lavar, no por acariciar. El cuidado desarma más que la provocación.",
      "Aceite tibio, movimientos largos, del centro hacia fuera.",
      "Deja que sea él quien pida lo siguiente; tú decides el cuándo.",
    ],
    care: "Suelo seco al salir, agua para beber y nada de aceites dentro del agua si hay piel sensible.",
    spark: "¿Agua muy caliente o tibia? Dime cómo te gusta y preparo el baño.",
  },
  {
    id: "saturnalia",
    name: "La Noche del Revés",
    universe: "venus",
    family: "juego",
    line: "Una noche con los papeles cambiados: quien suele mandar, obedece.",
    span: "2 horas",
    intensity: 2,
    root: "En las Saturnales de diciembre se invertían los papeles: según las fuentes, los amos servían la mesa a sus esclavos y mandaba un «rey» elegido por sorteo.",
    story:
      "Esta noche lanzáis una moneda. Sale lo que no esperabas: mandará ella, o mandarás tú, y el otro dirá «sí» hasta el amanecer. Las órdenes empiezan pequeñas —sírveme, desabrocha, espera— y van creciendo con la risa. Descubres que obedecer tiene su propio vértigo y que mandar exige mirar muy bien al otro. A medianoche la moneda vuelve a girar.",
    guide: [
      "Pactad antes tres cosas que nadie ordenará. Eso libera todo lo demás.",
      "Si mandas, pide cosas concretas y posibles; premia cada una.",
      "Si obedeces, hazlo con teatro: lento, mirándole.",
      "Proponed cambiar los papeles a mitad de la noche.",
    ],
    care: "Una palabra para parar el juego, que vale para los dos y no se discute.",
    spark: "Lanzo una moneda: cara mandas tú, cruz mando yo. ¿Qué pides primero?",
  },
  {
    id: "mascaras",
    name: "Dos Desconocidos",
    universe: "venus",
    family: "juego",
    line: "Juego de rol con vestuario: dos desconocidos que se inventan.",
    span: "2 horas",
    intensity: 2,
    root: "La pantomima romana contaba los mitos sin palabras: un bailarín con máscara, música y gesto, capaz de ser todos los personajes.",
    story:
      "No sois vosotros. Ella es la desconocida del bar del hotel, la que no debería estar ahí; tú, el viajero que perdió el último tren. Os presentáis con nombres falsos y os creéis cada mentira. El disfraz hace el resto: con otra piel uno se atreve a pedir lo que con la suya calla. Solo al final, ya sin máscara, os reís de lo bien que os conocen esos dos extraños.",
    guide: [
      "Acordad el guion en tres líneas: quién eres, quién es él, dónde os encontráis.",
      "Elige un vestuario que te cambie la postura, no solo la ropa.",
      "No salgas del personaje a la primera risa: sostenerlo es el juego.",
      "Ten una frase de cierre que os devuelva a vuestros nombres.",
    ],
    care: "Personajes siempre adultos. Si un guion incomoda a cualquiera de los dos, se cambia.",
    spark: "Dame un personaje y un lugar. Yo pongo el vestuario.",
  },
  {
    id: "ars-amatoria",
    name: "Cartas Subidas de Tono",
    universe: "venus",
    family: "arte",
    line: "Lectura en voz alta y cartas: la seducción escrita antes de tocarse.",
    span: "Días de cartas · 1 velada",
    intensity: 1,
    root: "El Ars Amatoria de Ovidio es un manual en verso sobre cómo seducir y conservar el amor; su tercer libro está dirigido a las mujeres.",
    story:
      "Durante una semana solo os escribís. Ella te manda un párrafo cada noche y tú respondes con otro, cada vez más preciso. Cuando por fin os veis, trae las cartas impresas y te pide que leas la tuya en voz alta. Tu propia voz te delata. Ella escucha con los ojos cerrados y, al llegar a la última línea, te quita el papel de las manos.",
    guide: [
      "Abre tú la correspondencia con una escena breve y un detalle sensorial.",
      "Pídele que conteste con un párrafo, no con una frase.",
      "En persona, hazle leer su texto: la vergüenza dulce es el preludio.",
      "Guarda las cartas en vuestra memoria de encuentros.",
    ],
    care: "Lo escrito es de los dos: no se comparte ni se reenvía.",
    spark: "Escríbeme tres líneas sobre cómo empieza la noche. Yo escribo las tres siguientes.",
  },
  {
    id: "floralia",
    name: "Baile Solo para Ti",
    universe: "venus",
    family: "arte",
    line: "Un baile para un solo espectador, con flores y poca tela.",
    span: "1 hora",
    intensity: 2,
    root: "Las Floralia, fiestas de la diosa Flora a finales de abril, tenían fama de licenciosas: autores antiguos mencionan actrices que se desnudaban en escena.",
    story:
      "Te sienta en la butaca y te prohíbe levantarte. Suena una música lenta y ella empieza lejos, casi de espaldas, dejando caer una flor a cada paso. No hay prisa: cada prenda tarda una canción. Se acerca lo justo para que la huelas y vuelve a alejarse. Cuando ya no queda nada que quitar, la última flor cae en tu regazo y ella dice: «ahora sí».",
    guide: [
      "Tres canciones, una por capa. Ensaya la transición, no los pasos.",
      "Míralo poco al principio; cuando lo mires, que lo note.",
      "La regla de «no tocar todavía» la dices tú y la levantas tú.",
      "Termina cerca y quieta: el silencio final es parte del número.",
    ],
    care: "Suelo despejado y calzado con el que sepas moverte. Nada de grabaciones sin acuerdo expreso.",
    spark: "Una butaca, tres canciones y una regla: no levantarte. ¿Aguantarías?",
  },
  {
    id: "villa",
    name: "Finde a Puerta Cerrada",
    universe: "venus",
    family: "compania",
    line: "Un fin de semana encerrados en un hotel, sin agenda y sin que falte nada.",
    span: "Fin de semana",
    intensity: 3,
    root: "Los romanos acomodados se retiraban a sus villas de Bayas, en la bahía de Nápoles, a practicar el otium: tiempo sin obligaciones.",
    story:
      "El viernes cerráis la puerta y colgáis el cartel. Dentro hay fruta, vino frío, una bañera y cuarenta y ocho horas. Perdéis la cuenta de las veces y de las horas: dormís a deshora, desayunáis a media tarde, habláis con la luz apagada de cosas que nunca habías dicho. El domingo, al abrir las cortinas, la ciudad sigue ahí. Vosotros no sois exactamente los mismos.",
    guide: [
      "Acordad antes el marco completo: horas, descansos, comidas y espacio propio.",
      "Lleva tu neceser de bienestar: lo que necesitas para dormir y recuperarte.",
      "Alterna intensidad y pausa; propón un baño, una siesta, una película.",
      "Reserva una hora al día solo para ti y dilo con naturalidad.",
    ],
    care: "Descanso, agua y comida de verdad. Cualquiera de los dos puede pedir pausa o terminar antes.",
    spark: "Cuarenta y ocho horas sin salir de la habitación. ¿Qué no puede faltar en la nevera?",
  },

  /* ── HATHOR · EGIPTO ──────────────────────────────────────── */
  {
    id: "uncion",
    name: "Manos de Seda",
    universe: "hathor",
    family: "ritual",
    line: "Masaje sensual con aceites perfumados, de los pies a la nuca.",
    span: "90 minutos",
    intensity: 2,
    root: "En las escenas de banquete del Reino Nuevo los invitados llevan conos sobre la cabeza, que suelen interpretarse como ungüento perfumado.",
    story:
      "Te tumba boca abajo y te pide que no hagas nada. El aceite llega tibio, con olor a mirra y a algo dulce que no reconoces. Empieza por los pies, sube por las piernas, se detiene donde guardas el cansancio y lo deshace. No sabes cuándo el masaje deja de ser masaje. Sabes que al darte la vuelta ella sigue teniendo las manos llenas de aceite y toda la tarde por delante.",
    guide: [
      "Calienta el aceite en tus manos, nunca directo sobre su piel.",
      "Presión firme en espalda y piernas; ligera, casi de pluma, en el resto.",
      "Acerca tu cuerpo solo cuando su respiración se haya vuelto lenta.",
      "Decide tú el momento de darle la vuelta: es el giro de la escena.",
    ],
    care: "Pregunta por alergias y perfumes. Toallas a mano y ducha al terminar.",
    spark: "Mirra, jazmín o sándalo. Elige el aceite y te digo por dónde empiezo.",
  },
  {
    id: "canto-arpa",
    name: "Serenata Privada",
    universe: "hathor",
    family: "arte",
    line: "Ella canta para ti. Y sigue cantando mientras tú la haces perder el compás.",
    span: "1 hora",
    intensity: 2,
    root: "Las tumbas egipcias conservan «cantos del arpista» que invitan a disfrutar del día presente mientras dura.",
    story:
      "Canta a media voz, sentada al borde de la cama, una canción que no conoces. Te deja escuchar una estrofa entera. Después te hace una seña: puedes acercarte, pero ella no va a dejar de cantar. La recorres despacio con la boca y la melodía tiembla, se alarga, se queda sin letra. Tu única tarea es conseguir que no llegue al último verso.",
    guide: [
      "Elige una canción que sepas de memoria y que te guste cantar.",
      "Canta primero sola, sin mirarlo: que escuche antes de tocar.",
      "Convierte perder el compás en el juego; ríete cuando pase.",
      "Si lo tuyo es un instrumento, toca: la regla es la misma.",
    ],
    care: "La voz necesita aire: postura cómoda y pausas cuando las pidas.",
    spark: "Te canto algo al oído. ¿Qué canción te gustaría no dejarme terminar?",
  },
  {
    id: "danza-hathor",
    name: "Velos Fuera",
    universe: "hathor",
    family: "arte",
    line: "Danza con velos y percusión que termina sobre ti.",
    span: "1 hora",
    intensity: 2,
    root: "Hathor era la diosa egipcia de la música, la danza, el amor y la alegría; su instrumento sagrado era el sistro.",
    story:
      "Unas monedas suenan en su cadera antes de que la veas. Baila descalza, con un velo que usa como si fuera una mano más: te roza la cara, te ata un instante las muñecas, se lo lleva. El ritmo sube y ella con él. Cuando el tambor se detiene está sentada sobre ti, respirando fuerte, y el velo os cubre a los dos.",
    guide: [
      "Calienta diez minutos antes; la cadera lo agradece y se nota.",
      "El velo es tu herramienta: úsalo para tocar sin tocar.",
      "Sube de intensidad con la música, no antes.",
      "Acaba en contacto: sentarte sobre él cierra la danza y abre lo demás.",
    ],
    care: "Espacio libre de muebles con esquinas y suelo que no resbale.",
    spark: "Tengo un velo y una lista de percusión. ¿Te quedas quieto mientras bailo?",
  },
  {
    id: "leche-miel",
    name: "Baño de Leche y Miel",
    universe: "hathor",
    family: "ritual",
    line: "Baño de leche tibia y miel, y después nadie tiene prisa por secarse.",
    span: "90 minutos",
    intensity: 1,
    root: "Los baños de leche de Cleopatra son leyenda sin fuente egipcia. Plinio el Viejo sí cuenta esa costumbre de la romana Popea.",
    story:
      "El agua es blanca y huele a miel. Ella entra primero y te tiende la mano. Dentro todo resbala, todo pesa menos. Te deja caer un hilo de miel en el hombro y lo recoge con los labios, sin apurarse. Fuera hay toallas calientes y una bandeja con higos. La piel os queda suave durante horas; lo comprobáis varias veces.",
    guide: [
      "Dos litros de leche entera y tres cucharadas de miel en agua templada.",
      "Entra tú primero y recíbele dentro.",
      "La miel, en poca cantidad y solo sobre piel sana.",
      "Prepara el después: toallas tibias, fruta, cama abierta.",
    ],
    care: "Pregunta por alergias a lácteos o miel. Aclarado con agua limpia al salir.",
    spark: "Agua blanca, miel y una bandeja de higos. ¿Quién entra primero?",
  },
  {
    id: "espejo",
    name: "Mírame Mirarte",
    universe: "hathor",
    family: "juego",
    line: "Todo ocurre frente a un espejo grande: mirar y ser mirado.",
    span: "1 hora",
    intensity: 2,
    root: "Los espejos egipcios de bronce pulido llevaban a menudo un mango con la figura o el rostro de Hathor.",
    story:
      "Te coloca de pie frente al espejo y se pone detrás. «No me mires a mí: míranos.» Ves sus manos aparecer por tus costados, ves tu propia cara cuando ella te habla al oído. Es extraño y es imposible apartar la vista. Lo que en la oscuridad es solo tacto, aquí tiene imagen, y esa imagen se te queda grabada mucho después de apagar la luz.",
    guide: [
      "Luz cálida y lateral: favorece y no deslumbra.",
      "Dirige su mirada con palabras: «mira aquí», «ahora mírame».",
      "Alterna: un rato eres la que mira, otro la que se deja mirar.",
      "Si se cohíbe, tapa el espejo con tu cuerpo y vuelve poco a poco.",
    ],
    care: "El espejo es el único testigo: nada de cámaras salvo acuerdo expreso de ambos.",
    spark: "¿Te atreves a no cerrar los ojos? Tengo un espejo de cuerpo entero.",
  },
  {
    id: "pintura-piel",
    name: "Body Painting",
    universe: "hathor",
    family: "arte",
    line: "Pintaros el cuerpo con pincel y con las manos, y seguir sin lavaros.",
    span: "2 horas",
    intensity: 2,
    root: "Hombres y mujeres egipcios se pintaban los ojos con kohl y usaban ocre para labios y mejillas; se conservan paletas de cosmética desde época predinástica.",
    story:
      "Hay una sábana vieja en el suelo y cuencos de color. Ella te dibuja una línea fría desde la clavícula hasta la cadera y el pincel te eriza entero. Luego te da otro a ti. Pintáis despacio, después con los dedos, después con todo el cuerpo: cada abrazo deja una huella azul, cada giro mezcla el oro con el rojo. Al final sois un solo cuadro, todavía húmedo.",
    guide: [
      "Pintura corporal al agua, apta para piel; tres o cuatro colores bastan.",
      "Empieza con pincel fino y trazos largos: es una caricia con excusa.",
      "Deja que él pinte también; pídele un dibujo concreto.",
      "Reserva la ducha compartida como último acto.",
    ],
    care: "Solo pintura cosmética y lejos de ojos y mucosas. Sábana o plástico protegiendo el suelo.",
    spark: "Oro, rojo y azul. ¿Dónde me pintarías la primera línea?",
  },
  {
    id: "poemas-nilo",
    name: "Versos al Oído",
    universe: "hathor",
    family: "arte",
    line: "Poesía de amor recitada al oído, verso a verso, prenda a prenda.",
    span: "1 hora",
    intensity: 1,
    root: "Del Reino Nuevo (hacia 1300–1100 a. C.) se conservan poemas de amor en papiros como el Chester Beatty I, donde los amantes se llaman «hermano» y «hermana».",
    story:
      "Ella trae un cuaderno. Lee un verso de hace tres mil años —alguien que cruzaba el río por ver a quien quería— y te pide una prenda a cambio. Otro verso, otra prenda. Algunos los ha escrito ella y no te dice cuáles. Cuando ya no te queda nada que entregar, cierra el cuaderno: el último poema, dice, no está escrito todavía.",
    guide: [
      "Prepara seis versos: tres antiguos y tres tuyos.",
      "Léelos muy cerca, casi sin voz.",
      "Cada verso se paga con una prenda o con un beso donde tú elijas.",
      "Escribid juntos el último y guardadlo en la memoria de encuentros.",
    ],
    care: "Sin prisa y sin público: es una experiencia de silencio.",
    spark: "Un verso por una prenda. Empiezo yo: «Mi corazón se escapa cuando pienso en ti».",
  },
  {
    id: "fiesta-embriaguez",
    name: "Fiesta hasta el Amanecer",
    universe: "hathor",
    family: "compania",
    line: "Una noche de música alta, baile y vino, de las que acaban al amanecer.",
    span: "Una noche",
    intensity: 2,
    root: "En la Fiesta de la Embriaguez se bebía, se cantaba y se bailaba en honor de la diosa; está documentada en el templo de Mut en Karnak y en Dendera.",
    story:
      "Salís. Ella conoce un sitio donde la música está demasiado alta para hablar, así que os decís todo bailando. Hay una copa, luego otra, y un momento en que la pista desaparece y solo queda su espalda contra tu pecho. Volvéis andando, riéndoos de nada. La fiesta no termina al cerrar la puerta: cambia de habitación.",
    guide: [
      "Elige el local y la hora; llegar con plan da seguridad a los dos.",
      "Baila de verdad. Tu disfrute es el espectáculo.",
      "Marca el ritmo de las copas: una de agua por cada una de vino.",
      "Decide tú cuándo se acaba la pista y empieza lo privado.",
    ],
    care: "Beber con medida: un «sí» solo vale si los dos estáis lúcidos. Vuelta en taxi.",
    spark: "Conozco un sitio donde no se puede hablar, solo bailar. ¿Vienes?",
  },
  {
    id: "loto-azul",
    name: "Tantra a Fuego Lento",
    universe: "hathor",
    family: "ritual",
    line: "Respiración, aroma y caricia muy lenta: una hora para llegar adonde otros llegan en minutos.",
    span: "90 minutos",
    intensity: 2,
    root: "El loto azul aparece en incontables escenas egipcias: los invitados lo huelen en los banquetes. Era símbolo de renacer.",
    story:
      "Os sentáis frente a frente y ella te pide que respires con ella. Nada más, durante un rato largo. Luego una mano, luego la otra, tan despacio que cada centímetro es una noticia. El tiempo se estira. Descubres que la lentitud no enfría: afila. Cuando por fin ella acelera, llevas una hora deseándolo y todo tu cuerpo lo sabe.",
    guide: [
      "Empieza con cinco minutos de respiración acompasada, mirándoos.",
      "Una regla: cada caricia dura lo que dura una exhalación entera.",
      "Si él acelera, vuelve a la respiración; tú llevas el tempo.",
      "Incienso o flor fresca: un aroma que luego le recuerde esta hora.",
    ],
    care: "Ambiente ventilado y aromas suaves. Parad si alguien se marea.",
    spark: "Una hora entera sin prisa. ¿Sabes respirar despacio?",
  },

  /* ── ISHTAR · BABILONIA ───────────────────────────────────── */
  {
    id: "siete-puertas",
    name: "Siete Prendas, Siete Deseos",
    universe: "ishtar",
    family: "arte",
    line: "Siete prendas, siete umbrales: en cada uno ella entrega una y pide algo a cambio.",
    span: "1 hora",
    intensity: 2,
    root: "En el Descenso de Inanna al inframundo, la diosa cruza siete puertas y en cada una debe entregar una joya o una prenda.",
    story:
      "Lleva siete cosas puestas y te lo advierte: cada una tiene precio. La corona por una verdad. El collar por un beso donde ella diga. El cinturón por tus manos quietas un minuto entero. Vas pagando y ella va quedando más cerca de sí misma. En la séptima puerta ya no hay nada que quitar ni nada que cobrar. Entonces te deja pasar.",
    guide: [
      "Elige siete piezas, de la más visible a la más íntima.",
      "Ten pensado el «precio» de cada una: palabras, gestos, esperas.",
      "No regales ninguna puerta; si no paga, se queda en el umbral.",
      "La última la abres tú, despacio y mirándole.",
    ],
    care: "Los «precios» se pactan en el tono del juego; ninguno incluye algo que el otro haya vetado.",
    spark: "Llevo siete prendas. La primera cuesta una verdad. ¿Cuál me das?",
  },
  {
    id: "matrimonio-sagrado",
    name: "Noche Entera y Desayuno",
    universe: "ishtar",
    family: "compania",
    line: "Una noche entera como pareja: cena, cama, sueño y despertar juntos.",
    span: "Una noche",
    intensity: 2,
    root: "Himnos sumerios cantan la unión de la diosa Inanna con el rey. Los historiadores discuten si ese rito se representaba físicamente.",
    story:
      "No hay reloj a la vista. Cenáis en bata, os contáis el día, ella apoya los pies en tu regazo. Lo que viene después tiene la calma de quien no se va a marchar: lento, entero, con risa en medio. Te duermes con su pelo en la cara. Por la mañana te despierta el olor del café y su voz preguntándote si has soñado algo.",
    guide: [
      "Acordad la hora de llegada y la de salida: la noche tiene marco.",
      "Trae tu rutina: lo que te pones para dormir, tu desayuno.",
      "La intimidad aquí es conversación tanto como piel; pregunta y escucha.",
      "El despertar es el recuerdo que se lleva: cuídalo.",
    ],
    care: "Descanso real para los dos. Tu espacio y tu sueño también cuentan.",
    spark: "¿Cómo te gusta despertarte? Lo pregunto con intención.",
  },
  {
    id: "senora-batalla",
    name: "Ella Manda",
    universe: "ishtar",
    family: "poder",
    line: "Dominación: ella manda con la voz, tú obedeces y lo agradeces.",
    span: "90 minutos",
    intensity: 3,
    root: "Ishtar era a la vez diosa del amor y de la guerra; se la representa armada y de pie sobre un león.",
    story:
      "Abre la puerta y no sonríe. «De rodillas. Las manos donde yo las vea.» Su voz no admite dudas y descubres que no quieres tenerlas. Te ordena despacio, te corrige con dos dedos bajo la barbilla, te hace esperar hasta que la espera duele bien. Todo premio hay que ganárselo. Cuando al final dice «ahora», obedeces con el cuerpo entero y le das las gracias en serio.",
    guide: [
      "Antes de empezar: límites, palabra de seguridad y qué quiere sentir él.",
      "La autoridad está en la voz baja y en el tiempo, no en la fuerza.",
      "Órdenes cortas, una cada vez; reconoce cada obediencia.",
      "Cierra con cuidado: agua, manta, abrazo y hablar de cómo ha ido.",
    ],
    care: "Palabra de seguridad acordada y respetada al instante. Cuidado posterior siempre.",
    spark: "Dime tus límites y tu palabra para parar. Del resto me encargo yo.",
  },
  {
    id: "lazos",
    name: "Seda y Antifaz",
    universe: "ishtar",
    family: "poder",
    line: "Ataduras suaves con seda y los ojos vendados: rendirse a lo que venga.",
    span: "90 minutos",
    intensity: 3,
    root: "El lapislázuli, traído desde el actual Afganistán, era la piedra de Inanna: los textos la describen adornada con cuentas azules.",
    story:
      "La seda azul te rodea las muñecas con un nudo que podrías deshacer y no quieres. Después, la venda. A oscuras, cada cosa es enorme: un hielo, una pluma, su pelo, su aliento que no sabes dónde va a posarse. No puedes adelantarte a nada. Solo recibir. Cuando te suelta, las marcas se van en una hora; lo demás tarda mucho más.",
    guide: [
      "Seda o cuerda blanda, nudos que se sueltan de un tirón, tijera a mano.",
      "Comprueba circulación: dos dedos deben caber bajo la atadura.",
      "Con la venda puesta, alterna temperaturas y texturas; el ritmo lo pones tú.",
      "Pregunta «¿color?» de vez en cuando: verde sigue, ámbar baja, rojo para.",
    ],
    care: "Nunca en el cuello ni tensando una articulación. Nadie atado se queda solo. Rojo significa parar ya.",
    spark: "Seda azul y los ojos vendados. ¿Confías en mí durante una hora?",
  },
  {
    id: "tablilla",
    name: "Las Reglas del Juego",
    universe: "ishtar",
    family: "poder",
    line: "Un pacto escrito y firmado antes de jugar: deseos, límites y condiciones.",
    span: "30 minutos + la sesión",
    intensity: 2,
    root: "En Mesopotamia los acuerdos se escribían en tablillas de arcilla y cada parte las sellaba con su sello cilíndrico.",
    story:
      "Antes de tocaros, os sentáis a escribir. Ella te pregunta sin pudor qué quieres, qué te da curiosidad, qué no. Lo anota con letra clara. Poner en palabras lo que deseas te acelera más que cualquier caricia. Firmáis los dos. A partir de ese papel, todo lo que ocurra esa noche es exactamente lo que habéis elegido, y por eso podéis ir tan lejos.",
    guide: [
      "Tres columnas: «quiero», «quizá», «no». Rellenadlas los dos.",
      "Lee en voz alta lo que él ha escrito; pregunta por los «quizá».",
      "Añade la palabra de seguridad y la duración.",
      "Guardad el pacto en la memoria de encuentros: se puede reescribir.",
    ],
    care: "El «no» que escribisteis no se negocia durante el juego. Cualquiera puede retirarse del pacto.",
    spark: "Tres columnas: quiero, quizá, no. ¿Qué pones en la primera?",
  },
  {
    id: "disciplina",
    name: "Dulce Castigo",
    universe: "ishtar",
    family: "poder",
    line: "Sado consensuado: azote, pinza y contraste entre el golpe y la caricia.",
    span: "90 minutos",
    intensity: 3,
    root: "Sin base histórica: es práctica contemporánea del BDSM. La alojamos bajo el signo de Ishtar por su doble naturaleza de amor y guerra.",
    story:
      "Has pedido esto y ella te lo recuerda al oído. El primer golpe es casi una pregunta. El segundo ya no. Entre uno y otro, su mano abierta calma lo que acaba de encender, y ese vaivén te vacía la cabeza de todo lo que no sea ahora. Cuentas en voz alta. Llegas más lejos de lo que creías. Después te envuelve en una manta y te sostiene hasta que vuelves.",
    guide: [
      "Negociad antes: zonas, intensidad del uno al diez, marcas sí o no.",
      "Calienta siempre: empieza suave y sube en escalones.",
      "Solo zonas carnosas: nalgas y muslos. Nunca riñones, columna ni cara.",
      "Tras la sesión, cuidado largo: crema, agua, calor y conversación.",
    ],
    care: "Práctica solo para quien la ha pedido expresamente. Palabra de seguridad, sobriedad y cuidado posterior obligatorios.",
    spark: "Del uno al diez, ¿hasta dónde quieres llegar? Empezamos en el tres.",
  },
  {
    id: "adorno",
    name: "Lencería a la Carta",
    universe: "ishtar",
    family: "juego",
    line: "Fetiches de vestuario: tacón, medias, cuero, látex, lencería. Tú eliges, ella lo lleva.",
    span: "1 hora",
    intensity: 2,
    root: "Los textos describen con detalle el ajuar de Ishtar: corona, pendientes, collar, pectoral, cinturón y ajorcas.",
    story:
      "Te pidió que eligieras y elegiste con cuidado. Ahora lo lleva puesto, exactamente como lo imaginabas y mejor. Camina hasta ti para que oigas el tacón. Te deja mirar todo el tiempo que quieras; después te deja tocar la costura, el cierre, el borde de la media. Hay cosas que solo se quitará al final. Hay una que no se quitará.",
    guide: [
      "Pídele que elija entre opciones que tú tengas y te gusten.",
      "Hazle esperar la entrada: el sonido antes que la imagen.",
      "Dale tiempo de mirar. Para quien tiene un fetiche, mirar ya es tocar.",
      "Pregunta qué detalle exacto le atrapa y dáselo despacio.",
    ],
    care: "Solo llevas lo que te resulta cómodo y seguro. Un gusto no obliga a nadie.",
    spark: "Tacón, cuero o encaje. Elige uno y te cuento cómo lo llevo.",
  },
  {
    id: "jardines",
    name: "Maleta para Dos",
    universe: "ishtar",
    family: "compania",
    line: "Escapada de varios días: viajar juntos y que el destino sea lo de menos.",
    span: "2–5 días",
    intensity: 2,
    root: "Los Jardines Colgantes figuran entre las siete maravillas, pero no hay prueba arqueológica de ellos en Babilonia; algunos investigadores los sitúan en Nínive.",
    story:
      "Os encontráis en el aeropuerto como dos que se conocen de siempre. Hay una ciudad nueva, un hotel con terraza, mañanas lentas y una mesa distinta cada noche. Ella sabe pedir en el idioma del lugar y sabe callar mirando el mar. Lo que pasa en la habitación se mezcla con lo que pasa fuera hasta que ya no distingues qué recuerdo es de cuál.",
    guide: [
      "Cerrad por escrito fechas, habitación, gastos y tiempos propios.",
      "Lleva documentación en regla y tu propio medio de vuelta.",
      "Propón un plan al día y deja el resto abierto.",
      "Reserva cada día un rato a solas; vuelve con ganas.",
    ],
    care: "Alguien de confianza conoce tu itinerario. Tú conservas tu pasaporte, tu teléfono y tu dinero.",
    spark: "Tres días, una ciudad con mar. ¿Cuál elegirías para perdernos?",
  },
  {
    id: "arcilla",
    name: "Barro a Cuatro Manos",
    universe: "ishtar",
    family: "arte",
    line: "Modelar barro a cuatro manos con la música adecuada, y dejar que el barro siga.",
    span: "2 horas",
    intensity: 2,
    root: "La arcilla era la materia de Mesopotamia: ladrillos, tablillas y figuras. En el poema de Atrahasis los dioses modelan a la humanidad con barro.",
    story:
      "El torno gira y suena «Unchained Melody», porque ella tiene sentido del humor. Te sienta detrás, te coge las manos y las hunde con las suyas en el barro húmedo. La pieza sube, tiembla, se derrumba; os reís. A la tercera ya no intentáis hacer un cuenco. El barro tibio os sube por los brazos, por el cuello, y lo que estáis modelando ahora es otra cosa.",
    guide: [
      "Arcilla blanda y un cuenco de agua templada; delantal que luego sobrará.",
      "Colócate delante y guía sus manos: tú mandas en el barro.",
      "Deja que la primera pieza se caiga. La risa relaja más que el vino.",
      "Del torno a la piel hay un gesto: una línea de barro en su antebrazo.",
    ],
    care: "Arcilla natural sin aditivos y lejos de mucosas. Plástico en el suelo y ducha cerca.",
    spark: "Tengo arcilla, un torno y una canción muy concreta. ¿Te manchas conmigo?",
  },

  /* ── APHRODITE · GRECIA ───────────────────────────────────── */
  {
    id: "simposio",
    name: "Verdad o Prenda",
    universe: "aphrodite",
    family: "juego",
    line: "Velada de vino, preguntas atrevidas y juegos con prenda.",
    span: "2 horas",
    intensity: 1,
    root: "El simposio griego era la sobremesa con vino rebajado con agua, música y poesía, y juegos como el cótabo: lanzar los posos de la copa contra un blanco.",
    story:
      "Dos copas, una botella y una baraja de preguntas que ella ha escrito a mano. Quien no contesta, bebe; quien miente, paga prenda. Empezáis por lo fácil y a la cuarta ronda ya os estáis contando lo que no sabe nadie. Hay un juego de puntería con el último sorbo. Pierdes a propósito. Ella lo nota y te cobra el doble.",
    guide: [
      "Prepara doce preguntas, de la curiosa a la muy íntima.",
      "Contesta tú también: el juego es de ida y vuelta.",
      "Las prendas las decides tú: empieza por un zapato, no por la camisa.",
      "Vino con agua al lado; la gracia es recordar las respuestas.",
    ],
    care: "Cualquier pregunta se puede pasar sin explicación.",
    spark: "Primera pregunta de la baraja: ¿qué es lo último que te hizo perder la compostura?",
  },
  {
    id: "hetaira",
    name: "Tu +1 de Gala",
    universe: "aphrodite",
    family: "compania",
    line: "Acompañante para un evento: conversación, presencia y complicidad en público.",
    span: "Una velada",
    intensity: 1,
    root: "Las hetairas eran compañeras cultas, formadas en conversación, música y danza; la tradición cuenta entre ellas a Aspasia de Mileto.",
    story:
      "Entras en la sala con ella del brazo y notas cómo cambia la sala. Sabe con quién hablar y de qué; te presenta mejor de lo que tú lo harías. Nadie sospecha el pacto: de vez en cuando su mano en tu espalda te recuerda cómo termina la noche. Aguantáis hasta el brindis. En el ascensor, por fin a solas, ella se quita un pendiente y te lo da a guardar.",
    guide: [
      "Pide el contexto: tipo de evento, quién estará, qué papel tienes.",
      "Vestuario acorde al lugar; la elegancia es no desentonar.",
      "Ten tres temas de conversación propios y escucha el doble de lo que hablas.",
      "Acordad una señal discreta para «nos vamos».",
    ],
    care: "Discreción mutua: lo que se dice en el evento no sale de ahí.",
    spark: "¿A qué tipo de cena te gustaría llegar conmigo del brazo?",
  },
  {
    id: "safo",
    name: "Ellas Dos y Tú",
    universe: "aphrodite",
    family: "plural",
    line: "Dúo: dos amantes que se desean entre sí y te invitan a mirar y a entrar.",
    span: "90 minutos",
    intensity: 3,
    root: "Safo de Lesbos (hacia el 600 a. C.) escribió poesía lírica sobre el deseo entre mujeres; de su obra se conservan sobre todo fragmentos.",
    story:
      "Son dos y al principio no te necesitan. Te sientan a mirar cómo se besan con una calma que no es para ti, y precisamente por eso no puedes apartar los ojos. Tardan en volverse. Cuando lo hacen, una te tiende la mano y la otra te hace sitio. Cuatro manos no son el doble de dos: son otra cosa, y tardas toda la noche en entenderla.",
    guide: [
      "Elige una compañera con la que haya confianza y deseo reales.",
      "Pactad entre vosotras antes: qué hacéis juntas, qué no, y la señal.",
      "Empezad vosotras dos; él entra cuando lo invitáis.",
      "Repartid la atención: ninguno de los tres se queda fuera.",
    ],
    care: "Tres acuerdos, no uno: cada persona pone sus límites. Protección nueva con cada cambio.",
    spark: "Somos dos. ¿Prefieres empezar mirando o que te hagamos sitio desde el principio?",
  },
  {
    id: "tres-gracias",
    name: "Tres no son Multitud",
    universe: "aphrodite",
    family: "plural",
    line: "Trío con tu pareja: ella se une a los dos, con las reglas que pongáis.",
    span: "2 horas",
    intensity: 3,
    root: "Las Cárites o Gracias, tres en la tradición más extendida, acompañaban a Afrodita y representaban el encanto y la alegría.",
    story:
      "Habéis venido los dos, cogidos de la mano y algo nerviosos. Ella lo sabe y empieza por haceros reír. Sirve tres copas, pregunta, escucha. Va tejiendo despacio: primero una mano en cada uno, después os acerca entre vosotros. Tu pareja te mira como hacía años. Lo que os lleváis a casa no es solo el recuerdo de ella: es lo que habéis vuelto a ver el uno en el otro.",
    guide: [
      "Habla con los dos antes, juntos: deseos, miedos y límites de cada uno.",
      "Tu papel es cuidar el vínculo de ellos, no competir con él.",
      "Mira a quien se quede atrás y tráelo de vuelta.",
      "Cierra dejándolos juntos: la última imagen es de la pareja.",
    ],
    care: "Cada uno de los tres puede parar en cualquier momento. Protección nueva con cada cambio.",
    spark: "Para vosotros dos: ¿qué os gustaría que pasara y qué preferís que no?",
  },
  {
    id: "tiaso",
    name: "Fiesta Privada Liberal",
    universe: "aphrodite",
    family: "plural",
    line: "Fiesta privada entre varias parejas y amantes: ambiente liberal con anfitriona.",
    span: "Una noche",
    intensity: 3,
    root: "El tíaso era el cortejo de Dioniso: ménades y sátiros entre música, vino y danza.",
    story:
      "La casa tiene la luz baja y música que no molesta. Hay gente guapa que se saluda con dos besos y una mirada larga. Ella te lleva de la mano, te presenta, te explica al oído las reglas: aquí todo se pregunta y un «no» se agradece. Podéis mirar toda la noche o no mirar nada. En algún momento una puerta se entreabre y ella te pregunta, sonriendo, si entráis.",
    guide: [
      "Solo en espacios con reglas claras y anfitrión responsable.",
      "Acordad antes qué hacéis juntos, qué por separado y qué nunca.",
      "Quédate cerca: eres su guía y su punto de regreso.",
      "Señal pactada para salir de una sala sin dar explicaciones.",
    ],
    care: "Todas las personas adultas y de acuerdo. Se pregunta siempre antes de tocar. Protección nueva con cada persona.",
    spark: "Mirar, que te miren o cruzar la puerta. ¿Por cuál empezarías?",
  },
  {
    id: "palestra",
    name: "Lucha con Aceite",
    universe: "aphrodite",
    family: "juego",
    line: "Lucha de juguete con el cuerpo aceitado: fuerza, risa y piel que resbala.",
    span: "1 hora",
    intensity: 2,
    root: "Los atletas griegos se ungían con aceite de oliva antes de ejercitarse en la palestra y después se limpiaban con el estrígil.",
    story:
      "Una sábana en el suelo, aceite y una apuesta: quien inmovilice al otro tres segundos decide lo siguiente. Ella es más rápida de lo que parece. Os escurrís, os reís, os quedáis sin aliento. Cada agarre es una excusa y los dos lo sabéis. Te gana la primera. La segunda te dejas. La tercera ya no estáis luchando.",
    guide: [
      "Colchoneta o sábana gruesa; aceite en poca cantidad para empezar.",
      "Reglas simples: tres segundos de inmovilización y punto.",
      "Juega a ganar de verdad; el esfuerzo real es lo que enciende.",
      "El premio lo anuncia quien gana, antes de cobrarlo.",
    ],
    care: "Nada de llaves ni presión en cuello y articulaciones. Tocar dos veces el suelo significa soltar.",
    spark: "Apuesto a que te inmovilizo tres segundos. Quien gane decide lo que sigue.",
  },
  {
    id: "cenidor",
    name: "Novia por una Tarde",
    universe: "aphrodite",
    family: "compania",
    line: "Experiencia de novia: besos, ternura, complicidad y deseo sin guion.",
    span: "2–3 horas",
    intensity: 2,
    root: "En la Ilíada (canto XIV) Afrodita presta a Hera su ceñidor bordado, donde residen el amor, el deseo y la palabra que seduce.",
    story:
      "Te abre la puerta como si llegaras a casa. Te besa primero y pregunta después. Hay música puesta, algo en el horno, sus pies descalzos. Os enredáis en el sofá sin decidirlo, a medio hablar. No hay número ni truco: hay alguien que se alegra de verte y te lo hace notar con todo el cuerpo. Al irte, te arregla el cuello de la camisa.",
    guide: [
      "Recibe con un beso y una pregunta personal de la última vez.",
      "Ambiente de casa: música tuya, algo de beber, luz cálida.",
      "Deja que el deseo llegue por el camino de la ternura; no lo fuerces.",
      "Apunta después un detalle suyo en la memoria de encuentros.",
    ],
    care: "La cercanía es parte del servicio y tiene horario: di con cariño cuándo empieza y cuándo acaba.",
    spark: "La próxima vez te abro la puerta descalza. ¿Qué música pongo?",
  },
];

export const EXPERIENCES: readonly Experience[] = X.map((x, i) => ({ ...x, n: i + 1 }));
export const EXPERIENCE_IDS: readonly string[] = EXPERIENCES.map((x) => x.id);
export const EXPERIENCE_COUNT = 33;

const BY_ID = new Map(EXPERIENCES.map((x) => [x.id, x]));
export function getExperience(id: string): Experience | undefined {
  return BY_ID.get(id);
}

/** Lo que puede viajar al navegador de cualquiera: sin relato ni guía. */
export type ExperienceCard = Pick<Experience, "id" | "n" | "name" | "universe" | "family" | "line" | "span" | "intensity">;
export const EXPERIENCE_CARDS: readonly ExperienceCard[] = EXPERIENCES.map(({ id, n, name, universe, family, line, span, intensity }) => ({
  id, n, name, universe, family, line, span, intensity,
}));

export type ExperienceDetail = { voice: "relato" | "guia"; story?: string; guide?: string[]; root: string; care: string };

/**
 * Dos versiones de la misma experiencia. La Amante recibe la guía; cualquier otro rol, el relato.
 * El rol lo decide el servidor: el cliente nunca recibe la versión que no le corresponde.
 */
export function detailFor(role: string, experienceId: string): ExperienceDetail | null {
  const x = getExperience(experienceId);
  if (!x) return null;
  return role === "professional"
    ? { voice: "guia", guide: x.guide, root: x.root, care: x.care }
    : { voice: "relato", story: x.story, root: x.root, care: x.care };
}
