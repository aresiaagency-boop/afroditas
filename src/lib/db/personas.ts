/**
 * Las ocho Amantes de la demostración: personajes inventados, todas adultas, cada una con su historia, su carácter,
 * su manera de escribir y su punto del camino hacia El Portal Rojo.
 *
 * Son ficción para enseñar la plataforma: no describen a ninguna persona real y solo se cargan con los datos de
 * ejemplo (simulación o `npm run db:seed-demo`). Todo texto de aquí pasa el filtro de la casa, y los planes de
 * placer, además, la barrera contra el encuentro en persona: lo comprueba `tests/personas.test.ts`.
 */
export type PersonaPlan = { kind: string; title: string; description: string; priceCents: number };
export type PersonaPiece = { title: string; persona: string; practiceId: string; seconds: number };

export type Persona = {
  /** Número de la cuenta de ejemplo (`uid(n)`). */
  n: number;
  alias: string;
  age: number;
  /** Una frase suya, bajo su nombre. */
  motto: string;
  /** Presentación corta del perfil. */
  bio: string;
  /** Su historia, en primera persona. */
  story: string;
  /** Cómo es: tres rasgos para reconocerla. */
  traits: readonly [string, string, string];
  /** Lo que publica, con su voz. */
  posts: readonly string[];
  /**
   * Sus dos imágenes de ejemplo, creadas con IA (`public/demo/<slug>-diosa.webp` y `<slug>-reservado.webp`):
   * el gancho, público y gratis, y la pieza de pago, solo para quien se suscribe. Ninguna es explícita.
   */
  slug: string;
  hook: string;
  paid: string;
  /**
   * Las Redside que ha elegido. `"seed"`: las que ya trae la demostración (Valeria e Isis, de las que dependen otras
   * pantallas). `null`: todavía no ha cruzado la puerta de El Portal Rojo.
   */
  redside: readonly string[] | "seed" | null;
  /** Dónde está en su camino hacia El Portal Rojo y por qué, contado por ella. Para la guía de la demostración. */
  portal: string;
  /** Ha firmado el convenio de La Bóveda Roja. */
  convention: boolean;
  /** Piezas que ya tiene en La Bóveda Roja (fichas de muestra). */
  pieces: readonly PersonaPiece[];
  /** Planes de placer que ofrece, además de los que ya trae la demostración. Solo contenido y servicios a distancia. */
  plans: readonly PersonaPlan[];
};

