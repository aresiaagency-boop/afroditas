import { PLAN_KINDS, type PlanKind } from "./services.ts";
import { PLATFORM_FEE_BPS } from "./settlement.ts";

/**
 * Morgan, el financiero de la casa: el cálculo del reparto y lo que le dice a cada persona.
 *
 * Reglas que este archivo respeta:
 *  - Ningún porcentaje del reparto está aquí. Llegan de `morgan_settings`, que escribe el Director General.
 *  - El reparto sale de la parte de la casa. Lo que una Amante cobra por sus planes no se toca.
 *  - La base es solo ingreso de la plataforma: planes de placer (a distancia), paquetes y publicidad. Nunca un encuentro.
 *  - Morgan propone y enseña cifras reales. No mete prisa, no cuenta encuentros y no empuja a ninguna práctica:
 *    solo habla de contenido y servicios a distancia que la Amante decide publicar o no.
 */
export type MorganSettings = {
  ceoBps: number;
  soloBps: number;
  teamBps: number;
  collabBps: number;
  partnerBps: number;
  companyBps: number;
  costBps: number;
  partnerLabel: string;
  /** Desde cuándo reparte. `null`: no reparte, solo vista previa. */
  activeSince: string | null;
};

export const ZERO_SETTINGS: MorganSettings = { ceoBps: 0, soloBps: 0, teamBps: 0, collabBps: 0, partnerBps: 0, companyBps: 0, costBps: 0, partnerLabel: "Socio", activeSince: null };

/** Hay algo que repartir cuando Dirección ha puesto algún porcentaje. */
export const configured = (s: MorganSettings) => s.ceoBps + s.soloBps + s.teamBps + s.collabBps + s.partnerBps + s.companyBps > 0;

/** Por qué no valen unos porcentajes, o `null`. La base de datos repite estas reglas. */
export function settingsError(s: Omit<MorganSettings, "activeSince">): string | null {
  const all = [s.ceoBps, s.soloBps, s.teamBps, s.collabBps, s.partnerBps, s.companyBps, s.costBps];
  if (all.some((v) => !Number.isInteger(v) || v < 0)) return "Los porcentajes son números de 0 a 100, con dos decimales como mucho.";
  if (s.ceoBps > 5000) return "La reserva del Director General no puede pasar del 50 %.";
  if (s.costBps > 9000) return "Los costes no pueden pasar del 90 %.";
  if (s.soloBps + s.partnerBps + s.companyBps > 10000) return "Amante que llega sola, socio y sociedad suman más del 100 % del resto.";
  if (s.teamBps + s.collabBps + s.partnerBps + s.companyBps > 10000) return "Amante de un colaborador, colaborador, socio y sociedad suman más del 100 % del resto.";
  if (s.partnerLabel.trim().length < 2 || s.partnerLabel.trim().length > 40) return "El nombre del socio va de 2 a 40 letras.";
  return null;
}

const part = (cents: number, bps: number) => Math.floor((cents * bps) / 10000);

export type OperationSplit = {
  /** Lo que ingresó la casa, sin IVA. */
  houseCents: number;
  costCents: number;
  /** Beneficio neto: ingreso menos costes. */
  netCents: number;
  ceoCents: number;
  /** Lo que queda para repartir tras la reserva. */
  restCents: number;
  amanteCents: number;
  collabCents: number;
};

/**
 * El reparto de una operación atribuida a la gestión de una Amante.
 * `withCollaborator`: ella figuraba en la casa de un colaborador en ese momento.
 */
export function splitOperation(houseCents: number, s: MorganSettings, withCollaborator: boolean): OperationSplit {
  const house = Math.max(0, Math.round(houseCents));
  const costCents = part(house, s.costBps);
  const netCents = house - costCents;
  const ceoCents = part(netCents, s.ceoBps);
  const restCents = netCents - ceoCents;
  const amanteCents = part(restCents, withCollaborator ? s.teamBps : s.soloBps);
  const collabCents = withCollaborator ? part(restCents, s.collabBps) : 0;
  return { houseCents: house, costCents, netCents, ceoCents, restCents, amanteCents, collabCents };
}

export type HouseIncome = { plansCents: number; packagesCents: number; adsCents: number };

