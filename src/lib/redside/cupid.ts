import { EXPERIENCES, type Experience } from "@/lib/experiences/catalog";
import { REDSIDE, REDSIDE_LEVEL_NAME, type RedsideLevel, type RedsidePractice } from "./catalog";

/**
 * Cupido: asistente de IA del Amado. Le ayuda a dar forma a una idea y a llevarla al nivel que él marque.
 *
 * En esta versión responde con reglas fijas (sin modelo detrás): lee la idea, la cruza con las 33 experiencias
 * y con Las 33 Redside, y devuelve un enfoque, tres propuestas, preguntas para afinar y un borrador de mensaje.
 * Nunca envía nada: el Amado decide qué usa. No habla de precios ni de citas. Y siempre recuerda el acuerdo.
 */
export type CupidIdea = {
  source: "experiencias" | "redside";
  id: string;
  name: string;
  line: string;
  /** Por qué se la propone. */
  why: string;
};

export type CupidAdvice = {
  level: RedsideLevel;
  levelName: string;
  focus: string;
  ideas: CupidIdea[];
  questions: string[];
  draft: string;
  /** Aviso del acuerdo: sale siempre, en todos los niveles. */
  agreement: string;
  /** `true` cuando el nivel pide prácticas de El Portal Rojo y quien pregunta no es ULTRAVIP. */
  locked: boolean;
};

export const CUPID_LEVELS: ReadonlyArray<{ level: RedsideLevel; name: string; hint: string }> = [
  { level: 1, name: REDSIDE_LEVEL_NAME[1], hint: "Compañía, conversación y primeras chispas." },
  { level: 2, name: REDSIDE_LEVEL_NAME[2], hint: "Piel, masaje, juego y miradas." },
  { level: 3, name: REDSIDE_LEVEL_NAME[3], hint: "Poder, ataduras suaves y fantasías con guion." },
  { level: 4, name: REDSIDE_LEVEL_NAME[4], hint: "Prácticas de El Portal Rojo: juguetes, sumisión, tabúes pactados." },
  { level: 5, name: REDSIDE_LEVEL_NAME[5], hint: "Sado y prácticas al límite, con todo hablado y firmado." },
];

type Theme = { test: RegExp; exp: string[]; red: string[]; label: string };

