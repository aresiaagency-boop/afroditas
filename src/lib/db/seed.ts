import "server-only";
import { createHash } from "node:crypto";
import { EXPERIENCES } from "../experiences/catalog.ts";
import { getRedside } from "../redside/catalog.ts";
import { buildAgreement, sha256Hex, signatureFor } from "../security/agreement.ts";
import { commissionProof, commissionSeal } from "../billing/commissions.ts";
import { buildConvention, conventionSeal } from "../security/convention.ts";
import { SETTLEMENT_HOLD_DAYS, settlementProof, settlementSeal, splitOrder } from "../finance/settlement.ts";
import { AFFILIATION_VERSION, affiliationHash, madridLocalToIso, madridToday } from "../temples/network.ts";
import { HOUSE_TERMS_VERSION, houseTermsHash } from "../temples/house.ts";
import { DEMO_LOGO_PNG_B64 } from "./demo-logo.ts";
import { EXPLICIT_CAPTIONS, PERSONAS } from "./personas.ts";
import { acceptanceSeal, acceptanceSignature, buildContract, buildMandate, CONTRACT_VERSION, documentHash, mandateReference } from "../billing/contract.ts";
import { DEMO_ISSUER } from "../billing/demo-issuer.ts";
import { invoiceCode, invoiceHash, invoiceTotals, type InvoiceLine } from "../billing/invoice.ts";
import { PLANS, VAT_BPS, withVat } from "../billing/plans.ts";
import { encryptToken } from "../security/crypto.ts";
import { env, isSimulation, sessionSecret } from "../env.ts";
import type { Db } from "./index";

/**
 * Datos FICTICIOS para el modo simulación. Ningún alias, ciudad, mensaje o importe
 * corresponde a una persona real. Los UUID son fijos para que las sesiones
 * sobrevivan entre instancias serverless.
 */
export const uid = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;

export const DEMO = {
  admin: uid(1),
  pro: uid(10), // Valeria Noir: la cuenta profesional de demostración
  member: uid(50), // Adrián: la cuenta de miembro de demostración
} as const;

/** Identificadores fijos de la demostración de El Portal Rojo. */
export const DEMO_REDOOR = {
  pendingProposal: uid(7001), // de Leo para Valeria, sin responder
  acceptedProposal: uid(7002), // de Adrián para Isis, aceptada
  agreement: uid(7101), // firmado por Isis; falta la firma de Adrián
} as const;

/** Identificadores fijos de la demostración del palacio de El Portal Rojo. */
export const DEMO_PALACE = {
  valeriaConvention: uid(7401),
  isisConvention: uid(7402),
  valeriaSolo: uid(7411), // «La señora de la casa»: abierta a Leo
  valeriaClosed: uid(7412), // «Ensayo ante el espejo»: sin abrir a nadie
  isisSolo: uid(7413), // «Hielo y fuego, primera toma»: abierta a Adrián
  leoPermit: uid(7421), // Leo pide la cámara a Valeria: sin responder
} as const;

/** Identificadores fijos de la demostración de finanzas (planes de placer). Importes y títulos inventados. */
export const DEMO_FINANCE = {
  valeriaCarta: uid(7501),
  valeriaRol: uid(7502),
  valeriaPieza: uid(7503), // en pausa
  isisAudio: uid(7504),
  isisGuion: uid(7505),
  orderPayable: uid(7511), // Leo · carta de Valeria: confirmado hace 20 días, liquidación ya pagable
  orderHold: uid(7512), // Leo · rol de Valeria: confirmado hace 5 días, en plazo de espera
  orderPaid: uid(7513), // Leo · diario de Valeria: liquidación pagada
  orderRequested: uid(7514), // Bruno pide la carta de Valeria: sin responder
  orderAccepted: uid(7515), // Adrián pidió el audio de Isis: aceptado, falta el cobro
  settlementPayable: uid(7521),
  settlementHold: uid(7522),
  settlementPaid: uid(7523),
} as const;

/** La cuenta de club de la demostración (lleva el Templo de Madrid) y su casa. */
export const DEMO_HOUSE = {
  owner: uid(60),
  isis: uid(8101), // Isis figura en la casa
  valeriaInvite: uid(8102), // invitación a Valeria, sin contestar
} as const;

/** Identificadores fijos de la demostración de facturación y cobros. */
export const DEMO_BILLING = {
  invoiceFirst: uid(7601), // emitida a Leo: «Siete noches»
  invoiceSecond: uid(7602), // emitida a Leo: «La reina te escribe»
  invoiceDraft: uid(7603), // borrador a Leo: «Una tarde a mis órdenes»
  /** Referencia del cobro abierto de Adrián (el audio de Isis) y de Nico (paquete Oro). El mes va delante. */
  adrianCode: () => `${new Date().toISOString().slice(2, 7).replace("-", "")}DEMA0001`,
  requestCode: () => `${new Date().toISOString().slice(2, 7).replace("-", "")}DEMA0002`,
} as const;

/** Identificadores fijos de la demostración de comisiones. */
export const DEMO_ADS = {
  perfume: uid(7601),
  hotel: uid(7602),
  boutique: uid(7603),
  /** Pide campaña y espera la revisión de Dirección. */
  requested: uid(7604),
  /** Rechazada: anunciaba juego. */
  rejected: uid(7605),
  /** Los Amados sin paquete: Nico y los seis nuevos. */
  free: [uid(55), uid(58), uid(59), uid(65), uid(66), uid(67), uid(68)],
} as const;

/** Fantasías de ejemplo, inventadas. `n` es el Amado que la firma con su apodo. */
export const DEMO_FANTASIES = [
  { n: 50, nick: "Arquitecto_39", status: "published", body: "Que me vende los ojos en una azotea y solo me deje adivinar la ciudad por los ruidos mientras ella decide qué pasa después." },
  { n: 51, nick: "LeoNocturno", status: "published", body: "Una noche entera con las reglas escritas por ella: yo solo firmo, obedezco y pregunto al final si puedo repetir." },
  { n: 53, nick: "DoctorSinPrisa", status: "published", body: "Un baño caliente, aceite, velas y que nadie mire el reloj. Que me desnude despacio y me haga esperar hasta suplicar." },
  { n: 54, nick: "Hugo.D", status: "published", body: "Ella de diosa griega, yo de rodillas en su templo. Que me deje adorarla entera antes de permitirme tocarla." },
  { n: 57, nick: "Dario_K", status: "published", body: "Que me ate las manos con seda roja y me cuente al oído, sin tocarme todavía, todo lo que piensa hacerme." },
  { n: 58, nick: "IvanFoto", status: "pending", body: "Hacerle fotos durante horas y que al final sea ella quien coja la cámara y mande posar." },
] as const;

export const DEMO_COMMISSIONS = {
  openReferral: uid(7201), // Valeria recomienda Macho Alfa a Bruno: sin responder
  convertedReferral: uid(7202), // Valeria recomendó El Portal Rojo a Leo: convertida
  payable: uid(7301), // la comisión de esa conversión, ya pagable
  ishtarPortal: uid(7203), // Ishtar recomienda El Portal Rojo a Darío: sin responder
} as const;

/** Identificadores fijos de la demostración de Templos. Los nombres, zonas y códigos son inventados. */
export const DEMO_TEMPLES = {
  madrid: { id: uid(8001), slug: "templo-de-venus-madrid", reception: "VENUS2026" },
  barcelona: { id: uid(8002), slug: "casa-hathor-barcelona", reception: "HATHOR2026" },
  valencia: { id: uid(8003), slug: "jardin-de-ishtar-valencia", reception: "ISHTAR2026" },
  bilbao: { id: uid(8004), slug: "templo-de-afrodita-bilbao", reception: "AFRODITA2026" },
  pending: { id: uid(8005), slug: "villa-lupercal-sevilla", reception: "LUPERCAL2026" },
  dario: uid(57), // Amado nuevo (Ultra): match con Ishtar Rouge y con Cleo Ámbar
  help: uid(8901), // petición de ayuda de ejemplo, sin atender
} as const;

const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const ahead = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

const PROS = [
  { n: 10, alias: "valeria.noir", name: "Valeria Noir", city: "Madrid", universe: "aphrodite", tags: ["cena", "viajes", "elegante"], langs: ["Español", "English", "Français"], bio: "Compañía de alto nivel para cenas, viajes y noches sin prisa. Reservo con antelación y con conversación previa.", now: true },
  { n: 11, alias: "isis.dorada", name: "Isis Dorada", city: "Barcelona", universe: "hathor", tags: ["masaje", "tantra", "spa"], langs: ["Español", "Català", "English"], bio: "Rituales de masaje sensual y tantra. Un estudio privado junto al mar, música y aceite templado.", now: true },
  { n: 12, alias: "lucrezia.v", name: "Lucrezia V.", city: "Marbella", universe: "venus", tags: ["eventos", "yates", "lujo"], langs: ["Español", "Italiano", "English"], bio: "Acompañante para eventos y fines de semana en la costa. Discreción absoluta.", now: false },
  { n: 13, alias: "ishtar.rouge", name: "Ishtar Rouge", city: "Valencia", universe: "ishtar", tags: ["fetiche", "dominación", "roleplay"], langs: ["Español", "English"], bio: "Sesiones de fantasía y juego de rol con límites acordados por escrito antes de vernos.", now: false },
  { n: 14, alias: "afro.dita", name: "Dita Marén", city: "Sevilla", universe: "aphrodite", tags: ["novia", "cena", "baile"], langs: ["Español", "Português"], bio: "Experiencia de pareja: salir, reír, bailar y quedarnos hasta tarde.", now: true },
  { n: 15, alias: "cleo.ambar", name: "Cleo Ámbar", city: "Bilbao", universe: "hathor", tags: ["duo", "masaje", "hotel"], langs: ["Español", "Euskara", "English"], bio: "Visitas a hotel y encuentros a dúo con compañera de confianza.", now: false },
  { n: 16, alias: "nyx.sirena", name: "Nyx Sirena", city: "Málaga", universe: "venus", tags: ["contenido", "videollamada", "fotos"], langs: ["Español", "English"], bio: "Contenido exclusivo para suscriptores y videollamadas privadas. Publico cada noche.", now: true },
  { n: 17, alias: "babel.rosa", name: "Rosa de Babel", city: "Zaragoza", universe: "ishtar", tags: ["viajes", "idiomas", "cultura"], langs: ["Español", "Deutsch", "English", "العربية"], bio: "Viajo contigo. Museos de día, la ciudad de noche.", now: false },
] as const;