export type Distribution = {
  income: HouseIncome;
  houseCents: number;
  costCents: number;
  netCents: number;
  ceoCents: number;
  restCents: number;
  /** Lo apuntado a personas: Amantes y colaboradores. */
  amantesCents: number;
  collabsCents: number;
  partnerCents: number;
  companyCents: number;
  /** Lo que no tiene dueño en el reparto: se queda en la sociedad. */
  unassignedCents: number;
};

/** El reparto de todo el ecosistema. Lo de las personas llega ya apuntado; lo demás se calcula sobre el resto. */
export function distribute(income: HouseIncome, people: { amantesCents: number; collabsCents: number }, s: MorganSettings): Distribution {
  const houseCents = income.plansCents + income.packagesCents + income.adsCents;
  const costCents = part(houseCents, s.costBps);
  const netCents = houseCents - costCents;
  const ceoCents = part(netCents, s.ceoBps);
  const restCents = netCents - ceoCents;
  const partnerCents = part(restCents, s.partnerBps);
  const companyCents = part(restCents, s.companyBps);
  const unassignedCents = Math.max(0, restCents - partnerCents - companyCents - people.amantesCents - people.collabsCents);
  return { income, houseCents, costCents, netCents, ceoCents, restCents, ...people, partnerCents, companyCents, unassignedCents };
}

// ───────── Lo que Morgan le dice a una Amante ─────────

export type AmanteFacts = {
  name: string;
  /** Neto ganado este mes y en los últimos siete días (planes y su parte del reparto). */
  monthCents: number;
  weekCents: number;
  /** Su objetivo del mes, si lo ha fijado. */
  goalCents: number | null;
  /** Tipos de plan que ya tiene publicados. */
  offeredKinds: readonly string[];
  /** El tipo de plan que más le piden. */
  topKind: string | null;
  confirmed: number;
  /** Lo que el reparto le ha apuntado, pendiente y cobrado. */
  sharePendingCents: number;
  sharePaidCents: number;
  /** Morgan reparte y hay algo configurado para ella. */
  shareActive: boolean;
};

export type Opportunity = {
  kind: PlanKind;
  /** Precio medio del rango sugerido, sin IVA, y lo que le queda a ella. */
  priceCents: number;
  herCents: number;
};

const HER_BPS = 10000 - PLATFORM_FEE_BPS;

/** Lo que una Amante puede ofrecer y aún no ofrece, con lo que le dejaría cada pedido. Todo a distancia. */
export function opportunities(offeredKinds: readonly string[]): Opportunity[] {
  return PLAN_KINDS.filter((k) => !offeredKinds.includes(k.id))
    .map((kind) => {
      const priceCents = Math.round((kind.suggested[0] + kind.suggested[1]) / 200) * 100;
      return { kind, priceCents, herCents: part(priceCents, HER_BPS) };
    })
    .sort((a, b) => b.herCents - a.herCents);
}

/** Objetivo de la semana: el del mes repartido en cuatro semanas y un tercio. */
export const weeklyGoal = (monthlyGoalCents: number | null) => (monthlyGoalCents ? Math.round(monthlyGoalCents / 4.33) : null);

const euros = (cents: number) => `${(cents / 100).toLocaleString("es-ES", { maximumFractionDigits: 2 })} €`;

export type Brief = { headline: string; lines: string[] };

/**
 * El informe de Morgan para una Amante, con reglas fijas (sin modelo). Cifras suyas, tono profesional.
 * No promete: dice «te dejaría», no «ganarás». No habla de verse con nadie.
 */
export function amanteBrief(f: AmanteFacts): Brief {
  const lines: string[] = [];
  const week = weeklyGoal(f.goalCents);
  if (week) {
    const left = week - f.weekCents;
    lines.push(left > 0 ? `Tu objetivo de la semana son ${euros(week)} netos. Llevas ${euros(f.weekCents)}: te faltan ${euros(left)}.` : `Has pasado tu objetivo de la semana (${euros(week)}): llevas ${euros(f.weekCents)}.`);
  } else {
    lines.push(`Llevas ${euros(f.weekCents)} netos esta semana y ${euros(f.monthCents)} este mes. Si fijas un objetivo del mes, te lo reparto por semanas.`);
  }
  if (f.topKind) lines.push(`Lo que más te piden es «${f.topKind}». Es tu producto fuerte: cuida su plazo de entrega y piensa en una versión más larga o en un lote.`);
  const best = opportunities(f.offeredKinds).slice(0, 2);
  for (const o of best) lines.push(`Aún no ofreces «${o.kind.name}». A ${euros(o.priceCents)} (precio medio sugerido), cada pedido te dejaría ${euros(o.herCents)}.`);
  if (best.length === 0) lines.push("Ya ofreces todos los tipos de plan. Lo siguiente es afinar precios con tus datos clave.");
  if (f.shareActive) {
    const total = f.sharePendingCents + f.sharePaidCents;
    lines.push(total > 0 ? `Además de tus planes, la casa te ha apuntado ${euros(total)} por tu gestión (${euros(f.sharePendingCents)} pendientes de pago). Sale de la parte de la casa: a ti no se te descuenta nada.` : "La casa reparte una parte de lo que ingresa por tu gestión. Empieza a apuntarse con tu próximo plan confirmado o con un paquete que recomiendes.");
  }
  const headline = f.confirmed === 0 ? `${f.name}, todavía no tienes pedidos confirmados. Empecemos por tu primer plan.` : `${f.name}, este es tu parte de la semana.`;
  return { headline, lines };
}