export const PERSONAS: readonly Persona[] = [
  {
    n: 10,
    alias: "valeria.noir",
    age: 34,
    motto: "La prisa es de mala educación.",
    bio: "Cenas largas, viajes y noches sin reloj. Elijo con quién y lo hablo antes: me gusta saber a quién tengo delante.",
    story:
      "Tengo 34 años y pasé nueve sirviendo vino en hoteles de cinco estrellas. Ese oficio te enseña a leer una mesa en diez segundos: quién manda, quién finge y quién necesita que alguien decida por él. Una noche me cansé de recomendar la botella y empecé a elegir yo la velada entera.\n\nSoy ordenada hasta la manía. Apunto lo que te gusta, lo que no y cómo tomas el café, y la segunda vez ya no hace falta que me lo digas. No improviso: preparo. Y cuando todo está preparado, entonces sí, me dejo llevar.\n\nEn El Portal Rojo soy la señora de la casa. Allí mando yo, pero solo sobre lo que los dos hemos firmado. Eso es lo que me gusta de ese sitio: que el papel va antes que el deseo, y por eso el deseo puede ir tan lejos.",
    traits: ["Manda con guante de seda", "Memoria de elefante", "Humor seco"],
    posts: [
      "Regla de la casa: el móvil boca abajo y la copa llena. Lo demás ya lo hablamos.",
      "Vuelvo a Madrid el jueves. Abro agenda para quien escriba con tiempo y con educación.",
      "Hoy he estrenado vestido negro. No digo más.",
      "Domingo de bata, tostadas y periódico en papel. Las reinas también descansan.",
      "Hay quien pide permiso con la mirada. Me encanta concederlo despacio.",
    ],
    slug: "valeria",
    hook: "Hoy he sido Afrodita en su terraza, con el mar de fondo. La noche de esa misma sesión la guardo para quien se suscribe.",
    paid: "La señora de la casa recibe de noche. La sesión completa a la luz de las velas, solo para suscriptores.",
    redside: "seed",
    portal: "Lo tiene todo hecho: sus Redside elegidas, el convenio firmado, piezas en La Bóveda Roja, planes publicados y una comisión cobrada por recomendar El Portal Rojo a Leo. Es el ejemplo de adónde se llega.",
    convention: true,
    pieces: [],
    plans: [],
  },
  {
    n: 11,
    alias: "isis.dorada",
    age: 31,
    motto: "El cuerpo recuerda lo que la cabeza olvida.",
    bio: "Masaje sensual y tantra en un estudio junto al mar. Aceite templado, música baja y todo el tiempo del mundo.",
    story:
      "Tengo 31 años y soy fisioterapeuta. Durante seis arreglé espaldas en una clínica de Barcelona, con el cronómetro del seguro contando cada minuto. Un día una paciente se echó a llorar en la camilla, no de dolor sino de alivio, y entendí que lo que la gente echa de menos no es un tratamiento: es que alguien la toque sin prisa.\n\nDejé la clínica y monté mi estudio. Mezclo mis propios aceites, caliento las toallas y no miro el reloj. Hablo poco; pregunto mucho con las manos.\n\nEntré en El Portal Rojo por curiosidad y me quedé por el silencio: allí cada cosa se acuerda antes, con sus palabras exactas, y cuando por fin empieza ya no hay nada que explicar. El hielo y la miel los pongo yo.",
    traits: ["Lenta a propósito", "Habla con las manos", "Coleccionista de aceites"],
    posts: [
      "Aceite de almendra, un punto de canela y las toallas en el calentador. Así empieza una tarde.",
      "Respira en cuatro tiempos. Suelta en ocho. El resto es cosa mía.",
      "He cambiado la música del estudio: ahora solo cuerdas. Ya me diréis.",
      "Ritual Hathor: baño, masaje y espejo. Sin teléfono.",
      "Lunes de agenda cerrada. Hoy las manos descansan.",
    ],
    slug: "isis",
    hook: "Hathor por una tarde: lino blanco, oro y aceite templado. El ritual entero lo enseño a quien se suscribe.",
    paid: "El baño de la diosa, paso a paso. Vapor, loto y aceite: solo para suscriptores.",
    redside: "seed",
    portal: "Está a un paso del final: convenio firmado, una pieza en La Bóveda Roja, dos planes y un acuerdo con Adrián que ella ya ha firmado. Le falta recomendar El Portal Rojo a alguien.",
    convention: true,
    pieces: [],
    plans: [],
  },
  {
    n: 12,
    alias: "lucrezia.v",
    age: 38,
    motto: "El lujo es que nadie te meta prisa.",
    bio: "Acompañante para eventos, regatas y fines de semana en la costa. Cuatro idiomas y ninguna pregunta de más.",
    story:
      "Tengo 38 años y media vida en puertos. Trabajé once temporadas en una empresa de chárter entre Génova, Ibiza y Marbella: yo era la que conseguía lo imposible a las tres de la mañana y la que sabía qué invitado no podía sentarse junto a cuál.\n\nAprendí que la gente con todo lo que se puede comprar sigue queriendo lo mismo: que la miren con atención. Eso sé hacerlo. Me visto para la ocasión, hablo de pintura si hace falta y callo cuando el mar ya lo dice todo.\n\nA El Portal Rojo llegué tarde y con desconfianza. Leí el convenio dos veces antes de firmarlo, como leo todo. Todavía no he grabado nada: mi primera pieza va a ser exactamente como yo quiera o no va a ser.",
    traits: ["Irónica", "Perfeccionista", "Sabe estar en cualquier mesa"],
    posts: [
      "Marbella amanece con poniente. Día de lino y sombrero.",
      "Me han regalado un libro de Sorolla. Quien acierta con un regalo ya tiene media cena ganada.",
      "Regata el sábado. Yo voy de espectadora, que es donde mejor se ve.",
      "No contesto mensajes de una sola palabra. Tampoco los escribo.",
      "Una terraza, un vermut y nadie esperándome. Eso también es lujo.",
    ],
    slug: "lucrezia",
    hook: "Venus en su villa. Me costó elegir el rojo. Lo que pasó al caer el sol, para suscriptores.",
    paid: "Atardecer en el estanque, satén dorado y ninguna prisa. Serie completa, solo para suscriptores.",
    redside: ["adoracion", "reina-sentada", "banquete-sobre-la-piel", "secreto-de-candaules", "jardines-colgantes", "desnudo-ante-la-reina"],
    portal: "Ha elegido seis Redside y ha firmado el convenio, pero aún no ha grabado. Su siguiente paso es la primera pieza, y lo dice ella: «o es perfecta o no es».",
    convention: true,
    pieces: [],
    plans: [{ kind: "carta-de-deseo", title: "Carta desde cubierta", description: "Una carta larga, escrita a mano y fotografiada, con lo que haría contigo una tarde sin viento.", priceCents: 7000 }],
  },
  {
    n: 13,
    alias: "ishtar.rouge",
    age: 36,
    motto: "Primero se firma. Después se juega.",
    bio: "Fantasía, dominación y juego de rol con guion. Los límites se escriben antes y se respetan siempre.",
    story:
      "Tengo 36 años y vengo del teatro. Dirigí escena durante una década en salas pequeñas de Valencia, y de ahí me quedaron dos cosas: sé cuándo una pausa vale más que una frase, y no dejo nada al azar.\n\nMis sesiones tienen libreto. Antes de empezar te pregunto qué quieres, qué no y cuál es tu palabra para parar; lo escribo y lo firmamos. Hay quien cree que eso le quita misterio. Es al revés: cuando sabes exactamente dónde está la pared, puedes correr hacia ella sin miedo.\n\nEl Portal Rojo es mi casa. Fue de las primeras cosas que marqué entera: las cuerdas, el código, la reina sentada. Allí la gente llega sabiendo a qué viene, y yo no tengo que explicar que mandar es, sobre todo, cuidar.",
    traits: ["Rigurosa", "Teatral", "Cuida mientras manda"],
    posts: [
      "Ensayo general. Se abre el telón cuando yo diga.",
      "Tres preguntas antes de empezar: qué quieres, qué no, y cuál es tu palabra. Sin las tres no hay función.",
      "He escrito un guion nuevo. Tiene dos papeles y uno ya está ocupado.",
      "Las cuerdas se cuidan como los instrumentos: aceite, sombra y paciencia.",
      "Obedecer es un arte. Mandar bien, también.",
    ],
    slug: "ishtar",
    hook: "Ishtar ante su puerta. Se abre el telón. El segundo acto, con cuerdas rojas, solo para quien se suscribe.",
    paid: "Segundo acto: el trono y las cuerdas. Dirijo yo. Serie completa, solo para suscriptores.",
    redside: [
      "cuerdas-del-zigurat", "sado-a-medida", "codigo-de-la-reina", "leon-de-ishtar", "azotes-lupercalia", "un-dia-a-sus-ordenes", "reina-sentada",
      "desnudo-ante-la-reina", "adoracion", "a-sus-pies", "cera-tibia", "atado-al-mastil", "vestido-de-onfale", "juguetes-de-bronce",
    ],
    portal: "El Portal Rojo es su terreno: catorce Redside, convenio firmado, dos piezas en La Bóveda Roja, dos planes y una recomendación de El Portal Rojo a Darío esperando respuesta.",
    convention: true,
    pieces: [
      { title: "El código, artículo primero", persona: "La reina que dicta", practiceId: "codigo-de-la-reina", seconds: 112 },
      { title: "Cuerdas, ensayo general", persona: "La directora de escena", practiceId: "cuerdas-del-zigurat", seconds: 147 },
    ],
    plans: [
      { kind: "guion-de-fantasia", title: "Tu obediencia, por escrito", description: "Un guion de juego a tu medida, con tus límites, tus órdenes y tu palabra para parar.", priceCents: 9000 },
      { kind: "rol-por-mensajes", title: "Una hora bajo mi código", description: "Una hora de rol por el chat. Yo dicto los artículos; tú los cumples.", priceCents: 14000 },
    ],
  },
  {
    n: 14,
    alias: "afro.dita",
    age: 29,
    motto: "Primero bailamos.",
    bio: "Salir, reír, bailar y quedarnos hasta tarde. La experiencia de pareja, sin las discusiones.",
    story:
      "Tengo 29 años y doy clases de baile en Sevilla. Sevillanas, salsa, lo que haga falta: me da igual el compás mientras alguien se atreva a salir a la pista.\n\nEmpecé a acompañar casi sin querer. Un alumno me pidió que fuera con él a la boda de su hermano porque no sabía bailar ni quería ir solo. Lo pasamos tan bien que comprendí que eso también era un oficio: hacer que alguien se sienta bien acompañado. Soy de reírme fuerte, de comer de tu plato y de no mirar la hora.\n\nEn El Portal Rojo soy nueva. Crucé la puerta hace poco y he marcado solo lo que ya sé que me gusta: la miel, el banquete, que me adoren un rato. Lo demás lo iré mirando despacio. Nadie me mete prisa, y eso me gusta del sitio.",
    traits: ["Risa fácil", "Cariñosa", "Curiosa con cuidado"],
    posts: [
      "Feria en tres semanas. Ya tengo vestido, me falta pareja para la primera sevillana.",
      "Hoy clase de salsa con principiantes. El que más pisa es el que más se ríe.",
      "Desayuno de churros en Triana. Quien madruga conmigo, repite.",
      "Me han dicho que bailo con los ojos. No sé qué significa, pero me lo quedo.",
      "Noche de azotea y guitarra. Faltabas tú.",
    ],
    slug: "dita",
    hook: "Primero bailamos: Afrodita en chanclas de oro por el patio del templo. La versión de noche es para suscriptores.",
    paid: "Vestido rojo, pies descalzos y farolillos. El baile entero, solo para suscriptores.",
    redside: ["adoracion", "banquete-sobre-la-piel", "miel-hasta-el-final", "jardines-colgantes"],
    portal: "Acaba de cruzar la puerta y ha elegido cuatro Redside. Le faltan dos para completar el paso y, después, decidir si firma el convenio.",
    convention: false,
    pieces: [],
    plans: [{ kind: "audio-al-oido", title: "Buenas noches, cariño", description: "Cinco minutos de voz para escuchar a oscuras, con tu nombre al principio y al final.", priceCents: 3500 }],
  },
  {
    n: 15,
    alias: "cleo.ambar",
    age: 33,
    motto: "Dos manos están bien. Cuatro, mejor.",
    bio: "Masaje y encuentros a dúo con una compañera de confianza. Recién llegada a la casa: todavía estoy colocando los muebles.",
    story:
      "Tengo 33 años y soy de Bilbao. Fui pastelera de obrador durante ocho: madrugones, manga pastelera y una precisión de relojero. De ahí me viene el pulso y la manía de que todo tenga su temperatura.\n\nTrabajo casi siempre a dúo con una amiga a la que conozco desde hace años. Nos entendemos sin hablar, y eso se nota. Soy tranquila, algo tímida al principio y muy poco tímida después.\n\nLlevo poco en la casa. Me gustó que antes de enseñar mi perfil comprobaran mi edad y mi identidad: prefiero un sitio que pregunte. El Portal Rojo lo miro todavía desde la puerta. Quiero entrar a dúo, con mi compañera, y ella aún se lo está pensando. Sin ella no cruzo.",
    traits: ["Tranquila", "Precisa", "Tímida solo al principio"],
    posts: [
      "Primera publicación. Aún estoy colocando los muebles.",
      "Bilbao con sirimiri y yo con el horno encendido. Hay costumbres que no se pierden.",
      "Mi compañera y yo llevamos seis años trabajando juntas. Nos basta una mirada.",
      "Todo tiene su temperatura: el chocolate, el aceite y las manos.",
      "La casa está terminando de revisar mis papeles para la insignia. Paciencia, que también es un sabor.",
    ],
    slug: "cleo",
    hook: "Mi primera sesión: sacerdotisa de la miel. Poco a poco. Lo que no enseño aquí, para suscriptores.",
    paid: "La bata de seda y el cuenco de miel. Despacio. Solo para suscriptores.",
    redside: null,
    portal: "No ha cruzado la puerta: quiere entrar a dúo con su compañera, que aún se lo piensa. Su camino le enseña qué ganaría dentro, sin empujarla.",
    convention: false,
    pieces: [],
    plans: [],
  },
  {
    n: 16,
    alias: "nyx.sirena",
    age: 27,
    motto: "Lo que no se ve se imagina mejor.",
    bio: "Fotos, vídeo y videollamadas privadas. Publico cada noche y contesto de madrugada.",
    story:
      "Tengo 27 años, vivo en Málaga y soy fotógrafa. Estudié imagen y me pasé tres años retratando bodas ajenas hasta que una noche puse la cámara en el trípode y me retraté a mí. Aquella sesión se vendió mejor que todas las bodas juntas.\n\nSoy animal nocturno y bastante maniática con la luz: una sola fuente, cálida y de lado. Me gusta más sugerir que enseñar, y más que me miren que mirar. Contesto tarde, pero contesto a todo.\n\nEl Portal Rojo me interesó por La Bóveda Roja. Allí mis piezas son mías: yo decido quién las ve y cuánto tiempo, y las retiro cuando quiero. Para alguien que vive de su imagen, eso lo es todo. Ya tengo dos piezas dentro y la tercera está a medio montar.",
    traits: ["Noctámbula", "Obsesiva con la luz", "Prefiere sugerir"],
    posts: [
      "Una sola luz, cálida y de lado. Lo demás lo pone la sombra.",
      "Sesión nueva esta noche. El álbum completo, para suscriptores.",
      "Son las tres de la mañana y estoy contestando mensajes. Buenas noches a los insomnes.",
      "Detrás de cámaras: un trípode, un temporizador y mucha paciencia.",
      "He revelado en blanco y negro. Hay cosas que el color estropea.",
    ],
    slug: "nyx",
    hook: "Una sola luz y un espejo de bronce. Diosa de la noche, autorretrato. La serie completa, para suscriptores.",
    paid: "Detrás del espejo: trípode, temporizador y satén negro. Serie de doce, solo para suscriptores.",
    redside: ["sala-de-espejos", "desnudo-ante-la-reina", "vibracion-de-cleopatra", "papiro-prohibido", "secreto-de-candaules", "olisbos", "culto-a-la-calipigia", "hielo-y-fuego"],
    portal: "Vive de su imagen y El Portal Rojo le da control sobre ella: ocho Redside, convenio firmado, dos piezas en La Bóveda Roja y dos planes. Le falta recomendar El Portal Rojo.",
    convention: true,
    pieces: [
      { title: "Espejo de medianoche", persona: "La fotógrafa retratada", practiceId: "sala-de-espejos", seconds: 88 },
      { title: "Papiro prohibido, capítulo uno", persona: "La lectora en voz baja", practiceId: "papiro-prohibido", seconds: 121 },
    ],
    plans: [
      { kind: "sesion-de-fotos", title: "Doce fotos con tu nombre", description: "Una serie de doce fotos hecha para ti, con la luz y el vestuario que elijas de mi armario.", priceCents: 8000 },
      { kind: "diario-de-la-semana", title: "Mis siete noches", description: "Una nota de voz y una foto cada noche durante una semana, contándote el día.", priceCents: 11000 },
    ],
  },
  {
    n: 17,
    alias: "babel.rosa",
    age: 41,
    motto: "Hablo cuatro idiomas y callo en todos cuando toca.",
    bio: "Viajo contigo: museos de día y la ciudad de noche. Traductora de oficio, conversadora por gusto.",
    story:
      "Tengo 41 años y soy traductora. He trabajado en ferias de Fráncfort, en congresos de Dubái y en cenas donde mi único papel era que dos personas que no se entendían acabaran brindando. De tanto traducir conversaciones ajenas me entraron ganas de tener las mías.\n\nMe gusta viajar con alguien que quiera mirar. Sé qué sala del museo está vacía a las cuatro, dónde se cena tarde en cada ciudad y cuándo conviene no decir nada. No soy de planes cerrados: soy de mapas doblados.\n\nEl Portal Rojo todavía lo miro desde fuera. No es pudor, es método: no firmo nada que no haya leído entero, y eso lleva su tiempo. He leído ya las treinta y tres y he subrayado unas cuantas. Cuando cruce la puerta será sabiendo exactamente a qué.",
    traits: ["Culta sin presumir", "Independiente", "Lee antes de firmar"],
    posts: [
      "Lisboa en tres días: un museo, dos librerías y ninguna prisa.",
      "La mejor palabra del alemán es «Fernweh»: nostalgia de un sitio en el que aún no has estado.",
      "He encontrado una edición de Las mil y una noches en árabe y castellano. Esta semana no salgo.",
      "Se viaja mejor con quien sabe callar en los miradores.",
      "Maleta pequeña, mapa de papel y billete de ida. La vuelta ya se verá.",
    ],
    slug: "rosa",
    hook: "Los jardines colgantes existen, y yo he leído en ellos. Lo que leí de noche lo cuento a quien se suscribe.",
    paid: "Lectura a la luz de un farol, en la terraza. La serie nocturna, solo para suscriptores.",
    redside: null,
    portal: "Aún no ha cruzado la puerta. Lo está leyendo todo antes de decidir. Es el ejemplo de la Amante a la que el camino le enseña qué gana si entra, sin empujarla.",
    convention: false,
    pieces: [],
    plans: [],
  },
] as const;