const MEMBERS = [
  { n: 50, alias: "adrian.m", name: "Adrián" },
  { n: 51, alias: "leo.park", name: "Leo" },
  { n: 52, alias: "mateo_bcn", name: "Mateo" },
  { n: 53, alias: "santi.r", name: "Santi" },
  { n: 54, alias: "h.dumont", name: "Hugo" },
  { n: 55, alias: "nico.v", name: "Nico" },
  { n: 56, alias: "bruno.s", name: "Bruno" },
  { n: 57, alias: "dario.k", name: "Darío" },
  // Amados en modo gratis (sin paquete): los que ven la invitación de la casa y la publicidad.
  { n: 58, alias: "ivan.g", name: "Iván" },
  { n: 59, alias: "marcos.t", name: "Marcos" },
  { n: 65, alias: "pablo.rv", name: "Pablo" },
  { n: 66, alias: "alex.dm", name: "Álex" },
  { n: 67, alias: "jorge.l", name: "Jorge" },
  { n: 68, alias: "raul.b", name: "Raúl" },
] as const;

const CAPTIONS = [
  "Seda roja, luz baja. Esta noche atiendo hasta las 2.",
  "Nueva sesión de fotos en la suite. El álbum completo, para suscriptores.",
  "Vuelvo a Madrid el jueves. Agenda abierta: escríbeme con tiempo.",
  "Aceite templado, velas y cero prisa.",
  "Hay fantasías que solo se cuentan al oído.",
  "Domingo lento. Champán, bata y conversación larga.",
  "Estrené lencería. Decidme cuál os gusta más.",
  "De gira: Barcelona del 12 al 15. Plazas contadas.",
  "Gracias por los mensajes de anoche. Leo todos.",
  "Cena, copa y lo que surja. Así empiezan las mejores historias.",
  "Detrás de cámaras del vídeo de mañana.",
  "Ritual Hathor: baño, masaje y espejo.",
];

const SERVICE_SETS: Array<Array<[string, string, number, number]>> = [
  [
    ["Cita con cena", "Cena, conversación y velada privada.", 180, 60000],
    ["Encuentro privado", "Una hora sin prisas en apartamento propio.", 60, 25000],
    ["Noche completa", "De la cena al desayuno.", 600, 150000],
    ["Viaje de fin de semana", "Acompañamiento en escapadas. Gastos aparte.", 2880, 350000],
  ],
  [
    ["Masaje sensual", "Masaje cuerpo a cuerpo con final relajante.", 60, 15000],
    ["Ritual tántrico", "Respiración, masaje y conexión guiada.", 120, 28000],
    ["Masaje a cuatro manos", "Con compañera de confianza.", 60, 26000],
  ],
  [
    ["Videollamada privada", "Sesión uno a uno por videollamada.", 20, 6000],
    ["Sesión de fantasía", "Juego de rol con guion y límites pactados.", 90, 30000],
    ["Experiencia de pareja", "Salida y velada como pareja.", 240, 70000],
  ],
];