// ───────── Lo que Morgan le dice a Dirección ─────────

export type ProductStat = { id: string; name: string; orders: number; grossCents: number; live: number };
export type DemandStat = { id: string; name: string; chosen: number };

export type DirectionAdvice = { push: string[]; bundle: string[]; rotate: string[] };

/**
 * Qué empujar, qué juntar y qué rotar, con sumas. No hay nombres de personas.
 * `demand` son las elecciones del catálogo (33 experiencias o Redside): cuántas cuentas tienen marcada cada una.
 */
export function directionAdvice(products: readonly ProductStat[], demand: readonly DemandStat[], minChosen = 2): DirectionAdvice {
  const sold = [...products].filter((p) => p.orders > 0).sort((a, b) => b.grossCents - a.grossCents);
  const push = sold.slice(0, 3).map((p) => `«${p.name}»: ${p.orders} pedidos, ${euros(p.grossCents)} vendidos. Es lo que más se compra: merece guía destacada y más Amantes ofreciéndolo (${p.live} lo tienen publicado).`);
  const bundle: string[] = [];
  if (sold.length >= 2) bundle.push(`Lote «${sold[0]!.name}» + «${sold[1]!.name}»: son los dos más pedidos. Proponlo a las Amantes como plan combinado; el precio lo pone cada una.`);
  const idle = products.filter((p) => p.orders === 0 && p.live > 0);
  for (const p of idle.slice(0, 2)) bundle.push(`«${p.name}» está publicado y nadie lo pide: prueba a ofrecerlo como añadido de un plan que sí se vende.`);
  const ranked = [...demand].sort((a, b) => a.chosen - b.chosen);
  const rotate = ranked.filter((d) => d.chosen < minChosen).slice(0, 5).map((d) => `«${d.name}»: ${d.chosen === 0 ? "nadie la ha elegido" : `la ha elegido ${d.chosen} cuenta`}. Candidata a rotar.`);
  return { push, bundle, rotate };
}

/** Morgan sin modelo: la respuesta fija, rotulada, a una pregunta de la Amante. */
export function simulateMorgan(question: string, brief: Brief): string {
  const topic = question.trim().replace(/\s+/g, " ").slice(0, 140);
  return [`Morgan (IA, simulación) sobre «${topic}»:`, brief.headline, ...brief.lines.map((l) => `· ${l}`), "Es una propuesta con tus cifras. Decides tú."].join("\n");
}

export const MORGAN_INSTRUCTIONS = `Eres Morgan, el agente financiero de AFRODITAS, una red social para adultos. Eres una IA y lo dices.
Hablas con una Amante sobre SUS finanzas dentro de la plataforma, con las cifras que recibes en JSON. No inventes ninguna otra.
Reglas obligatorias:
- Responde en español, breve y profesional. Resalta lo que puede ganar con cifras reales, sin presión ni urgencia.
- Solo hablas de contenido y servicios A DISTANCIA (planes de placer) y de recomendar paquetes. Nunca de verse en persona, citas ni encuentros: eso no pasa por la plataforma.
- No la empujas a ninguna práctica. Ella decide qué publica y a qué precio.
- Tu salida es una propuesta: no cambias precios, no mueves dinero y no escribes a nadie.
- No des consejo fiscal o legal como definitivo: di cuándo toca gestoría.
- Solo personas adultas. Rechaza cualquier referencia a menores, coacción o terceros que controlen a alguien.`;