/** De qué habla la idea → qué experiencias y prácticas le pegan. */
const THEMES: Theme[] = [
  { test: /\b(pies?|tac[oó]n(es)?|empeine)\b/i, exp: ["uncion"], red: ["a-sus-pies"], label: "los pies" },
  { test: /\b(atar|atad[oa]|at[ae]me|cuerdas?|esposas?|inm[oó]vil|amarrar)\b/i, exp: ["lazos"], red: ["cuerdas-del-zigurat", "atado-al-mastil", "la-momia"], label: "estar atado" },
  { test: /\b(mand[ae]|mandar|obedecer|obedezc\w*|sumis\w*|domin\w*|[oó]rdenes|ama\b|amo\b|servir(la|le)?)\b/i, exp: ["senora-batalla", "tablilla"], red: ["amo-por-una-noche", "un-dia-a-sus-ordenes", "leon-de-ishtar", "codigo-de-la-reina"], label: "quién manda" },
  { test: /\b(azot\w*|nalgad\w*|castig\w*|fusta|l[aá]tigo|dolor|sado\w*|pinzas?)\b/i, exp: ["disciplina"], red: ["azotes-lupercalia", "sado-a-medida", "menades"], label: "el castigo" },
  { test: /\b(mirar\w*|mire[ns]?|espejos?|voyeur\w*|exhib\w*|ver(la|te)|observ\w*|desnud\w*)\b/i, exp: ["espejo", "siete-puertas"], red: ["sala-de-espejos", "secreto-de-candaules", "desnudo-ante-la-reina"], label: "mirar y ser mirado" },
  { test: /\b(comida|comer|nata|miel|chocolate|champ[aá]n|fresas?|postre|cena)\b/i, exp: ["leche-miel", "convivium"], red: ["miel-hasta-el-final", "banquete-sobre-la-piel"], label: "la comida sobre la piel" },
  { test: /\b(juguetes?|vibrador\w*|arn[eé]s|dildo|mando)\b/i, exp: ["adorno"], red: ["juguetes-de-bronce", "vibracion-de-cleopatra", "culto-de-isis", "olisbos"], label: "los juguetes" },
  { test: /\b(anal|culo|trasero|nalgas|dilat\w*|por detr[aá]s)\b/i, exp: [], red: ["puertas-de-duat", "culto-a-la-calipigia", "beso-negro"], label: "el juego anal" },
  { test: /\b(oral|boca|lengua|lamer\w*|chupar\w*|cara)\b/i, exp: [], red: ["reina-sentada", "garganta-profunda", "adoracion"], label: "la boca" },
  { test: /\b(masajes?|aceites?|relaj\w*|spa|ba[nñ]o|tantra)\b/i, exp: ["uncion", "termas", "loto-azul"], red: ["hielo-y-fuego"], label: "el masaje" },
  { test: /\b(disfra\w*|rol(es)?|personajes?|m[aá]scaras?|desconocid\w*|uniforme|vestir\w*)\b/i, exp: ["mascaras", "saturnalia", "cenidor"], red: ["vestido-de-onfale", "un-dia-a-sus-ordenes"], label: "el juego de papeles" },
  { test: /\b(tr[ií]os?|tres|dos chicas|ellas dos|pareja|grupo|fiesta)\b/i, exp: ["tres-gracias", "safo", "tiaso"], red: [], label: "ser más de dos" },
  { test: /\b(lencer[ií]a|medias|ligueros?|ropa interior|encaje)\b/i, exp: ["adorno"], red: ["vestido-de-onfale"], label: "la lencería" },
  { test: /\b(bail\w*|striptease|strip|desvest\w*|velos?)\b/i, exp: ["floralia", "danza-hathor", "siete-puertas"], red: ["desnudo-ante-la-reina"], label: "el baile" },
  { test: /\b(viajes?|fin de semana|finde|hotel|escapada|maleta)\b/i, exp: ["villa", "jardines"], red: [], label: "la escapada" },
  { test: /\b(hielo|cera|velas?|calor|fr[ií]o|temperatura|vendad\w*|antifaz)\b/i, exp: ["lazos"], red: ["hielo-y-fuego", "cera-tibia"], label: "las sensaciones" },
  { test: /\b(orina\w*|lluvia dorada|pis|mear\w*|meada)\b/i, exp: [], red: ["lluvia-dorada"], label: "la lluvia dorada" },
  { test: /\b(columpio|colgad\w*|suspend\w*)\b/i, exp: [], red: ["jardines-colgantes"], label: "el columpio" },
  { test: /\b(aguantar|borde|orgasmo|correr(me|se)|castidad|permiso|control\w*)\b/i, exp: ["tablilla"], red: ["crecida-del-nilo", "codigo-de-la-reina"], label: "el control" },
  { test: /\b(morder\w*|mordiscos?|ara[nñ]\w*|pelo|salvaje)\b/i, exp: ["palestra"], red: ["menades"], label: "lo salvaje" },
];

const FOCUS: Record<RedsideLevel, string> = {
  1: "Empieza por el ambiente, no por el final. Di dónde te imaginas, cuánto tiempo y qué te gustaría que pasara en la primera media hora. Lo demás llega solo.",
  2: "Pon el cuerpo en la idea: qué sentido manda (tacto, vista, oído) y quién lleva el ritmo. Una escena corta y clara se entiende mejor que una lista de deseos.",
  3: "Aquí ya hay papeles. Di cuál quieres tú, cuál le propones a ella y dónde está tu límite. Cuanto más concreto seas, más fácil le resulta decir sí, no o «así no, así sí».",
  4: "En este nivel se habla todo antes: qué práctica, hasta dónde, con qué palabra se para y qué cuidados hacen falta. Propón una sola práctica cada vez y deja que ella elija.",
  5: "Al límite no se improvisa. Describe la práctica, tu experiencia real con ella, tus zonas prohibidas y cómo quieres el después. Ella dispone: puede aceptar una parte, cambiarla o decir que no.",
};

const QUESTIONS: Record<RedsideLevel, string[]> = {
  1: ["¿Qué quieres sentir al salir de allí: calma, risa, ganas de repetir?", "¿Prefieres que ella proponga el plan o llevarlo tú pensado?", "¿Hay algo que no te apetece esta vez?"],
  2: ["¿Quién lleva el ritmo: tú, ella o por turnos?", "¿Qué parte de la idea es imprescindible y cuál es adorno?", "¿Qué te haría sentir incómodo?"],
  3: ["¿Qué papel quieres tú y cuál le propones a ella?", "¿Cómo sabréis los dos que hay que parar?", "¿Qué pasa justo después: hablar, descansar, despedirse?"],
  4: ["¿Has hecho esto antes? Dilo tal cual: cambia cómo se prepara.", "¿Cuál es tu límite claro dentro de esta práctica?", "¿Qué cuidados necesitas antes y después?"],
  5: ["¿Qué zonas del cuerpo quedan fuera, sin discusión?", "Del 1 al 10, ¿hasta qué número quieres llegar hoy?", "¿Cómo quieres que te cuiden cuando termine?"],
};

