import "server-only";
import { EXPERIENCES } from "../experiences/catalog.ts";
import { getRedside } from "../redside/catalog.ts";
import { buildAgreement, sha256Hex, signatureFor } from "../security/agreement.ts";
import { commissionProof, commissionSeal } from "../billing/commissions.ts";
import { sessionSecret } from "../env.ts";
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

/** Identificadores fijos de la demostración de comisiones. */
export const DEMO_COMMISSIONS = {
  openReferral: uid(7201), // Valeria recomienda Macho Alfa a Bruno: sin responder
  convertedReferral: uid(7202), // Valeria recomendó El Portal Rojo a Leo: convertida
  payable: uid(7301), // la comisión de esa conversión, ya pagable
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
    await ins(
      `INSERT INTO profiles (user_id, alias, display_name, bio, city, universe, tags, languages, verified, available_now)
       VALUES ($1,$2,$3,$4,$5,$6,$7::text[],$8::text[],$9,$10)`,
      [id, p.alias, p.name, p.bio, p.city, p.universe, `{${p.tags.join(",")}}`, `{${p.langs.join(",")}}`, i !== 5, p.now],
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

  // Publicaciones: fotos y reels repartidos en las últimas 72 h, más historias de 24 h.
  let postN = 0;
  for (let i = 0; i < 36; i++) {
    const p = PROS[i % PROS.length]!;
    const kind = i % 5 === 3 ? "reel" : "photo";
    const visibility = i % 7 === 4 ? "subscribers" : i % 6 === 2 ? "followers" : "public";
    postN++;
    await ins(
      `INSERT INTO posts (id, author_id, kind, caption, visibility, media_seed, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [uid(2000 + postN), uid(p.n), kind, CAPTIONS[i % CAPTIONS.length], visibility, `post-${p.alias}-${i}`, ago(1.5 + i * 2.1)],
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
}