/** Los Amados de la demostración, para la guía: quién es cada uno y qué enseña su cuenta. */
export const MEMBER_NOTES: ReadonlyArray<{ alias: string; name: string; about: string }> = [
  { alias: "adrian.m", name: "Adrián", about: "Arquitecto, 39 años. Tiene El Portal Rojo. Match con Isis: un acuerdo a medio firmar, una pieza abierta para él y un plan pendiente de pago." },
  { alias: "leo.park", name: "Leo", about: "Productor musical, 35 años. Tiene El Portal Rojo por recomendación de Valeria. Tres planes comprados, facturas, contrato y domiciliación." },
  { alias: "mateo_bcn", name: "Mateo", about: "Informático, 31 años. Paquete Oro: ve lo que su paquete no abre (la red de Templos y El Portal Rojo, cerrados)." },
  { alias: "santi.r", name: "Santi", about: "Médico, 44 años. Paquete Ultra: ve la red de Templos." },
  { alias: "h.dumont", name: "Hugo", about: "Empresario francés, 52 años. Paquete Macho Alfa." },
  { alias: "nico.v", name: "Nico", about: "Estudiante de máster, 26 años. Sin paquete: ha pedido Oro y tiene la transferencia pendiente." },
  { alias: "bruno.s", name: "Bruno", about: "Abogado, 47 años. Ultra. Valeria le ha recomendado Macho Alfa y ha pedido su carta." },
  { alias: "dario.k", name: "Darío", about: "Diseñador, 33 años. Ultra. Match con Ishtar, que le ha recomendado El Portal Rojo." },
  { alias: "ivan.g", name: "Iván", about: "Fotógrafo, 29 años. Sin paquete: es la cuenta de ejemplo del modo gratis. Ve la invitación a El Portal Rojo, la escalera de paquetes y la publicidad." },
  { alias: "marcos.t", name: "Marcos", about: "Comercial, 36 años. Sin paquete. Ha marcado gastronomía, hoteles y perfumería como intereses de publicidad." },
  { alias: "pablo.rv", name: "Pablo", about: "Ingeniero, 41 años. Sin paquete. Mira perfiles y aún no ha encendido ninguna llama." },
  { alias: "alex.dm", name: "Álex", about: "Cocinero, 33 años. Sin paquete. Sigue a varias Amantes por su contenido abierto." },
  { alias: "jorge.l", name: "Jorge", about: "Profesor, 45 años. Sin paquete. Solo ha marcado gastronomía como interés de publicidad." },
  { alias: "raul.b", name: "Raúl", about: "Piloto, 38 años. Sin paquete y sin intereses marcados: la publicidad le sale por turno." },
] as const;

/**
 * El pie de la pieza de ejemplo de la Colección Explícita de cada una (solo suscriptores).
 * En la demostración esa pieza NO lleva imagen: el material explícito lo sube cada Amante, no se genera.
 */
export const EXPLICIT_CAPTIONS: Record<string, string> = {
  valeria: "Colección Explícita. Sin seda y sin prisa: la sesión entera de anoche, de principio a fin. Solo para quien está dentro.",
  isis: "Colección Explícita. El ritual completo, con el aceite y sin el velo. Aquí no corto nada.",
  lucrezia: "Colección Explícita. Lo que en Venecia se hacía con la máscara puesta y nada más. La serie entera, sin recortes.",
  ishtar: "Colección Explícita. Mando yo y se ve todo. La pieza larga, tal como la grabé.",
  dita: "Colección Explícita. El número acaba donde el teatro baja el telón: aquí sigue. Completo.",
  cleo: "Colección Explícita. Ámbar, piel y cámara fija. No hay plano que no enseñe.",
  nyx: "Colección Explícita. De madrugada y sin sábanas: la serie más mía, entera.",
  rosa: "Colección Explícita. La primera que grabo así, sin guardarme nada. Dime qué te parece.",
};