const AGREEMENT_SOFT =
  "Recuerda: según la práctica, hace falta un acuerdo firmado por los dos antes de hacerla. En este nivel basta con hablarlo, pero si la idea sube de intensidad, el acuerdo se firma dentro de la app y queda guardado con su huella SHA-256.";
const AGREEMENT_HARD =
  "Para este nivel el acuerdo es obligatorio: los dos firmáis dentro de la app qué práctica, con qué límites y con qué palabra se para. Queda guardado con su huella SHA-256, y cualquiera de los dos puede retirarlo cuando quiera. Sin acuerdo firmado, no se hace.";

function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** Ventanas de intensidad por nivel: [mínima, máxima] en cada catálogo. `null` = ese catálogo no entra. */
const WINDOW: Record<RedsideLevel, { exp: [number, number] | null; red: [number, number] | null }> = {
  1: { exp: [1, 1], red: null },
  2: { exp: [1, 2], red: null },
  3: { exp: [2, 3], red: [2, 3] },
  4: { exp: [3, 3], red: [3, 4] },
  5: { exp: null, red: [4, 5] },
};

const inWindow = (value: number, w: [number, number] | null) => !!w && value >= w[0] && value <= w[1];

export function cupidAdvise(input: { idea: string; level: number; ultravip: boolean }): CupidAdvice {
  const level = (Math.min(5, Math.max(1, Math.round(input.level))) || 1) as RedsideLevel;
  const idea = input.idea.trim().replace(/\s+/g, " ").slice(0, 600);
  const w = WINDOW[level];
  const themes = THEMES.filter((t) => t.test.test(idea));
  const redOpen = input.ultravip;

  const expById = new Map(EXPERIENCES.map((x) => [x.id, x]));
  const redById = new Map(REDSIDE.map((x) => [x.id, x]));
  const ideas: CupidIdea[] = [];
  const seen = new Set<string>();
  const addExp = (x: Experience | undefined, why: string) => {
    if (!x || seen.has(x.id) || !inWindow(x.intensity, w.exp)) return;
    seen.add(x.id);
    ideas.push({ source: "experiencias", id: x.id, name: x.name, line: x.line, why });
  };
  const addRed = (x: RedsidePractice | undefined, why: string) => {
    if (!x || !redOpen || seen.has(x.id) || !inWindow(x.intensity, w.red)) return;
    seen.add(x.id);
    ideas.push({ source: "redside", id: x.id, name: x.name, line: x.line, why });
  };

  // Primero lo que encaja con sus palabras; en los niveles altos, El Portal Rojo va delante.
  for (const t of themes) {
    const why = `Encaja con lo que cuentas sobre ${t.label}.`;
    if (level >= 4) {
      for (const id of t.red) addRed(redById.get(id), why);
      for (const id of t.exp) addExp(expById.get(id), why);
    } else {
      for (const id of t.exp) addExp(expById.get(id), why);
      for (const id of t.red) addRed(redById.get(id), why);
    }
  }
  // Si no llega a tres, se completa con propuestas del nivel, siempre las mismas para la misma idea.
  const seed = hash(`${idea}|${level}`);
  const fill = `Es de nivel «${REDSIDE_LEVEL_NAME[level]}»: una forma de empezar si aún no tienes la idea cerrada.`;
  const expPool = EXPERIENCES.filter((x) => inWindow(x.intensity, w.exp));
  const redPool = redOpen ? REDSIDE.filter((x) => inWindow(x.intensity, w.red)) : [];
  for (let i = 0; ideas.length < 3 && i < redPool.length; i++) if (level >= 4) addRed(redPool[(seed + i * 7) % redPool.length], fill);
  for (let i = 0; ideas.length < 3 && i < expPool.length; i++) addExp(expPool[(seed + i * 5) % expPool.length], fill);
  for (let i = 0; ideas.length < 3 && i < redPool.length; i++) addRed(redPool[(seed + i * 7) % redPool.length], fill);

  const first = ideas[0];
  const locked = level >= 3 && !redOpen;
  const draft = first
    ? `He estado pensando en «${first.name}». Antes de nada me gustaría hablarlo contigo: qué te apetece a ti, qué no, y cómo lo pararíamos si hiciera falta. ¿Te cuento cómo lo imagino?`
    : "Tengo una idea que me gustaría contarte con calma. Antes quiero saber qué te apetece a ti y qué no. ¿Hablamos?";

  return {
    level,
    levelName: REDSIDE_LEVEL_NAME[level],
    focus: FOCUS[level],
    ideas: ideas.slice(0, 3),
    questions: QUESTIONS[level],
    draft,
    agreement: level >= 3 ? AGREEMENT_HARD : AGREEMENT_SOFT,
    locked,
  };
}