export async function seedSimulation(db: Db): Promise<void> {
  const ins = (sql: string, params: unknown[]) => db.query(sql, params);

  await ins(
    `INSERT INTO users (id, email, role, adult_declared_at, age_verified_at) VALUES ($1, $2, 'admin', now(), now())`,
    [DEMO.admin, "admin@demo.invalid"],
  );
  await ins(
    `INSERT INTO profiles (user_id, alias, display_name, bio, verified) VALUES ($1, 'afroditas', 'AFRODITAS', 'Cuenta oficial de la casa.', true)`,
    [DEMO.admin],
  );

  for (const [i, p] of PROS.entries()) {
    const id = uid(p.n);
    await ins(
      `INSERT INTO users (id, email, role, adult_declared_at, age_verified_at) VALUES ($1, $2, 'professional', now(), now())`,
      [id, `${p.alias}@demo.invalid`],
    );
    // Cada Amante de ejemplo tiene su personaje: su frase, su presentación y su historia (`personas.ts`).
    const persona = PERSONAS.find((x) => x.n === p.n);
    await ins(
      `INSERT INTO profiles (user_id, alias, display_name, bio, city, universe, tags, languages, verified, available_now, motto, story)
       VALUES ($1,$2,$3,$4,$5,$6,$7::text[],$8::text[],$9,$10,$11,$12)`,
      [id, p.alias, p.name, persona?.bio ?? p.bio, p.city, p.universe, `{${p.tags.join(",")}}`, `{${p.langs.join(",")}}`, i !== 5, p.now, persona?.motto ?? "", persona?.story ?? ""],
    );
    const set = SERVICE_SETS[i % SERVICE_SETS.length] ?? [];
    for (const [pos, s] of set.entries()) {
      await ins(
        `INSERT INTO services (id, pro_id, name, description, duration_min, price_cents, position) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [uid(1000 + p.n * 10 + pos), id, s[0], s[1], s[2], s[3], pos],
      );
    }
    for (const prov of ["instagram", "tiktok", "pinterest", "facebook"]) {
      await ins(`INSERT INTO social_connections (user_id, provider) VALUES ($1,$2)`, [id, prov]);
    }
  }

  for (const m of MEMBERS) {
    const id = uid(m.n);
    await ins(
      `INSERT INTO users (id, email, role, adult_declared_at) VALUES ($1, $2, 'member', now())`,
      [id, `${m.alias}@demo.invalid`],
    );
    await ins(`INSERT INTO profiles (user_id, alias, display_name, is_private) VALUES ($1,$2,$3,true)`, [id, m.alias, m.name]);
  }

  // Lo que publica cada una, con su voz: la publicación número `k` de la Amante `n`.
  const voiceOf = (n: number, k: number): string | undefined => {
    const posts = PERSONAS.find((x) => x.n === n)?.posts;
    return posts?.length ? posts[k % posts.length] : undefined;
  };
  // Publicaciones: fotos y reels repartidos en las últimas 72 h, más historias de 24 h.
  let postN = 0;
  for (let i = 0; i < 36; i++) {
    const p = PROS[i % PROS.length]!;
    const kind = i % 5 === 3 ? "reel" : "photo";
    const visibility = i % 7 === 4 ? "subscribers" : i % 6 === 2 ? "followers" : "public";
    postN++;
    await ins(
      `INSERT INTO posts (id, author_id, kind, caption, visibility, media_seed, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [uid(2000 + postN), uid(p.n), kind, voiceOf(p.n, Math.floor(i / PROS.length)) ?? CAPTIONS[i % CAPTIONS.length], visibility, `post-${p.alias}-${i}`, ago(1.5 + i * 2.1)],
    );
  }
  for (const [i, p] of PROS.entries()) {
    if (i % 4 === 3) continue;
    postN++;
    await ins(
      `INSERT INTO posts (id, author_id, kind, caption, media_seed, created_at, expires_at) VALUES ($1,$2,'story',$3,$4,$5,$6)`,
      [uid(2000 + postN), uid(p.n), i % 2 ? "Disponible esta noche" : "Nueva sesión, mirad", `story-${p.alias}`, ago(2 + i), ahead(22 - i)],
    );
  }

  // Las tres colecciones de cada Amante. El gancho (abierto, con imagen creada con IA) es lo más reciente: es lo primero que se ve.
  for (const [k, persona] of PERSONAS.entries()) {
    await ins(`INSERT INTO posts (id, author_id, kind, caption, visibility, media_seed, media_url, created_at) VALUES ($1,$2,'photo',$3,'public',$4,$5,$6)`, [
      uid(2100 + persona.n * 2), uid(persona.n), persona.hook, `demo-${persona.slug}-diosa`, `/demo/${persona.slug}-diosa.webp`, ago(0.2 + k * 0.7),
    ]);
    // Colección Sexual: la pieza de pago con imagen (sugerente, no explícita: es una imagen de ejemplo).
    await ins(`INSERT INTO posts (id, author_id, kind, caption, visibility, rating, media_seed, media_url, created_at) VALUES ($1,$2,'photo',$3,'subscribers','sexual',$4,$5,$6)`, [
      uid(2101 + persona.n * 2), uid(persona.n), persona.paid, `demo-${persona.slug}-reservado`, `/demo/${persona.slug}-reservado.webp`, ago(0.3 + k * 0.7),
    ]);
    // Colección Explícita: su sitio existe, pero en la demostración va sin imagen. Ese material lo sube ella, no se genera.
    await ins(`INSERT INTO posts (id, author_id, kind, caption, visibility, rating, media_seed, created_at) VALUES ($1,$2,'reel',$3,'subscribers','explicito',$4,$5)`, [
      uid(2200 + persona.n), uid(persona.n), EXPLICIT_CAPTIONS[persona.slug], `demo-${persona.slug}-explicita`, ago(0.4 + k * 0.7),
    ]);
  }

  // Grafo social y actividad.
  for (const m of MEMBERS) {
    for (const [i, p] of PROS.entries()) {
      if ((m.n + i) % 3 === 0 || (m.n === 50 && i < 5)) {
        await ins(`INSERT INTO follows (follower_id, followee_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [uid(m.n), uid(p.n)]);
      }
    }
  }
  for (const [mi, m] of MEMBERS.entries()) {
    if (mi < 4) {
      await ins(`INSERT INTO subscriptions (member_id, pro_id, price_cents, since) VALUES ($1,$2,1900,$3)`, [uid(m.n), DEMO.pro, ago(24 * (10 + mi * 6))]);
    }
  }
  await ins(`INSERT INTO subscriptions (member_id, pro_id, price_cents) VALUES ($1,$2,1500)`, [DEMO.member, uid(16)]);

  for (let i = 1; i <= 36; i++) {
    for (const [mi, m] of MEMBERS.entries()) {
      if ((i * 7 + mi * 3) % 4 !== 0) {
        await ins(`INSERT INTO reactions (post_id, user_id) VALUES ($1,$2)`, [uid(2000 + i), uid(m.n)]);
      }
    }
  }
  const comments = ["Elegancia pura.", "¿Cuándo vuelves a Barcelona?", "Esa luz te queda increíble.", "Me apunto a la próxima gira.", "El álbum completo merece cada euro."];
  for (let i = 1; i <= 14; i++) {
    const m = MEMBERS[i % MEMBERS.length]!;
    await ins(`INSERT INTO comments (post_id, author_id, body, created_at) VALUES ($1,$2,$3,$4)`, [uid(2000 + i), uid(m.n), comments[i % comments.length], ago(i)]);
  }

  await ins(`INSERT INTO collections (id, owner_id, name) VALUES ($1,$2,'Favoritos')`, [uid(3000), DEMO.member]);
  await ins(`INSERT INTO collections (id, owner_id, name) VALUES ($1,$2,'Madrid')`, [uid(3001), DEMO.member]);
  for (const n of [1, 4, 9, 17]) {
    await ins(`INSERT INTO collection_items (collection_id, post_id) VALUES ($1,$2)`, [uid(3000), uid(2000 + n)]);
  }

  // Bandeja de la profesional de demostración.
  const threads: Array<[number, Array<[boolean, string, number]>]> = [
    [50, [[false, "Hola Valeria, ¿tienes disponibilidad el viernes para una cena?", 5], [true, "Hola Adrián. El viernes puedo a partir de las 21:00. ¿En qué zona?", 4.5], [false, "Por Salamanca. Reservo yo el restaurante.", 0.4]]],
    [51, [[false, "Estaré en Madrid dos noches la semana que viene.", 9], [true, "Perfecto, dime fechas y lo vemos.", 8], [false, "Martes y miércoles. ¿Noche completa el martes?", 1.2]]],
    [52, [[false, "Me suscribí ayer, el álbum nuevo es una maravilla.", 20], [true, "Gracias, Mateo. Mañana subo el vídeo.", 19]]],
    [53, [[false, "¿Haces viajes de fin de semana fuera de España?", 2.2]]],
    [54, [[false, "Bonsoir, parlez-vous français ?", 0.2]]],
  ];
  for (const [ti, [memberN, msgs]] of threads.entries()) {
    const convId = uid(4000 + ti);
    const last = msgs[msgs.length - 1]!;
    await ins(`INSERT INTO conversations (id, pro_id, member_id, last_message_at) VALUES ($1,$2,$3,$4)`, [convId, DEMO.pro, uid(memberN), ago(last[2])]);
    for (const [fromPro, body, h] of msgs) {
      await ins(
        `INSERT INTO messages (conversation_id, sender_id, body, created_at, read_at) VALUES ($1,$2,$3,$4,$5)`,
        [convId, fromPro ? DEMO.pro : uid(memberN), body, ago(h), fromPro || h > 3 ? ago(h - 0.1) : null],
      );
    }
  }
  // Una conversación del miembro demo con otra profesional.
  await ins(`INSERT INTO conversations (id, pro_id, member_id, last_message_at) VALUES ($1,$2,$3,$4)`, [uid(4050), uid(11), DEMO.member, ago(30)]);
  await ins(`INSERT INTO messages (conversation_id, sender_id, body, created_at, read_at) VALUES ($1,$2,$3,$4,$4)`, [uid(4050), uid(11), "Gracias por tu visita. Cuando quieras repetir el ritual, aquí estoy.", ago(30)]);

  await ins(
    `INSERT INTO contact_requests (pro_id, member_id, service_id, preferred_at, note, created_at) VALUES ($1,$2,$3,$4,$5,$6)`,
    [DEMO.pro, uid(53), uid(1103), ahead(24 * 9), "Fin de semana en Lisboa, del viernes al domingo.", ago(2.1)],
  );
  await ins(
    `INSERT INTO contact_requests (pro_id, member_id, service_id, preferred_at, note, created_at) VALUES ($1,$2,$3,$4,$5,$6)`,
    [DEMO.pro, uid(55), uid(1101), ahead(30), "Primera vez. Prefiero hablar antes por mensaje.", ago(0.6)],
  );

  const appts: Array<[string, number, number, string, number, number | null, string]> = [
    ["Cena · Adrián", 20, 3, "confirmed", 60000, 50, "Barrio de Salamanca"],
    ["Encuentro privado · Leo", 44, 1, "pending", 25000, 51, "Apartamento"],
    ["Sesión de fotos (contenido)", 26, 2, "confirmed", 0, null, "Estudio Chamberí"],
    ["Noche completa · Leo", 68, 10, "pending", 150000, 51, "Hotel, por confirmar"],
    ["Encuentro privado · Hugo", -20, 1, "done", 25000, 54, "Apartamento"],
    ["Cena · Mateo", -70, 3, "done", 60000, 52, "Chueca"],
  ];
  for (const [title, startH, durH, status, amount, contactN, place] of appts) {
    await ins(
      `INSERT INTO appointments (pro_id, contact_id, title, starts_at, ends_at, place_note, status, amount_cents) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [DEMO.pro, contactN ? uid(contactN) : null, title, ahead(startH), ahead(startH + durH), place, status, amount],
    );
  }

  // Ganancias de 30 días de la profesional demo.
  const sources = ["subscription", "tip", "content", "appointment"] as const;
  for (let d = 0; d < 30; d++) {
    const count = 1 + ((d * 5) % 3);
    for (let k = 0; k < count; k++) {
      const src = sources[(d + k * 3) % 4]!;
      const amount = src === "appointment" ? [25000, 60000, 150000][(d + k) % 3]! : src === "subscription" ? 1900 : src === "tip" ? 1000 + ((d * 37) % 9) * 500 : 2500 + ((d * 13) % 5) * 700;
      if (src === "appointment" && d % 3 !== 0) continue;
      await ins(`INSERT INTO earnings (pro_id, source, amount_cents, occurred_at) VALUES ($1,$2,$3,$4)`, [DEMO.pro, src, amount, ago(d * 24 + k * 3 + 1)]);
    }
  }

  const notes: Array<[string, string, string, string, number]> = [
    ["request", "Nueva solicitud de contacto", "Nico quiere hablar contigo antes de una primera cita.", "/studio", 0.6],
    ["message", "Mensaje de Hugo", "Bonsoir, parlez-vous français ?", "/mensajes", 0.2],
    ["agent", "Hermes preparó 2 borradores", "Revisa y aprueba las respuestas sugeridas.", "/studio/agentes", 0.3],
    ["subscription", "Nuevo suscriptor", "Mateo se suscribió a tu contenido.", "/studio", 20],
  ];
  for (const [kind, title, body, href, h] of notes) {
    await ins(`INSERT INTO notifications (user_id, kind, title, body, href, created_at) VALUES ($1,$2,$3,$4,$5,$6)`, [DEMO.pro, kind, title, body, href, ago(h)]);
  }
  await ins(`INSERT INTO notifications (user_id, kind, title, body, href, created_at) VALUES ($1,'post','Valeria Noir publicó una foto','Seda roja, luz baja.','/perfil/valeria.noir',$2)`, [DEMO.member, ago(1.5)]);
  await ins(`INSERT INTO notifications (user_id, kind, title, body, href, created_at) VALUES ($1,'message','Isis Dorada te escribió','Gracias por tu visita.','/mensajes',$2)`, [DEMO.member, ago(30)]);

  const tasks: Array<[string, string, string, number]> = [
    ["hermes", "Borrador de respuesta para Hugo (francés)", "Bonsoir Hugo, oui, je parle français. Dites-moi quelles dates vous conviennent et je vous réponds personnellement.", 0.3],
    ["caliope", "Mejor franja para publicar hoy", "Tus seguidores están más activos entre las 22:00 y las 00:30. Sugerencia: reel vertical de 12 s a las 22:15.", 3],
    ["musa", "3 pies de foto para la sesión de mañana", "1) «Seda roja y ninguna prisa.»\n2) «La suite tiene mejores vistas esta noche.»\n3) «Lo que no cabe en la foto, lo cuento en privado.»", 6],
    ["argos", "Revisión de seguridad: solicitud de Nico", "Cuenta creada hace 2 días, sin denuncias, correo verificado. Primera cita: recomienda conversación previa y punto público de encuentro.", 0.5],
    ["midas", "Resumen semanal de ingresos", "Las suscripciones crecieron respecto a la semana anterior; las propinas se concentran en las publicaciones nocturnas.", 26],
  ];
  for (const [agent, title, output, h] of tasks) {
    await ins(`INSERT INTO agent_tasks (pro_id, agent, title, output, created_at) VALUES ($1,$2,$3,$4,$5)`, [DEMO.pro, agent, title, output, ago(h)]);
  }

  await ins(`INSERT INTO media_jobs (owner_id, kind, prompt, provider, status, result_seed, created_at) VALUES ($1,'cover','Portada editorial: seda roja sobre mármol negro, luz de vela',  'simulation','completed','job-cover-1',$2)`, [DEMO.pro, ago(28)]);
  await ins(`INSERT INTO media_jobs (owner_id, kind, prompt, provider, status, created_at) VALUES ($1,'video','Vídeo vertical 9:16: copa de champán y cortina al viento, tono cálido','simulation','running',$2)`, [DEMO.pro, ago(0.1)]);

  await ins(`INSERT INTO reports (reporter_id, target_type, target_id, reason, detail, created_at) VALUES ($1,'comment',$2,'spam','Enlace externo repetido en varios comentarios.',$3)`, [uid(52), uid(9001), ago(4)]);
  await ins(`INSERT INTO reports (reporter_id, target_type, target_id, reason, detail, created_at) VALUES ($1,'profile',$2,'impersonation','Usa fotos que parecen de otra cuenta.',$3)`, [uid(51), uid(15), ago(11)]);

  await ins(`INSERT INTO audit_log (actor_id, action, target, created_at) VALUES ($1,'profile.verify','cleo.ambar: pendiente de documentación',$2)`, [DEMO.admin, ago(12)]);
  await ins(`INSERT INTO audit_log (actor_id, action, target, created_at) VALUES ($1,'integration.check','n8n: sin credenciales en este entorno',$2)`, [DEMO.admin, ago(1)]);
  /* ── Amantes y Amados: afinidades, llamas, memoria y reservado ── */
  await ins(`UPDATE users SET onboarded_at = created_at WHERE onboarded_at IS NULL`, []);

  // Cada Amante ofrece todo su universo y una de cada tres del resto; cada Amado desea más o menos la mitad.
  const choose = async (userId: string, ids: string[]) => {
    await ins(`INSERT INTO consents (user_id, kind) VALUES ($1,'intimate_preferences') ON CONFLICT DO NOTHING`, [userId]);
    for (const id of ids) await ins(`INSERT INTO experience_choices (user_id, experience_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [userId, id]);
  };
  for (const p of PROS) {
    await choose(uid(p.n), EXPERIENCES.filter((x, i) => x.universe === p.universe || (i + p.n) % 3 === 0).map((x) => x.id));
  }
  for (const m of MEMBERS) {
    if (m.n === 50) continue;
    await choose(uid(m.n), EXPERIENCES.filter((_, i) => (i * 5 + m.n) % 4 < 2).map((x) => x.id));
  }
  await choose(DEMO.member, ["primer-cafe", "convivium", "termas", "uncion", "canto-arpa", "pintura-piel", "espejo", "siete-puertas", "lazos", "arcilla", "simposio", "cenidor"]);

  const pair = async (proId: string, memberId: string, matched: boolean, hoursAgo: number) => {
    await ins(`INSERT INTO flames (member_id, pro_id, created_at, matched_at) VALUES ($1,$2,$3,$4)`, [memberId, proId, ago(hoursAgo), matched ? ago(hoursAgo - 1) : null]);
    if (matched) await ins(`INSERT INTO conversations (pro_id, member_id, last_message_at) VALUES ($1,$2,$3) ON CONFLICT (pro_id, member_id) DO NOTHING`, [proId, memberId, ago(hoursAgo - 1)]);
  };
  await pair(DEMO.pro, uid(51), true, 24 * 12);
  await pair(DEMO.pro, uid(52), false, 5);
  await pair(DEMO.pro, uid(54), false, 1);
  await pair(uid(11), DEMO.member, true, 24 * 20);

  /* ── El Portal Rojo: ULTRAVIP, Las 33 Redside, una propuesta abierta y un acuerdo a medio firmar ── */
  const redoor = async (userId: string, ids: string[]) => {
    await ins(`INSERT INTO consents (user_id, kind) VALUES ($1,'redoor') ON CONFLICT DO NOTHING`, [userId]);
    for (const id of ids) await ins(`INSERT INTO redside_choices (user_id, practice_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [userId, id]);
  };
  // Paquetes: Adrián y Leo tienen El Portal Rojo (eso los hace ULTRAVIP); Mateo, Oro; Santi, Ultra; Hugo, Macho Alfa; Nico, ninguno.
  const member = async (userId: string, plan: string) =>
    ins(`INSERT INTO memberships (user_id, plan, current_period_end) VALUES ($1,$2,$3) ON CONFLICT (user_id) DO NOTHING`, [userId, plan, ahead(24 * 30)]);
  await member(DEMO.member, "portal-rojo");
  await member(uid(51), "portal-rojo");
  await member(uid(52), "oro");
  await member(uid(53), "ultra");
  await member(uid(54), "macho-alfa");
  for (const p of PROS) await member(uid(p.n), "diosa-gestion");
  await ins(`UPDATE users SET ultravip_until = $2 WHERE id = ANY($1::uuid[])`, [[DEMO.member, uid(51)], ahead(24 * 30)]);
  // Comisiones. Valeria tiene match con Bruno (Ultra) y le recomienda Macho Alfa: él aún no ha respondido.
  await member(uid(56), "ultra");
  await ins(`INSERT INTO flames (member_id, pro_id, created_at, matched_at) VALUES ($1,$2,$3,$4) ON CONFLICT (member_id, pro_id) DO NOTHING`, [uid(56), DEMO.pro, ago(24 * 9), ago(24 * 9 - 2)]);
  await ins(`INSERT INTO conversations (pro_id, member_id, last_message_at) VALUES ($1,$2,$3) ON CONFLICT (pro_id, member_id) DO NOTHING`, [DEMO.pro, uid(56), ago(24 * 9 - 2)]);
  await ins(`INSERT INTO referrals (id, pro_id, member_id, plan, status, created_at, expires_at) VALUES ($1,$2,$3,'macho-alfa','proposed',$4,$5)`, [DEMO_COMMISSIONS.openReferral, DEMO.pro, uid(56), ago(2), ahead(24 * 28)]);
  // Y recomendó El Portal Rojo a Leo, que lo confirmó y lo contrató: su comisión ya pasó el plazo y se puede pagar.
  let secret: Uint8Array | null = null;
  try {
    secret = sessionSecret();
  } catch {
    secret = null; // sin clave de servidor no se puede sellar: la comisión de ejemplo no se crea
  }
  if (secret) {
    const verifiedAt = ago(24 * 20);
    const facts = { referralId: DEMO_COMMISSIONS.convertedReferral, proId: DEMO.pro, memberId: uid(51), plan: "portal-rojo", kind: "new", baseCents: 149000, rateBps: 1000, amountCents: 14900, verifiedAt };
    const proof = commissionProof(facts);
    await ins(`INSERT INTO referrals (id, pro_id, member_id, plan, status, created_at, confirmed_at, expires_at) VALUES ($1,$2,$3,'portal-rojo','converted',$4,$5,$6)`, [
      DEMO_COMMISSIONS.convertedReferral, DEMO.pro, uid(51), ago(24 * 22), ago(24 * 21), ahead(24 * 8),
    ]);
    await ins(
      `INSERT INTO commissions (id, referral_id, pro_id, member_id, plan, kind, base_cents, rate_bps, amount_cents, proof_sha256, seal, verified_at, payable_at) VALUES ($1,$2,$3,$4,'portal-rojo','new',149000,1000,14900,$5,$6,$7,$8)`,
      [DEMO_COMMISSIONS.payable, DEMO_COMMISSIONS.convertedReferral, DEMO.pro, uid(51), proof, commissionSeal(secret, proof), verifiedAt, ago(24 * 6)],
    );
  }
  // Nico ha pedido Oro y espera a que la casa lo active.
  await ins(`INSERT INTO membership_requests (user_id, plan, created_at) VALUES ($1,'oro',$2)`, [uid(55), ago(3)]);
  await redoor(DEMO.member, ["a-sus-pies", "banquete-sobre-la-piel", "cera-tibia", "hielo-y-fuego", "crecida-del-nilo", "reina-sentada", "jardines-colgantes", "atado-al-mastil", "adoracion"]);
  await redoor(uid(51), ["azotes-lupercalia", "amo-por-una-noche", "sala-de-espejos", "desnudo-ante-la-reina", "leon-de-ishtar", "vestido-de-onfale"]);
  await redoor(DEMO.pro, ["azotes-lupercalia", "amo-por-una-noche", "a-sus-pies", "sala-de-espejos", "desnudo-ante-la-reina", "reina-sentada", "adoracion", "un-dia-a-sus-ordenes", "atado-al-mastil"]);
  await redoor(uid(11), ["a-sus-pies", "banquete-sobre-la-piel", "hielo-y-fuego", "miel-hasta-el-final", "crecida-del-nilo", "adoracion", "jardines-colgantes", "papiro-prohibido"]);
  // Leo propone a Valeria: espera su respuesta.
  // Las demás Amantes, cada una en su punto del camino: las que han cruzado la puerta y lo que han elegido.
  for (const persona of PERSONAS) if (Array.isArray(persona.redside)) await redoor(uid(persona.n), [...persona.redside]);
  await ins(`INSERT INTO redoor_proposals (id, member_id, pro_id, idea, intensity, practice_ids, created_at) VALUES ($1,$2,$3,$4,3,$5,$6)`, [
    DEMO_REDOOR.pendingProposal, uid(51), DEMO.pro, "Una tarde con papeles claros: tú mandas y yo aprendo. Empezaría por el espejo.", ["amo-por-una-noche", "sala-de-espejos", "desnudo-ante-la-reina"], ago(6),
  ]);
  // Adrián propuso a Isis; ella aceptó dos de tres y ya firmó. Falta la firma de él.
  {
    const createdAt = ago(30);
    const practices = ["hielo-y-fuego", "crecida-del-nilo"].map((id) => getRedside(id)!);
    const document = buildAgreement({
      id: DEMO_REDOOR.agreement, createdAt, memberAlias: "adrian.m", proAlias: "isis.dorada", practices,
      limits: "Hielo solo en espalda y piernas. Si digo que hoy termina sin final, termina sin final.", safeWord: "granada",
    });
    const hash = sha256Hex(document);
    const proSignedAt = ago(29);
    await ins(`INSERT INTO redoor_proposals (id, member_id, pro_id, idea, intensity, practice_ids, accepted_ids, status, created_at, decided_at) VALUES ($1,$2,$3,$4,3,$5,$6,'accepted',$7,$8)`, [
      DEMO_REDOOR.acceptedProposal, DEMO.member, uid(11), "Después del masaje, que el ritmo lo lleves tú hasta el final.", ["hielo-y-fuego", "crecida-del-nilo", "jardines-colgantes"], ["hielo-y-fuego", "crecida-del-nilo"], ago(40), createdAt,
    ]);
    await ins(`INSERT INTO redoor_agreements (id, proposal_id, member_id, pro_id, document, document_sha256, pro_signed_at, pro_signature, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [
      DEMO_REDOOR.agreement, DEMO_REDOOR.acceptedProposal, DEMO.member, uid(11), document, hash, proSignedAt, signatureFor(hash, uid(11), proSignedAt), createdAt,
    ]);
  }

  const day = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);
  await ins(`INSERT INTO encounters (pro_id, member_id, experience_id, title, happened_on, pro_note, member_note) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [
    DEMO.pro, uid(51), "convivium", "Cena en la azotea", day(11), "Pide siempre el mismo vino. Le gusta que elija yo el postre.", "",
  ]);
  await ins(`INSERT INTO encounters (pro_id, member_id, experience_id, title, happened_on, pro_note, member_note) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [
    DEMO.pro, uid(51), "simposio", "La baraja de preguntas", day(3), "Perdió a propósito. La próxima vez, doble prenda.", "",
  ]);
  await ins(`INSERT INTO encounters (pro_id, member_id, experience_id, title, happened_on, pro_note, member_note) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [
    uid(11), DEMO.member, "uncion", "Tarde de manos de seda", day(19), "", "Aceite de mirra. Repetir en invierno.",
  ]);

  const vault = async (id: string, ownerId: string, kind: string, title: string) =>
    ins(`INSERT INTO vault_items (id, owner_id, kind, title, media_seed) VALUES ($1,$2,$3,$4,$5)`, [id, ownerId, kind, title, `vault-${id.slice(-4)}`]);
  await vault(uid(7001), DEMO.pro, "photo", "Sesión del espejo");
  await vault(uid(7002), DEMO.pro, "video", "Ensayo de las siete prendas");
  await vault(uid(7003), DEMO.pro, "photo", "Azotea, última luz");
  await vault(uid(7011), uid(11), "photo", "Estudio junto al mar");
  await vault(uid(7012), uid(11), "video", "Aceite y música");
  await ins(`INSERT INTO vault_grants (item_id, viewer_id, starts_at, expires_at) VALUES ($1,$2,$3,$4)`, [uid(7001), uid(51), ago(2), ahead(46)]);
  await ins(`INSERT INTO vault_grants (item_id, viewer_id, starts_at, expires_at) VALUES ($1,$2,$3,$4)`, [uid(7003), uid(51), ago(96), ago(24)]);
  await ins(`INSERT INTO vault_grants (item_id, viewer_id, starts_at, expires_at) VALUES ($1,$2,$3,$4)`, [uid(7011), DEMO.member, ago(5), null]);

  /* ── Templos de Placer: espacios afiliados, presencia, pasaporte, eventos, conformidad y ayuda ── */
  // Antigüedad: las cuentas de la demostración no nacieron todas hoy.
  const born: Array<[number, number]> = [
    [1, 420], [10, 400], [11, 380], [12, 330], [13, 300], [14, 260], [15, 220], [16, 150], [17, 95],
    [50, 210], [51, 160], [52, 45], [53, 38], [54, 24], [55, 2], [56, 11], [57, 75],
  ];
  for (const [n, days] of born) await ins(`UPDATE users SET created_at = $2, onboarded_at = $2 WHERE id = $1`, [uid(n), ago(24 * days)]);

  const today = madridToday();
  const dayAt = (offset: number) => new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
  const T = DEMO_TEMPLES;
  const temples: Array<{ t: { id: string; slug: string; reception: string }; name: string; city: string; zone: string; description: string; hours: string; spaces: string[]; rules: string; contact: string; affiliatedDays: number | null }> = [
    {
      t: T.madrid, name: "Templo de Venus", city: "Madrid", zone: "Chamberí", hours: "De martes a domingo, de 18:00 a 03:00",
      description: "Un palacete con barra de mármol, spa en el sótano y tres salas privadas. La casa pone el sitio, la hostelería y la seguridad; lo demás lo decide cada cual.",
      spaces: ["Barra de mármol", "Spa", "Tres salas privadas", "Guardarropa", "Aparcamiento"],
      rules: "Solo personas adultas. Móviles guardados en las salas. El no de cualquiera se respeta a la primera. Seguridad en la puerta toda la noche.",
      contact: "Responsable (ficticia): M. Arrieta · direccion@templo-venus.invalid", affiliatedDays: 200,
    },
    {
      t: T.barcelona, name: "Casa Hathor", city: "Barcelona", zone: "Eixample", hours: "De miércoles a domingo, de 17:00 a 02:00",
      description: "Un principal modernista con terraza interior, baño de vapor y coctelería. Entrada discreta por el patio.",
      spaces: ["Terraza interior", "Baño de vapor", "Coctelería", "Dos salas privadas", "Guardarropa"],
      rules: "Solo personas adultas. Sin fotos en ninguna zona. Quien no respeta un no, sale. Taquillas con llave para todo el mundo.",
      contact: "Responsable (ficticio): J. Ferrer · casa@casa-hathor.invalid", affiliatedDays: 120,
    },
    {
      t: T.valencia, name: "Jardín de Ishtar", city: "Valencia", zone: "Ruzafa", hours: "De jueves a domingo, de 19:00 a 03:00",
      description: "Un patio con naranjos, sala de música y una barra larga. Las noches de verano se alargan en el jardín.",
      spaces: ["Patio con naranjos", "Sala de música", "Barra", "Sala privada"],
      rules: "Solo personas adultas. El jardín es zona de silencio a partir de la una. Seguridad en la entrada.",
      contact: "Responsable (ficticia): A. Soler · hola@jardin-ishtar.invalid", affiliatedDays: 60,
    },
    {
      // Sin horario publicado y sin eventos: es el ejemplo de palanca de Dirección.
      t: T.bilbao, name: "Templo de Afrodita", city: "Bilbao", zone: "Abando", hours: "",
      description: "Un piso señorial junto a la ría, con salón de chimenea y bodega.",
      spaces: ["Salón de chimenea", "Bodega", "Guardarropa"],
      rules: "Solo personas adultas. Discreción en el portal. Móviles en silencio.",
      contact: "Responsable (ficticio): I. Zabala · contacto@templo-afrodita.invalid", affiliatedDays: 20,
    },
    {
      t: T.pending, name: "Villa Lupercal", city: "Sevilla", zone: "Triana", hours: "Por definir",
      description: "Una casa con patio andaluz. Pendiente de comprobar titular y licencia.", spaces: ["Patio"], rules: "",
      contact: "Responsable (ficticio): R. Montes · villa@villa-lupercal.invalid", affiliatedDays: null,
    },
  ];
  for (const x of temples) {
    const acceptedAt = x.affiliatedDays === null ? null : ago(24 * x.affiliatedDays);
    await ins(
      `INSERT INTO temples (id, slug, name, city, zone, description, hours, spaces, house_rules, status, contact, reception_code, code_version, code_signer, code_sha256, code_accepted_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::text[],$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        x.t.id, x.t.slug, x.name, x.city, x.zone, x.description, x.hours, x.spaces, x.rules, acceptedAt ? "affiliated" : "pending", x.contact, x.t.reception,
        acceptedAt ? AFFILIATION_VERSION : null, acceptedAt ? x.contact : null, acceptedAt ? affiliationHash({ slug: x.t.slug, signer: x.contact, acceptedAt }) : null, acceptedAt,
        ago(24 * ((x.affiliatedDays ?? 3) + 6)),
      ],
    );
  }

  /* ── La cuenta del club: el Templo de Madrid tiene cuenta propia, logotipo, datos de contacto y casa ── */
  await ins(`INSERT INTO users (id, email, role, adult_declared_at, onboarded_at) VALUES ($1, 'club.venus@demo.invalid', 'temple', now(), now())`, [DEMO_HOUSE.owner]);
  await ins(`INSERT INTO profiles (user_id, alias, display_name, is_private) VALUES ($1, 'club.venus', 'Cuenta Club Venus', true)`, [DEMO_HOUSE.owner]);
  {
    const signer = "Responsable de ejemplo del club";
    const acceptedAt = ago(24 * 61);
    await ins(
      `UPDATE temples SET owner_id = $2, legal_name = $3, address = $4, phone = $5, website = $6, logo_mime = 'image/png', logo_b64 = $7, logo_sha256 = $8,
              house_terms_version = $9, house_terms_signer = $10, house_terms_sha256 = $11, house_terms_at = $12 WHERE id = $1`,
      [
        T.madrid.id, DEMO_HOUSE.owner, "Sociedad de Ejemplo del Club, S.L.", "Calle Inventada 12, Madrid", "+34 600 000 000", "https://templo-de-venus.example",
        DEMO_LOGO_PNG_B64, createHash("sha256").update(Buffer.from(DEMO_LOGO_PNG_B64, "base64")).digest("hex"), HOUSE_TERMS_VERSION, signer, houseTermsHash({ slug: T.madrid.slug, signer, acceptedAt }), acceptedAt,
      ],
    );
    // Isis ya figura en la casa; a Valeria la han invitado y aún no ha contestado.
    await ins(`INSERT INTO temple_members (id, temple_id, pro_id, status, invited_at, answered_at) VALUES ($1,$2,$3,'active',$4,$5)`, [DEMO_HOUSE.isis, T.madrid.id, uid(11), ago(24 * 40), ago(24 * 39)]);
    await ins(`INSERT INTO temple_members (id, temple_id, pro_id, status, invited_at) VALUES ($1,$2,$3,'invited',$4)`, [DEMO_HOUSE.valeriaInvite, T.madrid.id, DEMO.pro, ago(20)]);
  }

  // «Estoy en…»: cada Amante anuncia la suya. Días relativos a hoy.
  const presence: Array<[string, number, number, number]> = [
    [T.madrid.id, 10, -2, 12], // Valeria, en su ciudad
    [T.madrid.id, 14, 5, 9], // Dita, de paso por Madrid
    [T.madrid.id, 11, -40, -35], // Isis estuvo el mes pasado: por eso puede reseñarlo
    [T.madrid.id, 12, -30, -22], // Lucrezia también
    [T.barcelona.id, 11, -5, 20], // Isis
    [T.barcelona.id, 16, 3, 6], // Nyx, unos días
    [T.valencia.id, 13, -1, 10], // Ishtar
    [T.bilbao.id, 15, -3, 7], // Cleo
  ];
  for (const [templeId, proN, from, to] of presence) {
    await ins(`INSERT INTO temple_presence (temple_id, pro_id, starts_on, ends_on) VALUES ($1,$2,$3,$4)`, [templeId, uid(proN), dayAt(from), dayAt(to)]);
  }

  // Pasaporte de Adrián: tres sellos en dos Templos distintos.
  for (const [templeId, offset] of [[T.madrid.id, -12], [T.madrid.id, -3], [T.valencia.id, -25]] as const) {
    await ins(`INSERT INTO temple_stamps (temple_id, member_id, stamped_on) VALUES ($1,$2,$3)`, [templeId, DEMO.member, dayAt(offset)]);
  }
  // Reseñas: con tres, la media del Templo de Venus ya se enseña; la de Casa Hathor, todavía no.
  for (const [templeId, authorId, h, d, t] of [
    [T.madrid.id, DEMO.member, 5, 5, 4], [T.madrid.id, DEMO.pro, 5, 4, 5], [T.madrid.id, uid(11), 4, 5, 5], [T.barcelona.id, uid(11), 5, 5, 5],
  ] as const) {
    await ins(`INSERT INTO temple_reviews (temple_id, author_id, hygiene, discretion, treatment) VALUES ($1,$2,$3,$4,$5)`, [templeId, authorId, h, d, t]);
  }

  // Eventos de distintos rangos: 2 abierto desde Ultra, 3 privado desde Macho Alfa, 4 velada de El Portal Rojo.
  const events: Array<[string, string, string, number, string, number]> = [
    [T.madrid.id, "Noche de jazz y cava", "Trío en directo junto a la barra. Guardarropa abierto desde las 20:00.", 3, "21:30", 2],
    [T.madrid.id, "Cata a puerta cerrada", "Seis vinos y un sumiller en la bodega. Aforo corto.", 8, "20:00", 3],
    [T.madrid.id, "Velada de máscaras", "La casa entera a media luz, con máscara en la puerta y cena fría.", 14, "22:00", 4],
    [T.barcelona.id, "Vermut de domingo en la terraza", "Vermut, música tranquila y la terraza abierta hasta que caiga el sol.", 5, "13:00", 2],
    [T.barcelona.id, "Circuito de vapor a medianoche", "El baño de vapor y la coctelería, solo para la lista de la noche.", 10, "23:30", 3],
    [T.valencia.id, "Noche de arroces y música", "Cena en el patio y sesión de vinilos después.", 6, "21:00", 2],
  ];
  for (const [templeId, title, description, inDays, hour, minRank] of events) {
    // La hora es la de España, esté donde esté el servidor.
    await ins(`INSERT INTO temple_events (temple_id, title, description, starts_at, min_rank) VALUES ($1,$2,$3,$4,$5)`, [templeId, title, description, madridLocalToIso(`${dayAt(inDays)}T${hour}`), minRank]);
  }

  // Darío (Ultra): match con Ishtar Rouge (Valencia) y con Cleo Ámbar (Bilbao), con sus conversaciones y recuerdos.
  await member(T.dario, "ultra");
  await choose(T.dario, EXPERIENCES.filter((_, i) => (i * 3 + 1) % 4 < 2).map((x) => x.id));
  const dario: Array<[number, string, number, Array<[boolean, string, number]>, Array<[string, string | null, number]>]> = [
    [13, uid(4060), 40, [
      [false, "Hola, Ishtar. Leí tu perfil dos veces. ¿Hablamos antes de nada?", 24 * 38], [true, "Hola, Darío. Siempre hablo antes. Cuéntame qué te ronda.", 24 * 38 - 0.7],
      [false, "Gracias por la tarde del jueves.", 24 * 24], [true, "Gracias a ti. La próxima, sin mirar el reloj.", 24 * 24 - 1.5],
      [false, "¿Sigues en Valencia la semana que viene?", 24 * 9], [true, "Sí, hasta el domingo.", 24 * 9 - 0.5],
    ], [["La tablilla de reglas", "tablilla", 26], ["Segunda ronda", null, 12]]],
    [15, uid(4061), 30, [
      [false, "Kaixo, Cleo. Paso por Bilbao dos noches.", 24 * 29], [true, "Kaixo. Dime cuáles y lo vemos.", 24 * 29 - 3],
      [false, "Viernes y sábado.", 24 * 17], [true, "Hecho. Te escribo el jueves.", 24 * 17 - 2],
    ], [["Masaje junto a la ría", "uncion", 16], ["Cena y bodega", null, 15]]],
  ];
  const conform = (proId: string, memberId: string, title: string, author: string, asAgreed: boolean, respectful: boolean, punctual: boolean, h: number) =>
    ins(
      `INSERT INTO conformities (encounter_id, author_id, subject_id, as_agreed, respectful, punctual, created_at)
       SELECT e.id, $4::uuid, CASE WHEN e.pro_id = $4::uuid THEN e.member_id ELSE e.pro_id END, $5::boolean, $6::boolean, $7::boolean, $8::timestamptz
         FROM encounters e WHERE e.pro_id = $1::uuid AND e.member_id = $2::uuid AND e.title = $3`,
      [proId, memberId, title, author, asAgreed, respectful, punctual, ago(h)],
    );
  for (const [proN, convId, flameDays, msgs, memories] of dario) {
    const proId = uid(proN);
    await ins(`INSERT INTO flames (member_id, pro_id, created_at, matched_at) VALUES ($1,$2,$3,$4)`, [T.dario, proId, ago(24 * flameDays), ago(24 * flameDays - 5)]);
    await ins(`INSERT INTO conversations (id, pro_id, member_id, last_message_at) VALUES ($1,$2,$3,$4)`, [convId, proId, T.dario, ago(msgs[msgs.length - 1]![2])]);
    for (const [fromPro, body, h] of msgs) {
      await ins(`INSERT INTO messages (conversation_id, sender_id, body, created_at, read_at) VALUES ($1,$2,$3,$4,$4)`, [convId, fromPro ? proId : T.dario, body, ago(h)]);
    }
    for (const [title, experienceId, daysAgo] of memories) {
      await ins(`INSERT INTO encounters (pro_id, member_id, experience_id, title, happened_on) VALUES ($1,$2,$3,$4,$5)`, [proId, T.dario, experienceId, title, day(daysAgo)]);
    }
  }
  // Conformidad: cada parte confirma la suya. Quedan dos sin dar, para probarlo: la de Valeria en «La baraja de preguntas» y la de Adrián con Isis.
  await conform(DEMO.pro, uid(51), "Cena en la azotea", uid(51), true, true, true, 24 * 10);
  await conform(DEMO.pro, uid(51), "Cena en la azotea", DEMO.pro, true, true, true, 24 * 10);
  await conform(DEMO.pro, uid(51), "La baraja de preguntas", uid(51), true, true, true, 24 * 2);
  await conform(uid(11), DEMO.member, "Tarde de manos de seda", uid(11), true, true, true, 24 * 18);
  await conform(uid(13), T.dario, "La tablilla de reglas", T.dario, true, true, true, 24 * 25);
  await conform(uid(13), T.dario, "La tablilla de reglas", uid(13), true, true, true, 24 * 25);
  // En Valencia la segunda cita no fue redonda: él dice que no fue lo hablado ni puntual; ella, que él llegó tarde.
  await conform(uid(13), T.dario, "Segunda ronda", T.dario, false, true, false, 24 * 11);
  await conform(uid(13), T.dario, "Segunda ronda", uid(13), true, true, false, 24 * 11);
  for (const title of ["Masaje junto a la ría", "Cena y bodega"]) {
    await conform(uid(15), T.dario, title, T.dario, true, true, true, 24 * 14);
    await conform(uid(15), T.dario, title, uid(15), true, true, true, 24 * 14);
  }

  // Canal de ayuda confidencial: una petición de ejemplo, sin atender, ligada a un Templo.
  await ins(`INSERT INTO help_requests (id, pro_id, temple_id, message, created_at) VALUES ($1,$2,$3,$4,$5)`, [
    T.help, uid(15), T.bilbao.id, "Aquí me han dicho que tengo que pagar una cuota por cada noche que venga. No es lo que dice el código de afiliación. ¿Podéis mirarlo sin decir que he sido yo?", ago(5),
  ]);
  /* ── El palacio de El Portal Rojo: convenios firmados, piezas de La Bóveda Roja y un permiso de cámara pedido ── */
  if (secret) {
    const convention = async (id: string, proId: string, proAlias: string, hoursAgo: number) => {
      const signedAt = ago(hoursAgo);
      const document = buildConvention({ id, createdAt: signedAt, proAlias });
      const hash = sha256Hex(document);
      const signature = signatureFor(hash, proId, signedAt);
      await ins(`INSERT INTO red_conventions (id, pro_id, document, document_sha256, signed_at, signature, seal, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$5)`, [
        id, proId, document, hash, signedAt, signature, conventionSeal(secret, hash, signature),
      ]);
    };
    await convention(DEMO_PALACE.valeriaConvention, DEMO.pro, "valeria.noir", 24 * 9);
    await convention(DEMO_PALACE.isisConvention, uid(11), "isis.dorada", 24 * 15);
    // Las piezas son fichas de muestra: no hay archivo detrás (la casa aún no tiene almacén privado).
    const piece = (id: string, proId: string, title: string, persona: string, practiceId: string, seconds: number, hoursAgo: number) =>
      ins(`INSERT INTO red_media (id, pro_id, recorded_by, title, persona, practice_id, duration_s, media_seed, created_at) VALUES ($1,$2,$2,$3,$4,$5,$6,$7,$8)`, [
        id, proId, title, persona, practiceId, seconds, `roja-${id.slice(-4)}`, ago(hoursAgo),
      ]);
    await piece(DEMO_PALACE.valeriaSolo, DEMO.pro, "La señora de la casa", "La señora de la casa en Saturnales", "amo-por-una-noche", 94, 24 * 6);
    await piece(DEMO_PALACE.valeriaClosed, DEMO.pro, "Ensayo ante el espejo", "La dueña de la galería", "sala-de-espejos", 131, 24 * 2);
    await piece(DEMO_PALACE.isisSolo, uid(11), "Hielo y fuego, primera toma", "La maga del templo", "hielo-y-fuego", 78, 24 * 4);
    // Los convenios y las piezas de las demás, según su personaje. Valeria e Isis ya tienen los suyos arriba.
    for (const persona of PERSONAS) {
      if (persona.redside === "seed") continue;
      if (persona.convention) await convention(uid(7430 + persona.n), uid(persona.n), persona.alias, 24 * (4 + persona.n));
      for (const [k, x] of persona.pieces.entries()) await piece(uid(7450 + persona.n * 2 + k), uid(persona.n), x.title, x.persona, x.practiceId, x.seconds, 24 * (2 + k * 3));
    }
    await ins(`INSERT INTO red_media_grants (media_id, viewer_id, expires_at, created_at) VALUES ($1,$2,$3,$4)`, [DEMO_PALACE.valeriaSolo, uid(51), ahead(24 * 5), ago(24 * 2)]);
    await ins(`INSERT INTO red_media_grants (media_id, viewer_id, expires_at, created_at) VALUES ($1,$2,$3,$4)`, [DEMO_PALACE.isisSolo, DEMO.member, ahead(24 * 6), ago(20)]);
    await ins(`INSERT INTO red_camera_permits (id, member_id, pro_id, hours, created_at, member_consent_at) VALUES ($1,$2,$3,6,$4,$4)`, [DEMO_PALACE.leoPermit, uid(51), DEMO.pro, ago(3)]);
  }
  /* ── Finanzas: planes de placer (solo a distancia), pedidos en varios estados, liquidaciones, gastos y objetivo ── */
  const offer = (id: string, proId: string, kind: string, title: string, description: string, priceCents: number, status = "active") =>
    ins(`INSERT INTO pleasure_plans (id, pro_id, kind, title, description, price_cents, status) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [id, proId, kind, title, description, priceCents, status]);
  await offer(DEMO_FINANCE.valeriaCarta, DEMO.pro, "carta-de-deseo", "La reina te escribe", "Una carta larga, con tu nombre y con lo que me cuentes que te enciende.", 6000);
  await offer(DEMO_FINANCE.valeriaRol, DEMO.pro, "rol-por-mensajes", "Una tarde a mis órdenes, por escrito", "Una hora de rol por el chat: yo mando, tú respondes.", 12000);
  await offer(DEMO_FINANCE.valeriaPieza, DEMO.pro, "pieza-a-medida", "Pieza con tu nombre", "Un personaje, un guion corto y tu nombre dicho por mí.", 18000, "paused");
  await offer(DEMO_FINANCE.isisAudio, uid(11), "audio-al-oido", "Susurro de mirra", "Cinco minutos de voz, despacio, solo para ti.", 4500);
  await offer(DEMO_FINANCE.isisGuion, uid(11), "guion-de-fantasia", "Tu ritual, escrito", "Un guion de juego a tu medida, paso a paso.", 9000);

  // Los planes de las demás Amantes, con su voz. Solo contenido y servicios a distancia.
  for (const persona of PERSONAS) for (const [k, x] of persona.plans.entries()) await offer(uid(7530 + persona.n * 2 + k), uid(persona.n), x.kind, x.title, x.description, x.priceCents);

  type DemoOrder = { id: string; planId: string | null; proId: string; memberId: string; kind: string; title: string; note: string; baseCents: number; status: string; requestedH: number; acceptedH?: number; paidH?: number; deliveredH?: number; confirmedH?: number };
  const order = async (o: DemoOrder) => {
    const sp = splitOrder(o.baseCents);
    const at = (h?: number) => (h == null ? null : ago(h));
    await ins(
      `INSERT INTO pleasure_orders (id, plan_id, pro_id, member_id, kind, title, note, base_cents, fee_bps, fee_cents, net_cents, vat_cents, status, requested_at, accepted_at, paid_at, paid_ref, delivered_at, confirmed_at, confirmed_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
      [o.id, o.planId, o.proId, o.memberId, o.kind, o.title, o.note, sp.baseCents, sp.feeBps, sp.feeCents, sp.netCents, sp.vatCents, o.status, ago(o.requestedH), at(o.acceptedH), at(o.paidH), o.paidH == null ? null : "TRANSF-DEMO", at(o.deliveredH), at(o.confirmedH), o.confirmedH == null ? null : "member"],
    );
    return sp;
  };
  const d = 24;
  const settle = async (id: string, o: DemoOrder, paidH?: number) => {
    if (!secret || o.confirmedH == null) return;
    const sp = splitOrder(o.baseCents);
    const confirmedAt = ago(o.confirmedH);
    const proof = settlementProof({ orderId: o.id, proId: o.proId, memberId: o.memberId, kind: o.kind, baseCents: sp.baseCents, feeBps: sp.feeBps, feeCents: sp.feeCents, netCents: sp.netCents, confirmedAt });
    await ins(
      `INSERT INTO pleasure_settlements (id, order_id, pro_id, member_id, kind, base_cents, fee_bps, fee_cents, net_cents, status, proof_sha256, seal, confirmed_at, payable_at, paid_at, paid_ref)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [id, o.id, o.proId, o.memberId, o.kind, sp.baseCents, sp.feeBps, sp.feeCents, sp.netCents, paidH == null ? "verified" : "paid", proof, settlementSeal(secret, proof), confirmedAt,
        new Date(Date.parse(confirmedAt) + SETTLEMENT_HOLD_DAYS * 86_400_000).toISOString(), paidH == null ? null : ago(paidH), paidH == null ? null : "PAGO-DEMO-01"],
    );
  };
  const payable: DemoOrder = { id: DEMO_FINANCE.orderPayable, planId: DEMO_FINANCE.valeriaCarta, proId: DEMO.pro, memberId: uid(51), kind: "carta-de-deseo", title: "La reina te escribe", note: "Que empiece por la azotea.", baseCents: 6000, status: "confirmed", requestedH: 26 * d, acceptedH: 25 * d, paidH: 24 * d, deliveredH: 22 * d, confirmedH: 20 * d };
  const hold: DemoOrder = { id: DEMO_FINANCE.orderHold, planId: DEMO_FINANCE.valeriaRol, proId: DEMO.pro, memberId: uid(51), kind: "rol-por-mensajes", title: "Una tarde a mis órdenes, por escrito", note: "", baseCents: 12000, status: "confirmed", requestedH: 9 * d, acceptedH: 8 * d, paidH: 7 * d, deliveredH: 6 * d, confirmedH: 5 * d };
  const paid: DemoOrder = { id: DEMO_FINANCE.orderPaid, planId: null, proId: DEMO.pro, memberId: uid(51), kind: "diario-de-la-semana", title: "Siete noches", note: "", baseCents: 15000, status: "confirmed", requestedH: 50 * d, acceptedH: 49 * d, paidH: 48 * d, deliveredH: 41 * d, confirmedH: 40 * d };
  // Sin clave de servidor no se puede sellar una liquidación: esos tres pedidos confirmados no se crean.
  if (secret) {
    for (const o of [payable, hold, paid]) await order(o);
    await settle(DEMO_FINANCE.settlementPayable, payable);
    await settle(DEMO_FINANCE.settlementHold, hold);
    await settle(DEMO_FINANCE.settlementPaid, paid, 24 * d);
  }
  await order({ id: DEMO_FINANCE.orderRequested, planId: DEMO_FINANCE.valeriaCarta, proId: DEMO.pro, memberId: uid(56), kind: "carta-de-deseo", title: "La reina te escribe", note: "Me gustaría que hablara de una noche de tormenta.", baseCents: 6000, status: "requested", requestedH: 4 });
  await order({ id: DEMO_FINANCE.orderAccepted, planId: DEMO_FINANCE.isisAudio, proId: uid(11), memberId: DEMO.member, kind: "audio-al-oido", title: "Susurro de mirra", note: "Con mi nombre al principio.", baseCents: 4500, status: "accepted", requestedH: 30, acceptedH: 20 });

  const spentToday = madridToday();
  const expense = (concept: string, category: string, cents: number, daysAgo: number) =>
    ins(`INSERT INTO finance_expenses (pro_id, concept, category, amount_cents, spent_on) VALUES ($1,$2,$3,$4,($5::date - $6::int))`, [DEMO.pro, concept, category, cents, spentToday, daysAgo]);
  await expense("Aro de luz", "equipo", 3990, 2);
  await expense("Conjunto de encaje negro", "vestuario", 6500, 1);
  await expense("Cuota Diosa Gestión", "plataforma", 19000, 0);
  await ins(`INSERT INTO finance_goals (pro_id, monthly_goal_cents) VALUES ($1, 150000)`, [DEMO.pro]);

  // Ishtar ha recomendado El Portal Rojo a Darío, con quien tiene match. Él aún no ha contestado.
  await ins(`INSERT INTO referrals (id, pro_id, member_id, plan, status, created_at, expires_at) VALUES ($1,$2,$3,'portal-rojo','proposed',$4,$5)`, [DEMO_COMMISSIONS.ishtarPortal, uid(13), uid(57), ago(30), ahead(24 * 29)]);

  /* ── Facturación y cobros: datos fiscales, contrato y orden de Leo, dos facturas emitidas, un borrador y cobros abiertos ── */
  const leo = { alias: "leo.park", name: "Leo Ejemplo Demostración", taxId: "00000000T", address: "Calle Inventada 7, 2º", postalCode: "00000", city: "Ciudad de Ejemplo", country: "ES" };
  await ins(`INSERT INTO billing_profiles (user_id, legal_name, tax_id, address, postal_code, city, country) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [uid(51), leo.name, leo.taxId, leo.address, leo.postalCode, leo.city, leo.country]);
  if (secret) {
    const signedAt = ago(24 * 30);
    const contractHash = documentHash(buildContract({ issuer: DEMO_ISSUER, role: "member", alias: leo.alias, date: signedAt.slice(0, 10) }));
    const contractSig = acceptanceSignature(contractHash, uid(51), signedAt);
    await ins(`INSERT INTO contract_acceptances (user_id, version, role, document_sha256, accepted_at, signature, seal) VALUES ($1,$2,'member',$3,$4,$5,$6)`, [
      uid(51), CONTRACT_VERSION, contractHash, signedAt, contractSig, acceptanceSeal(secret, "contrato", contractHash, contractSig),
    ]);
    // El IBAN de ejemplo es el que usan los manuales bancarios: no es de nadie.
    const ibanKey = env.tokenEncryptionKey ?? (isSimulation ? "afroditas-simulation-only-not-a-secret" : null);
    if (ibanKey) {
      const iban = "ES9121000418450200051332";
      const reference = mandateReference(uid(51), new Date(signedAt));
      const document = buildMandate({ issuer: DEMO_ISSUER, reference, holder: leo.name, country: "ES", ibanLast4: iban.slice(-4), ibanSha256: documentHash(iban), recurrent: true, date: signedAt.slice(0, 10), alias: leo.alias });
      const hash = documentHash(document);
      const sig = acceptanceSignature(hash, uid(51), signedAt);
      await ins(
        `INSERT INTO sepa_mandates (user_id, reference, holder, iban_enc, iban_last4, country, document, document_sha256, signed_at, signature, seal) VALUES ($1,$2,$3,$4,$5,'ES',$6,$7,$8,$9,$10)`,
        [uid(51), reference, leo.name, encryptToken(iban, ibanKey), iban.slice(-4), document, hash, signedAt, sig, acceptanceSeal(secret, "mandato", hash, sig)],
      );
    }
    // Facturas de los pedidos ya cobrados de Leo. Las emitidas llevan su número y su huella encadenada, como las de verdad.
    const issuerSnapshot = { name: DEMO_ISSUER.name, taxId: DEMO_ISSUER.taxId, address: DEMO_ISSUER.address, postalCode: DEMO_ISSUER.postalCode, city: DEMO_ISSUER.city, country: DEMO_ISSUER.country, registry: DEMO_ISSUER.registry, email: DEMO_ISSUER.email, iban: DEMO_ISSUER.iban };
    const counters = new Map<number, { n: number; hash: string | null }>();
    const invoice = async (id: string, o: DemoOrder, issuedH: number | null) => {
      const lines: InvoiceLine[] = [{ concept: `Plan de placer «${o.title}» (contenido digital a distancia)`, baseCents: o.baseCents, vatBps: VAT_BPS }];
      const t = invoiceTotals(lines);
      const common = [id, o.memberId, o.id, JSON.stringify(issuerSnapshot), JSON.stringify(leo), JSON.stringify(lines), t.baseCents, t.vatCents, t.totalCents, ago(o.paidH ?? 0).slice(0, 10), DEMO.admin];
      if (issuedH == null) {
        await ins(
          `INSERT INTO invoices (id, user_id, kind, source, source_ref, issuer, customer, lines, base_cents, vat_cents, total_cents, operation_date, payment_method, payment_ref, created_by)
           VALUES ($1,$2,'completa','plan',$3,$4::jsonb,$5::jsonb,$6::jsonb,$7,$8,$9,$10::date,'Transferencia','TRANSF-DEMO',$11)`,
          common,
        );
        return;
      }
      const issuedAt = ago(issuedH);
      const year = Number(issuedAt.slice(0, 4));
      const c = counters.get(year) ?? { n: 0, hash: null };
      const number = c.n + 1;
      const code = invoiceCode("A", year, number);
      const hash = invoiceHash({ code, issuedAt, issuerTaxId: DEMO_ISSUER.taxId, customerTaxId: leo.taxId, baseCents: t.baseCents, vatCents: t.vatCents, totalCents: t.totalCents, prevHash: c.hash });
      await ins(
        `INSERT INTO invoices (id, user_id, kind, source, source_ref, issuer, customer, lines, base_cents, vat_cents, total_cents, operation_date, payment_method, payment_ref, created_by, status, series, year, number, code, issued_at, prev_hash, hash)
         VALUES ($1,$2,'completa','plan',$3,$4::jsonb,$5::jsonb,$6::jsonb,$7,$8,$9,$10::date,'Transferencia','TRANSF-DEMO',$11,'issued','A',$12,$13,$14,$15,$16,$17)`,
        [...common, year, number, code, issuedAt, c.hash, hash],
      );
      counters.set(year, { n: number, hash });
    };
    await invoice(DEMO_BILLING.invoiceFirst, paid, 47 * d);
    await invoice(DEMO_BILLING.invoiceSecond, payable, 23 * d);
    await invoice(DEMO_BILLING.invoiceDraft, hold, null);
    for (const [year, c] of counters) await ins(`INSERT INTO invoice_counters (series, year, last_number) VALUES ('A',$1,$2)`, [year, c.n]);
  }
  // Cobros abiertos por transferencia: el audio que Isis aceptó a Adrián y el paquete Oro que pidió Nico.
  await ins(`INSERT INTO payments (user_id, purpose, order_id, amount_cents, method, code, created_at) VALUES ($1,'plan',$2,$3,'transferencia',$4,$5)`, [
    DEMO.member, DEMO_FINANCE.orderAccepted, withVat(4500), DEMO_BILLING.adrianCode(), ago(18),
  ]);
  await ins(`INSERT INTO payments (user_id, purpose, plan_id, amount_cents, method, code, created_at) VALUES ($1,'paquete','oro',$2,'transferencia',$3,$4)`, [
    uid(55), withVat(PLANS.oro.monthlyCents), DEMO_BILLING.requestCode(), ago(2),
  ]);

  /* ── Publicidad del modo gratis: tres marcas enseñándose, una solicitud sin revisar y una rechazada ── */
  const campaign = async (id: string, advertiser: string, category: string, headline: string, body: string, cta: string, status: string, priceCents: number, note: string | null = null) => {
    const reviewed = status !== "requested";
    const shown = status === "active";
    await ins(
      `INSERT INTO ad_campaigns (id, advertiser, contact, category, headline, body, cta, url, status, starts_at, ends_at, price_cents, review_note, reviewed_by, reviewed_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [id, advertiser, `marketing@${advertiser.toLowerCase().replace(/[^a-z]+/g, "")}.example`, category, headline, body, cta, "https://example.com/", status,
        shown ? ago(24 * 9) : null, shown ? ahead(24 * 21) : null, priceCents, note, reviewed ? DEMO.admin : null, reviewed ? ago(24 * 9) : null, ago(24 * 10)],
    );
  };
  await campaign(DEMO_ADS.perfume, "Maison Lumiere", "perfumeria", "Un perfume que se queda cuando tú te has ido", "Ámbar, iris y piel. Edición de noche, en frasco de 50 ml. Envío en 24 horas.", "Descubrirlo", "active", 60000);
  await campaign(DEMO_ADS.hotel, "Hotel Alcazar Boutique", "hoteles", "Una suite con terraza en el centro de Madrid", "Entrada tardía, desayuno hasta las doce y discreción de casa pequeña. Solo 14 habitaciones.", "Ver la suite", "active", 90000);
  await campaign(DEMO_ADS.boutique, "Atelier Seda Negra", "boutique", "Lencería de seda hecha a mano en Barcelona", "Colección de invierno: encaje francés y seda natural. Tallas de la 80 a la 110.", "Ver la colección", "active", 45000);
  await campaign(DEMO_ADS.requested, "Relojeria Meridiano", "relojeria", "Relojes automáticos con historia", "Piezas revisadas en taller propio, con dos años de garantía. Cita previa en la tienda de Serrano.", "Ver relojes", "requested", 0);
  await campaign(DEMO_ADS.rejected, "Royal Bet", "ocio", "Tu noche de suerte empieza aquí", "Bono de bienvenida en tu primera apuesta.", "Jugar", "rejected", 0, "Anuncia juego y apuestas: no se admite.");
  // Sumas por día de los últimos nueve días. No hay registro por persona.
  for (const [k, id] of [DEMO_ADS.perfume, DEMO_ADS.hotel, DEMO_ADS.boutique].entries()) {
    for (let dayBack = 0; dayBack < 9; dayBack++) {
      const impressions = 38 + ((dayBack * 7 + k * 11) % 23);
      const clicks = Math.max(0, Math.round(impressions * [0.031, 0.044, 0.018][k]!) - (dayBack % 2));
      await ins(`INSERT INTO ad_stats (campaign_id, day, impressions, clicks) VALUES ($1, ($2::timestamptz)::date, $3, $4) ON CONFLICT DO NOTHING`, [id, ago(24 * dayBack), impressions, clicks]);
    }
  }
  // Lo que han marcado los Amados en modo gratis. Relojería y motor quedan por debajo del mínimo: su cifra no se enseña.
  const likes: Record<string, number> = { gastronomia: 6, hoteles: 5, perfumeria: 5, relojeria: 3, motor: 2 };
  for (const [category, n] of Object.entries(likes)) {
    for (const userId of DEMO_ADS.free.slice(0, n)) await ins(`INSERT INTO ad_interests (user_id, category) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [userId, category]);
  }

  /* ── El muro de fantasías: apodos y textos inventados. Cinco publicadas y una esperando revisión ── */
  for (const [k, f] of DEMO_FANTASIES.entries()) {
    await ins(`UPDATE profiles SET nickname = $2 WHERE user_id = $1`, [uid(f.n), f.nick]);
    const published = f.status === "published";
    await ins(`INSERT INTO fantasies (id, member_id, body, status, consent_at, reviewed_by, reviewed_at, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$5)`, [
      uid(7700 + k), uid(f.n), f.body, f.status, ago(30 + k * 9), published ? DEMO.admin : null, published ? ago(20 + k * 9) : null,
    ]);
  }
}
