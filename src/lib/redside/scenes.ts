/**
 * El guion de rol de cada una de Las 33 Redside.
 *
 *  - `persona` → el personaje que ella encarna.
 *  - `opening` → la frase con la que entra en el papel.
 *  - `script`  → cómo se juega la escena, contado para los dos.
 *  - `shot`    → cómo se rueda, si hay permiso de cámara: dónde va el trípode y qué plano la cuenta mejor.
 *
 * Es un guion, no una obligación: cada pareja lo cambia, lo recorta o lo deja. Nada de esto vale sin el acuerdo
 * firmado por los dos, y la palabra de seguridad lo para todo. Aquí tampoco hay precios.
 */
export type RedsideScene = { persona: string; opening: string; script: string; shot: string };

export const REDSIDE_SCENES: Record<string, RedsideScene> = {
  /* ── Venus · Roma ─────────────────────────────────────────── */
  "azotes-lupercalia": {
    persona: "La sacerdotisa de las Lupercales",
    opening: "Has venido a pedir fortuna. Date la vuelta y cuenta en voz alta.",
    script:
      "Ella oficia el rito: te coloca, te calienta la piel con la palma abierta y sube escalón a escalón. Tú das las gracias por cada azote y dices el número. Cuando la piel arde, ella sopla encima, despacio, y decide si mereces la siguiente tanda.",
    shot: "Trípode de lado, a la altura de la cadera, a dos metros. Añade un plano corto de su mano. Sin música: aquí el sonido es media escena.",
  },
  "amo-por-una-noche": {
    persona: "La señora de la casa en Saturnales",
    opening: "Esta noche las llaves las tengo yo. Arrodíllate y pide permiso para mirarme.",
    script:
      "Te da un nombre de servicio y tres reglas, y te las hace repetir. Cada orden cumplida te acerca un paso; cada descuido te devuelve al suelo. Ella no levanta la voz: le basta un dedo para señalar dónde te quiere.",
    shot: "Plano general fijo con ella de pie y tú abajo. La cámara a la altura de sus ojos, para que mande también en el encuadre.",
  },
  "a-sus-pies": {
    persona: "La patricia en su triclinio",
    opening: "Descálzame despacio. Hoy cenas donde yo pise.",
    script:
      "Recostada, te tiende un pie y luego el otro. Los lavas, los besas dedo a dedo y subes solo hasta donde ella señale con la mirada. Lo que sirva sobre su empeine —vino, miel, una uva— se toma con la boca y sin prisa.",
    shot: "Cámara baja, a cuarenta centímetros del suelo, de tres cuartos. Luz cálida lateral que dibuje el arco del pie.",
  },
  "banquete-sobre-la-piel": {
    persona: "La anfitriona del banquete",
    opening: "La mesa está servida, y la mesa soy yo. Sin manos.",
    script:
      "Tendida y quieta, deja que le coloques la fruta, la nata y el vino en el hueco del ombligo. Tú comes siguiendo el camino que ella ha trazado, de la clavícula al vientre. Si tiembla y algo se derrama, lo recoges con la lengua antes de seguir.",
    shot: "Cenital, con el móvil en un brazo sobre la cama y el trípode con contrapeso. Un segundo plano a ras de piel, recorriéndola.",
  },
  "sala-de-espejos": {
    persona: "La dueña de la galería",
    opening: "Mírate mirándome. No apartes los ojos de ninguno de los espejos.",
    script:
      "Te coloca frente al espejo grande y ella detrás, hablándote al oído de lo que los dos estáis viendo. Cada postura se elige por cómo se refleja. La regla es una sola: quien cierre los ojos, pierde el turno.",
    shot: "La cámara apunta al espejo, no a vosotros, y se esconde fuera del reflejo. Enfoque bloqueado en el cristal.",
  },
  "juguetes-de-bronce": {
    persona: "La coleccionista",
    opening: "Abre el cofre. Tú eliges el primero; el orden de los demás lo pongo yo.",
    script:
      "Va sacando las piezas una a una y te cuenta para qué sirve cada una antes de probarla, primero en ella y luego en ti. Tú solo puedes pedir «más» o «otro». El último juguete lo guarda en la mano cerrada hasta el final.",
    shot: "Plano medio fijo sobre la cama, con el cofre en primer término. Planos de detalle de sus manos entre pieza y pieza.",
  },
  "cera-tibia": {
    persona: "La vestal de la llama",
    opening: "Quieto. La vela decide dónde cae y yo decido cuándo.",
    script:
      "Con la vela en alto dibuja sobre tu espalda gota a gota, y entre una y otra pasa un hielo por el mismo camino. Te pide que nombres cada gota: calor, frío, otra. Cuando la cera se enfría, la retira con las uñas, muy despacio.",
    shot: "Luz baja y cálida, con la llama dentro del plano. Trípode a la altura de la cama, de perfil, y exposición bloqueada para que la vela no queme la imagen.",
  },
  "garganta-profunda": {
    persona: "La cortesana de Pompeya",
    opening: "Dos dedos en mi hombro: un toque, sigo; dos, paro. El compás lo llevas tú.",
    script:
      "De rodillas sobre un cojín, empieza con la boca cerrada y los ojos en los tuyos. Tú marcas la hondura con la mano, ella marca el tiempo con la respiración. Antes del final se detiene, te mira y te pregunta dónde lo quieres.",
    shot: "Punto de vista, con el móvil a la altura del pecho. O un perfil fijo a un metro, con la luz detrás de ella para recortar la silueta.",
  },

  /* ── Hathor · Egipto ──────────────────────────────────────── */
  "papiro-prohibido": {
    persona: "La escriba del papiro de Turín",
    opening: "Doce figuras tiene el papiro. Hoy probamos tres, y la última la elijo yo.",
    script:
      "Despliega la lista y la lee en voz alta, describiendo cada postura antes de hacerla. Tú la sostienes, ella se coloca, y cuenta en voz baja lo que aguanta cada figura. La tercera no te la dice: te pone donde quiere y te la enseña con el cuerpo.",
    shot: "Plano general con aire por arriba y a los lados: las posturas de pie se salen de cuadro. Graba en vertical si la escena es de pie.",
  },
  "miel-hasta-el-final": {
    persona: "La sierva de Hathor",
    opening: "Untarme, me unto yo. Limpiarme, me limpias tú, y no dejes nada.",
    script:
      "Con dos dedos se pinta de miel el cuello, el pecho y el interior de los muslos mientras tú miras sin tocar. Después se tumba y te señala por dónde empezar. No se pasa a la siguiente línea hasta que la anterior brilla solo de saliva.",
    shot: "Luz lateral rasante, que hace brillar la miel. Plano corto a ras de piel y otro general desde los pies de la cama.",
  },
  "la-momia": {
    persona: "La embalsamadora",
    opening: "Te envuelvo vuelta a vuelta. Lo único que dejo libre es lo que voy a usar.",
    script:
      "Empieza por los tobillos y sube despacio, apretando lo justo y preguntando en cada vuelta. Cuando ya solo puedes respirar y mirar, se sienta a tu lado y decide por dónde abrir. Tú no eliges nada: sientes.",
    shot: "Cenital para el envoltorio, a cámara fija y entero. Después un plano medio de ella sentada sobre ti.",
  },
  "hielo-y-fuego": {
    persona: "La maga del templo",
    opening: "Véndate los ojos. Adivina qué te toca: si aciertas, sigo; si fallas, repito.",
    script:
      "Sin ver, cada cosa llega de golpe: su aliento caliente, una cuchara helada, aceite tibio, un cubito que baja por la columna. Ella no avisa y cambia de lugar cada vez. Tú dices en voz alta lo que crees que es, y ella te premia con la boca.",
    shot: "Plano medio de tu torso con la venda bien visible. La mesa con los objetos, dentro del cuadro.",
  },
  "vibracion-de-cleopatra": {
    persona: "La reina en audiencia",
    opening: "El mando es tuyo. Yo sostengo la mirada de la sala como si no pasara nada.",
    script:
      "Ella lo lleva puesto bajo el vestido y tú tienes el control en el bolsillo. En la cena, en el pasillo, mientras habla: tú decides cuándo y cuánto. Su juego es no delatarse; el tuyo, lograr que le tiemble la copa.",
    shot: "Grabad solo la parte privada: su cara en primer plano mientras tú manejas el mando fuera de cuadro. En un sitio público no se graba.",
  },
  "crecida-del-nilo": {
    persona: "La que mide la crecida",
    opening: "El río sube cuando yo digo. Avísame cuando estés al borde, y calla.",
    script:
      "Te lleva arriba con la mano, con la boca y con la voz, y cuando avisas se detiene en seco y cuenta hasta veinte mirándote. Una, dos, cinco crecidas. Solo ella sabe cuál es la última, y te lo dice al oído un segundo antes.",
    shot: "Primer plano de tu cara y otro de sus manos. Lo que cuenta esta escena es la espera: deja correr la cámara en los silencios.",
  },
  "culto-de-isis": {
    persona: "Isis recomponiendo a Osiris",
    opening: "Hoy la que entra soy yo. Respira, ábrete y dime cuándo.",
    script:
      "Se ajusta el arnés delante de ti, sin prisa, para que veas lo que viene. Te prepara con aceite y con los dedos, y entra solo cuando tú se lo pides con todas las letras. El ritmo es suyo; el «más» y el «para» siguen siendo tuyos.",
    shot: "Plano general de perfil, con el trípode a la altura de la cama. Si ella quiere, un plano de su cara mientras manda.",
  },
  "puertas-de-duat": {
    persona: "La guardiana de las doce puertas",
    opening: "Cada puerta pide su tiempo. No pasamos a la siguiente hasta que esta te pida más.",
    script:
      "Coloca los dilatadores en fila, del más pequeño al mayor, y te los presenta por su nombre. Mucho aceite, mucha calma y su mano libre acariciándote mientras tanto. Si aprietas, espera. Si empujas hacia ella, abre la siguiente puerta.",
    shot: "Plano de detalle de la fila de piezas y sus manos. Tu cara en otro plano. La escena pide tomas largas y sin cortes.",
  },

  /* ── Ishtar · Mesopotamia ─────────────────────────────────── */
  "desnudo-ante-la-reina": {
    persona: "La reina en su trono",
    opening: "Desnúdate ahí, bajo la luz. Yo no pienso quitarme ni un guante.",
    script:
      "Sentada y vestida de arriba abajo, te mira quitarte la ropa prenda a prenda y te corrige: más despacio, date la vuelta, las manos a la nuca. Te examina de cerca sin tocarte. Su ropa es la corona: mientras no se la quite, mandas menos que su zapato.",
    shot: "Plano general con ella sentada en primer término, de espaldas a cámara, y tú al fondo bajo la luz. Su silueta enmarca la tuya.",
  },
  "leon-de-ishtar": {
    persona: "Ishtar con su león",
    opening: "A cuatro patas. Si tiras de la correa, no hay premio.",
    script:
      "Te abrocha el collar mirándote a los ojos y te pasea por la habitación a su paso, no al tuyo. Te enseña dos órdenes y las ensaya hasta que salen limpias. El premio es su mano en tu pelo; la corrección, un tirón corto y volver a empezar.",
    shot: "Cámara a ras de suelo para el paseo. Un plano fijo en el rincón donde ella se sienta y tú esperas a sus pies.",
  },
  "reina-sentada": {
    persona: "La reina y su trono",
    opening: "Túmbate. Tu boca es mi asiento hasta que yo me levante.",
    script:
      "Se coloca sobre ti de frente a la pared o de frente a tus ojos, según le apetezca ser mirada. Ella se mueve y tú sirves; con dos palmadas en su muslo pides aire. No se levanta por cansancio tuyo: se levanta cuando ha terminado.",
    shot: "Plano de perfil a la altura del colchón. Otro frontal de su cara y sus manos en el cabecero.",
  },
  "codigo-de-la-reina": {
    persona: "La que guarda la llave",
    opening: "La llave cuelga de mi cuello. Tú cuentas los días; yo decido cuál es el último.",
    script:
      "Te cierra ella misma y se guarda la llave donde puedas verla. Cada día te pide un parte: cuánto has pensado en ella y a qué hora. El día que abre no avisa, y lo primero que hace es mirarte un rato largo sin tocar.",
    shot: "Dos piezas cortas: el cierre y la apertura. Plano de detalle de la llave sobre su piel.",
  },
  "jardines-colgantes": {
    persona: "La jardinera de Babilonia",
    opening: "Súbeme y suéltame el peso. A esta altura mando yo cómo te acercas.",
    script:
      "En el columpio su cuerpo no pesa: se abre, se gira y se acerca con un dedo. Ella regula las correas a la altura de tu boca o de tu cadera. Tú empujas el vaivén, y es el vaivén el que hace el resto.",
    shot: "Plano general con el anclaje dentro del cuadro y espacio para el balanceo. Evita el gran angular, que deforma.",
  },
  "cuerdas-del-zigurat": {
    persona: "La tejedora del zigurat",
    opening: "Dame las muñecas. Cada nudo es una pregunta: respóndeme que sí antes de que lo cierre.",
    script:
      "Teje sobre ti sin prisa: muñecas, pecho, muslos. Pasa la cuerda rozando antes de tensarla, y a cada nudo te mira y espera tu sí. Cuando ya no puedes moverte, te recorre con las yemas por los huecos que ha dejado.",
    shot: "Luz lateral dura, que dibuja la cuerda sobre la piel. Plano fijo y tomas largas: el atado es la escena.",
  },
  "sado-a-medida": {
    persona: "La domina",
    opening: "Dime tu número de hoy, del uno al diez. No pasaré de ahí, y llegaré.",
    script:
      "Despliega los instrumentos sobre un paño y te los hace besar uno a uno. Empieza muy por debajo de tu número y sube tan despacio que acabas pidiéndolo. Entre tanda y tanda su mano fría sobre la piel caliente te recuerda quién lo dosifica.",
    shot: "Plano general de perfil con los instrumentos en primer término. Un primer plano de tu cara: ahí se lee la intensidad.",
  },
  "adoracion": {
    persona: "La diosa en su altar",
    opening: "De los pies a la nuca, solo con la boca. Las manos, a la espalda.",
    script:
      "Tendida como una estatua, no se mueve ni te ayuda. Tú subes centímetro a centímetro, y cuando te saltas algo, ella te devuelve abajo con una palabra. Llegar a la nuca es el premio. Lo que venga después lo decide ella.",
    shot: "Travelling a mano muy lento, siguiendo tu recorrido. O cenital fijo de cuerpo entero.",
  },
  "un-dia-a-sus-ordenes": {
    persona: "La señora y su mayordomo",
    opening: "El uniforme está sobre la cama. El día empieza cuando me sirvas el café de rodillas.",
    script:
      "Un día entero a su servicio: el baño, el desayuno, el masaje, abrirle la puerta y esperar de pie. Ella anota aciertos y faltas en una libreta. Al caer la noche lee la libreta en voz alta y reparte lo que te has ganado.",
    shot: "Varias piezas breves a lo largo del día, cada una con su trípode fijo. La última, la lectura de la libreta, en plano medio.",
  },

  /* ── Aphrodite · Grecia ───────────────────────────────────── */
  "lluvia-dorada": {
    persona: "La ninfa de la fuente",
    opening: "A la ducha, de rodillas. Mírame mientras ocurre.",
    script:
      "Te coloca donde ella quiere, te hace esperar con el agua cerrada y te sostiene la mirada. Decide dónde cae: en el pecho, en las manos abiertas, más arriba si se pactó. Después abre el agua caliente y te lava ella misma.",
    shot: "En la ducha, con el móvil en una funda estanca y fuera del chorro. Plano contrapicado desde tu altura.",
  },
  "secreto-de-candaules": {
    persona: "La reina de Lidia",
    opening: "Siéntate ahí y no te muevas. Mirar es todo lo que te está permitido.",
    script:
      "Te sienta en la butaca, a dos metros, y se desnuda para ella misma como si no estuvieras. Se toca, se mira al espejo, te lanza una mirada de vez en cuando. La regla es tu quietud: si te levantas, se viste.",
    shot: "La cámara es tu mirada: trípode junto a la butaca, a la altura de tus ojos, plano fijo y sin zoom.",
  },
  "vestido-de-onfale": {
    persona: "Ónfale, reina de Lidia",
    opening: "Dame la piel de león, Hércules. Hoy las medias te las pongo yo.",
    script:
      "Te viste ella, prenda a prenda: las medias, el liguero, sus tacones. Te pinta los labios sujetándote la barbilla y te enseña a caminar. Después te mira de arriba abajo y te trata exactamente como va vestida tu nueva tú.",
    shot: "Plano medio frente al espejo para el vestido y el maquillaje. Plano general para el paseo.",
  },
  "olisbos": {
    persona: "La hetaira de Mileto",
    opening: "Uno eres tú y el otro lo elijo yo. Despacio: el ritmo lo canto yo.",
    script:
      "Primero el juguete, con calma y con aceite, hasta que su cuerpo lo acepta entero. Luego tú. Ella dirige con la voz —quieto, ahora, más hondo— y con una mano en tu cadera que frena o empuja.",
    shot: "Plano general de perfil y un plano de su cara. Lo demás, solo si los dos queréis ese detalle en la bóveda.",
  },
  "beso-negro": {
    persona: "La bacante",
    opening: "Bésame donde nadie se atreve. Empieza lejos y acércate cuando te lo pida.",
    script:
      "Recién salida del baño, se tumba boca abajo y te marca el camino: la espalda, la cintura, las nalgas. Tú te acercas en círculos cada vez más pequeños. Cuando llegas, ella lo dice con el cuerpo, y tú no te apartas hasta que te suelte.",
    shot: "Plano general desde la cabecera, con su cara en primer término y tú al fondo. La cara cuenta más que el detalle.",
  },
  "culto-a-la-calipigia": {
    persona: "La Afrodita Calipigia",
    opening: "Mira primero. Luego aceite, luego un dedo, y solo cuando yo empuje hacia ti, entras.",
    script:
      "Como la estatua, se levanta la tela y se mira por encima del hombro para que la mires. La preparación es la mitad del culto: aceite, manos, tiempo. Entra cuando ella retrocede hacia ti, y es ella quien pone la hondura y el ritmo.",
    shot: "Plano de espaldas con ella mirando a cámara por encima del hombro: es la pose de la estatua. Después, perfil fijo.",
  },
  "atado-al-mastil": {
    persona: "La sirena",
    opening: "Atado y con los ojos abiertos. Canto, bailo y me acerco; tú no llegas.",
    script:
      "De pie y sujeto a la columna, la ves bailar para ti a un palmo. Te habla al oído, te roza con el pelo, se sienta en tus muslos y se va. Solo te suelta cuando le dices, palabra por palabra, qué harías si pudieras.",
    shot: "Plano general con los dos de cuerpo entero. En vertical si la escena es de pie.",
  },
  "menades": {
    persona: "La ménade",
    opening: "Esta noche muerdo. Enséñame dónde no se ve, y dime hasta cuánto.",
    script:
      "Empieza con las uñas, muy despacio, espalda abajo. Después los dientes en el hombro y la mano cerrada en tu pelo, tirando lo justo para arquearte. Todo con la fuerza pactada. Por la mañana, ella cuenta las marcas con un dedo.",
    shot: "Cámara cercana, a mano y con pulso firme. O un plano medio fijo si preferís no pensar en ella.",
  },
};

export function sceneFor(practiceId: string): RedsideScene | null {
  return REDSIDE_SCENES[practiceId] ?? null;
}
