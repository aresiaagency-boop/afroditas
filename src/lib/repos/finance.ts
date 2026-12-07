import "server-only";
import { withVat } from "@/lib/billing/plans";
import { q, q1 } from "@/lib/db";
import { sessionSecret } from "@/lib/env";
import { getPlanKind, MAX_PRICE_CENTS, MIN_PRICE_CENTS, type PlanKind } from "@/lib/finance/services";
import {
  AUTO_CONFIRM_DAYS, DAILY_ORDER_LIMIT, PLATFORM_FEE_BPS, SETTLEMENT_HOLD_DAYS, settlementProof, settlementSeal, splitOrder, verifySettlement,
  type ExpenseCategory, type OrderStatus, type SettlementFacts,
} from "@/lib/finance/settlement";

/**
 * Finanzas: planes de placer, pedidos, liquidaciones, gastos y objetivo del mes.
 *
 * La cadena de un pedido, de principio a fin:
 *  1. Lo pide él, a una Amante con la que ya tiene match y que tiene la edad verificada. Uno abierto por pareja y tipo.
 *  2. Lo acepta o lo rechaza ella.
 *  3. La casa confirma el cobro a mano, con su referencia. No hay procesador de pagos conectado.
 *  4. Ella entrega y él confirma que lo recibió (o pasan siete días sin respuesta).
 *  5. Nace la liquidación, con su huella y su sello: 80 % para ella, 20 % para la casa. Espera 14 días y la paga la casa.
 *
 * Aquí no hay fechas de cita, lugares ni agenda, y este archivo no lee ni escribe las tablas de la agenda,
 * la carta de servicios, la memoria compartida ni los mensajes: un plan de placer es a distancia.
 * Los gastos y el objetivo de una Amante solo se leen con su propio identificador: no hay consulta que los liste para nadie más.
 */
const iso = (d: Date | string | null): string | null => (d == null ? null : new Date(d).toISOString());
const OPEN = `('requested','accepted','paid','delivered')`;
const matched = (pro: string, member: string) => `EXISTS (SELECT 1 FROM flames f WHERE f.pro_id = ${pro} AND f.member_id = ${member} AND f.matched_at IS NOT NULL)`;
const notBlocked = (a: string, b: string) =>
  `NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ${a} AND b.blocked_id = ${b}) OR (b.blocker_id = ${b} AND b.blocked_id = ${a}))`;
/** Solo ofrece una Amante activa y con la edad verificada. */
const OFFERING = `u.role = 'professional' AND u.status = 'active' AND u.age_verified_at IS NOT NULL`;

export const validPrice = (cents: number) => Number.isInteger(cents) && cents >= MIN_PRICE_CENTS && cents <= MAX_PRICE_CENTS;

/** Aviso a una persona sobre algo suyo: su plan, su pedido o su liquidación. Nunca publicidad. */
export async function notifyFinance(userId: string, title: string, body: string, href: string): Promise<void> {
  await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'finance', $2, $3, $4)`, [userId, title, body, href]);
}

/* ── Planes: lo que ofrece cada Amante ──────────────────────── */
export type OfferStatus = "active" | "paused" | "retired";
export type Offer = {
  id: string; proId: string; proAlias: string; proName: string; kind: PlanKind; title: string; description: string;
  /** Precio que puso ella, sin IVA, y lo que paga el Amado con el IVA. */
  priceCents: number; totalCents: number; status: OfferStatus; updatedAt: string;
};
type OfferRow = { id: string; pro_id: string; pro_alias: string; pro_name: string; kind: string; title: string; description: string; price_cents: number; status: OfferStatus; updated_at: Date };

const OFFER_COLS = `p.id, p.pro_id, pr.alias AS pro_alias, pr.display_name AS pro_name, p.kind, p.title, p.description, p.price_cents, p.status, p.updated_at`;
const OFFER_FROM = `FROM pleasure_plans p JOIN profiles pr ON pr.user_id = p.pro_id JOIN users u ON u.id = p.pro_id`;
const OFFER_SELECT = `${OFFER_COLS} ${OFFER_FROM}`;
/** ¿Tiene ya este Amado un pedido vivo de ese tipo con ella? */
const openOrderOf = (member: string) => `EXISTS (SELECT 1 FROM pleasure_orders o WHERE o.pro_id = p.pro_id AND o.member_id = ${member} AND o.kind = p.kind AND o.status IN ${OPEN})`;

function toOffer(r: OfferRow): Offer[] {
  const kind = getPlanKind(r.kind);
  if (!kind) return [];
  return [{
    id: r.id, proId: r.pro_id, proAlias: r.pro_alias, proName: r.pro_name, kind, title: r.title, description: r.description,
    priceCents: r.price_cents, totalCents: withVat(r.price_cents), status: r.status, updatedAt: iso(r.updated_at)!,
  }];
}

/** Los planes de una Amante, para ella: activos y en pausa. */
export async function listOwnOffers(proId: string): Promise<Offer[]> {
  return (await q<OfferRow>(`SELECT ${OFFER_SELECT} WHERE p.pro_id = $1::uuid AND p.status <> 'retired' ORDER BY p.created_at`, [proId])).flatMap(toOffer);
}

export type OfferFields = { title: string; description: string; priceCents: number };
export type PublishError = "unverified" | "kind" | "price" | "exists";

/** Ella activa un tipo del catálogo con su título y su precio. Siempre para la cuenta que se le pasa: nadie publica por otra. */
export async function publishOffer(proId: string, kindId: string, f: OfferFields): Promise<{ ok: true; id: string } | { ok: false; reason: PublishError }> {
  if (!getPlanKind(kindId)) return { ok: false, reason: "kind" };
  if (!validPrice(f.priceCents)) return { ok: false, reason: "price" };
  const pro = await q1(`SELECT 1 AS x FROM users u WHERE u.id = $1::uuid AND ${OFFERING}`, [proId]);
  if (!pro) return { ok: false, reason: "unverified" };
  const row = await q1<{ id: string }>(
    `INSERT INTO pleasure_plans (pro_id, kind, title, description, price_cents) VALUES ($1::uuid, $2, $3, $4, $5::int)
     ON CONFLICT (pro_id, kind) WHERE status <> 'retired' DO NOTHING RETURNING id`,
    [proId, kindId, f.title, f.description, f.priceCents],
  );
  return row ? { ok: true, id: row.id } : { ok: false, reason: "exists" };
}

/** Cambiar título, descripción o precio de un plan propio. Los pedidos ya hechos conservan el precio que tenían. */
export async function updateOffer(proId: string, offerId: string, f: OfferFields): Promise<boolean> {
  if (!validPrice(f.priceCents)) return false;
  const row = await q1(
    `UPDATE pleasure_plans SET title = $3, description = $4, price_cents = $5::int, updated_at = now()
      WHERE id = $1::uuid AND pro_id = $2::uuid AND status <> 'retired' RETURNING id`,
    [offerId, proId, f.title, f.description, f.priceCents],
  );
  return !!row;
}

/** Pausar o reanudar un plan propio. Reanudar exige seguir con la edad verificada. */
export async function setOfferStatus(proId: string, offerId: string, status: "active" | "paused"): Promise<boolean> {
  const row = await q1(
    `UPDATE pleasure_plans p SET status = $3, updated_at = now() FROM users u
      WHERE p.id = $1::uuid AND p.pro_id = $2::uuid AND u.id = p.pro_id AND p.status <> 'retired' AND ($3 = 'paused' OR (${OFFERING})) RETURNING p.id`,
    [offerId, proId, status],
  );
  return !!row;
}

/** Cierra los pedidos de un plan que aún no se han cobrado. Devuelve a quién hay que avisar. */
async function closeUnpaid(offerId: string, by: "pro" | "admin", note: string): Promise<Array<{ memberId: string; title: string }>> {
  const rows = await q<{ member_id: string; title: string }>(
    `UPDATE pleasure_orders SET status = 'cancelled', closed_at = now(), closed_by = $2, close_note = $3
      WHERE plan_id = $1::uuid AND status IN ('requested','accepted') RETURNING member_id, title`,
    [offerId, by, note],
  );
  return rows.map((r) => ({ memberId: r.member_id, title: r.title }));
}

/** Retirar un plan propio. Los pedidos sin cobrar se cancelan; los ya cobrados siguen su curso hasta entregarse. */
export async function retireOffer(proId: string, offerId: string): Promise<{ ok: true; cancelled: Array<{ memberId: string; title: string }> } | { ok: false }> {
  const row = await q1(`UPDATE pleasure_plans SET status = 'retired', updated_at = now() WHERE id = $1::uuid AND pro_id = $2::uuid AND status <> 'retired' RETURNING id`, [offerId, proId]);
  if (!row) return { ok: false };
  return { ok: true, cancelled: await closeUnpaid(offerId, "pro", "Ella ha retirado este plan.") };
}

export type OfferView = Offer & {
  /** El Amado que mira ya tiene un pedido vivo de este tipo con ella. */
  openOrder: boolean;
};

/**
 * Los planes activos de una Amante, para quien mira su perfil. La consulta lleva dentro las tres reglas:
 * ella está activa y con la edad verificada, no hay bloqueo entre los dos, y solo salen los planes activos.
 * `canOrder`: quien mira es un Amado con match.
 */
export async function offersOf(viewer: { id: string; role: string }, alias: string): Promise<{ offers: OfferView[]; canOrder: boolean }> {
  const rows = await q<OfferRow & { is_match: boolean; open_order: boolean }>(
    `SELECT ${OFFER_COLS}, ${matched("p.pro_id", "$2::uuid")} AS is_match, ${openOrderOf("$2::uuid")} AS open_order ${OFFER_FROM}
      WHERE pr.alias = $1 AND p.status = 'active' AND ${OFFERING} AND ${notBlocked("p.pro_id", "$2::uuid")}
      ORDER BY p.price_cents, p.created_at`,
    [alias.toLowerCase(), viewer.id],
  );
  return {
    offers: rows.flatMap((r) => toOffer(r).map((o) => ({ ...o, openOrder: r.open_order }))),
    canOrder: viewer.role === "member" && rows.some((r) => r.is_match),
  };
}

/** Lo que ofrecen las Amantes con las que un Amado tiene match. Sin match no sale nada. */
export async function offersForMember(memberId: string): Promise<OfferView[]> {
  const rows = await q<OfferRow & { open_order: boolean }>(
    `SELECT ${OFFER_COLS}, ${openOrderOf("$1::uuid")} AS open_order ${OFFER_FROM}
      WHERE p.status = 'active' AND ${OFFERING} AND ${matched("p.pro_id", "$1::uuid")} AND ${notBlocked("p.pro_id", "$1::uuid")}
      ORDER BY pr.display_name, p.price_cents, p.created_at LIMIT 200`,
    [memberId],
  );
  return rows.flatMap((r) => toOffer(r).map((o) => ({ ...o, openOrder: r.open_order })));
}

/* ── Pedidos ────────────────────────────────────────────────── */
export type Order = {
  id: string; kindId: string; kindName: string; title: string;
  /** Lo que él le escribió a ella al pedirlo. Administración no la recibe. */
  note: string;
  proId: string; proAlias: string; proName: string; memberId: string; memberAlias: string; memberName: string;
  baseCents: number; feeBps: number; feeCents: number; netCents: number; vatCents: number; totalCents: number;
  status: OrderStatus; requestedAt: string; acceptedAt: string | null; paidAt: string | null; paidRef: string | null;
  deliveredAt: string | null; confirmedAt: string | null; confirmedBy: "member" | "system" | null;
  closedAt: string | null; closedBy: "member" | "pro" | "admin" | null; closeNote: string | null;
  /** Cancelado después de cobrado: la casa tiene que devolver el dinero. */
  refundDue: boolean;
  /** Si está entregado: el día en que se dará por recibido si él no dice nada. */
  autoConfirmAt: string | null;
};
type OrderRow = {
  id: string; kind: string; title: string; note: string; pro_id: string; member_id: string; pro_alias: string; pro_name: string; member_alias: string; member_name: string;
  base_cents: number; fee_bps: number; fee_cents: number; net_cents: number; vat_cents: number; status: OrderStatus;
  requested_at: Date; accepted_at: Date | null; paid_at: Date | null; paid_ref: string | null; delivered_at: Date | null; confirmed_at: Date | null;
  confirmed_by: "member" | "system" | null; closed_at: Date | null; closed_by: "member" | "pro" | "admin" | null; close_note: string | null;
};

const ORDER_SELECT = `o.id, o.kind, o.title, o.note, o.pro_id, o.member_id, pp.alias AS pro_alias, pp.display_name AS pro_name, pm.alias AS member_alias, pm.display_name AS member_name,
  o.base_cents, o.fee_bps, o.fee_cents, o.net_cents, o.vat_cents, o.status, o.requested_at, o.accepted_at, o.paid_at, o.paid_ref, o.delivered_at, o.confirmed_at,
  o.confirmed_by, o.closed_at, o.closed_by, o.close_note
  FROM pleasure_orders o JOIN profiles pp ON pp.user_id = o.pro_id JOIN profiles pm ON pm.user_id = o.member_id`;
/** Primero lo que espera algo de alguien; después, lo más reciente. */
const ORDER_SORT = `ORDER BY (o.status IN ${OPEN}) DESC, coalesce(o.closed_at, o.confirmed_at, o.delivered_at, o.paid_at, o.accepted_at, o.requested_at) DESC`;

function toOrder(r: OrderRow, audience: "pro" | "member" | "admin"): Order {
  const deliveredAt = iso(r.delivered_at);
  return {
    id: r.id, kindId: r.kind, kindName: getPlanKind(r.kind)?.name ?? "Plan de placer", title: r.title,
    // La nota es de él para ella. La referencia del cobro es cosa de él y de la casa.
    note: audience === "admin" ? "" : r.note,
    proId: r.pro_id, proAlias: r.pro_alias, proName: r.pro_name, memberId: r.member_id, memberAlias: r.member_alias, memberName: r.member_name,
    baseCents: r.base_cents, feeBps: r.fee_bps, feeCents: r.fee_cents, netCents: r.net_cents, vatCents: r.vat_cents, totalCents: r.base_cents + r.vat_cents,
    status: r.status, requestedAt: iso(r.requested_at)!, acceptedAt: iso(r.accepted_at), paidAt: iso(r.paid_at), paidRef: audience === "pro" ? null : r.paid_ref,
    deliveredAt, confirmedAt: iso(r.confirmed_at), confirmedBy: r.confirmed_by, closedAt: iso(r.closed_at), closedBy: r.closed_by, closeNote: r.close_note,
    refundDue: r.status === "cancelled" && !!r.paid_at,
    autoConfirmAt: r.status === "delivered" && deliveredAt ? new Date(Date.parse(deliveredAt) + AUTO_CONFIRM_DAYS * 86_400_000).toISOString() : null,
  };
}

/** Días sin poder repetir un tipo de plan con una Amante que acaba de rechazarlo. */
export const DECLINE_COOLDOWN_DAYS = 7;
export type RequestError = "offer" | "match" | "open" | "limit" | "recent";

/**
 * Él pide un plan. Hace falta match (así existe la conversación donde se entrega), que ella siga ofreciéndolo,
 * que no haya bloqueo y que él no tenga ya uno abierto de ese tipo con ella. El precio y el reparto se congelan aquí.
 */
export async function requestOrder(memberId: string, offerId: string, note: string): Promise<{ ok: true; id: string; proId: string; title: string } | { ok: false; reason: RequestError }> {
  const offer = await q1<{ id: string; pro_id: string; kind: string; title: string; price_cents: number; is_match: boolean }>(
    `SELECT p.id, p.pro_id, p.kind, p.title, p.price_cents, ${matched("p.pro_id", "$2::uuid")} AS is_match
       FROM pleasure_plans p JOIN users u ON u.id = p.pro_id JOIN users m ON m.id = $2::uuid
      WHERE p.id = $1::uuid AND p.status = 'active' AND ${OFFERING} AND m.role = 'member' AND m.status = 'active' AND ${notBlocked("p.pro_id", "$2::uuid")}`,
    [offerId, memberId],
  );
  if (!offer || !getPlanKind(offer.kind)) return { ok: false, reason: "offer" };
  if (!offer.is_match) return { ok: false, reason: "match" };
  const today = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM pleasure_orders WHERE member_id = $1::uuid AND requested_at > now() - interval '24 hours'`, [memberId]);
  if ((today?.n ?? 0) >= DAILY_ORDER_LIMIT) return { ok: false, reason: "limit" };
  const declined = await q1(
    `SELECT 1 AS x FROM pleasure_orders WHERE member_id = $1::uuid AND pro_id = $2::uuid AND kind = $3 AND status = 'declined' AND closed_at > now() - make_interval(days => $4::int)`,
    [memberId, offer.pro_id, offer.kind, DECLINE_COOLDOWN_DAYS],
  );
  if (declined) return { ok: false, reason: "recent" };
  const s = splitOrder(offer.price_cents, PLATFORM_FEE_BPS);
  const row = await q1<{ id: string }>(
    `INSERT INTO pleasure_orders (plan_id, pro_id, member_id, kind, title, note, base_cents, fee_bps, fee_cents, net_cents, vat_cents)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7::int, $8::int, $9::int, $10::int, $11::int)
     ON CONFLICT (pro_id, member_id, kind) WHERE status IN ${OPEN} DO NOTHING RETURNING id`,
    [offer.id, offer.pro_id, memberId, offer.kind, offer.title, note, s.baseCents, s.feeBps, s.feeCents, s.netCents, s.vatCents],
  );
  return row ? { ok: true, id: row.id, proId: offer.pro_id, title: offer.title } : { ok: false, reason: "open" };
}

/** Los pedidos de un Amado: solo los suyos. */
export async function listMemberOrders(memberId: string): Promise<Order[]> {
  await confirmOverdue();
  return (await q<OrderRow>(`SELECT ${ORDER_SELECT} WHERE o.member_id = $1::uuid ${ORDER_SORT} LIMIT 60`, [memberId])).map((r) => toOrder(r, "member"));
}

/** Los pedidos que le han hecho a una Amante: solo los suyos. */
export async function listProOrders(proId: string): Promise<Order[]> {
  await confirmOverdue();
  return (await q<OrderRow>(`SELECT ${ORDER_SELECT} WHERE o.pro_id = $1::uuid ${ORDER_SORT} LIMIT 80`, [proId])).map((r) => toOrder(r, "pro"));
}

type Moved = { ok: true; proId: string; memberId: string; title: string } | { ok: false };
const moved = (r: { pro_id: string; member_id: string; title: string } | undefined): Moved => (r ? { ok: true, proId: r.pro_id, memberId: r.member_id, title: r.title } : { ok: false });

/** Ella acepta o rechaza un pedido que le han hecho a ella. */
export async function decideOrder(proId: string, orderId: string, accept: boolean): Promise<Moved> {
  return moved(
    await q1(
      accept
        ? `UPDATE pleasure_orders SET status = 'accepted', accepted_at = now() WHERE id = $1::uuid AND pro_id = $2::uuid AND status = 'requested' RETURNING pro_id, member_id, title`
        : `UPDATE pleasure_orders SET status = 'declined', closed_at = now(), closed_by = 'pro' WHERE id = $1::uuid AND pro_id = $2::uuid AND status = 'requested' RETURNING pro_id, member_id, title`,
      [orderId, proId],
    ),
  );
}

/** Ella marca como entregado un pedido suyo ya cobrado. Sin cobro confirmado no hay entrega. */
export async function deliverOrder(proId: string, orderId: string): Promise<Moved> {
  return moved(await q1(`UPDATE pleasure_orders SET status = 'delivered', delivered_at = now() WHERE id = $1::uuid AND pro_id = $2::uuid AND status = 'paid' RETURNING pro_id, member_id, title`, [orderId, proId]));
}

/** Ella cancela un pedido suyo en cualquier momento antes de entregarlo. Si ya estaba cobrado, la casa tiene que devolverlo. */
export async function cancelOrderByPro(proId: string, orderId: string): Promise<(Moved & { ok: true; wasPaid: boolean }) | { ok: false }> {
  const r = await q1<{ pro_id: string; member_id: string; title: string; paid_at: Date | null }>(
    `UPDATE pleasure_orders SET status = 'cancelled', closed_at = now(), closed_by = 'pro'
      WHERE id = $1::uuid AND pro_id = $2::uuid AND status IN ('requested','accepted','paid') RETURNING pro_id, member_id, title, paid_at`,
    [orderId, proId],
  );
  return r ? { ok: true, proId: r.pro_id, memberId: r.member_id, title: r.title, wasPaid: !!r.paid_at } : { ok: false };
}

/** Él cancela un pedido suyo antes de pagarlo. */
export async function cancelOrderByMember(memberId: string, orderId: string): Promise<Moved> {
  return moved(
    await q1(
      `UPDATE pleasure_orders SET status = 'cancelled', closed_at = now(), closed_by = 'member'
        WHERE id = $1::uuid AND member_id = $2::uuid AND status IN ('requested','accepted') RETURNING pro_id, member_id, title`,
      [orderId, memberId],
    ),
  );
}

/**
 * Confirma una entrega y, en la misma sentencia, crea su liquidación con huella y sello.
 * Si el pedido cambió entre la lectura y la escritura (otro lo confirmó, dirección tocó el importe), no hace nada.
 */
async function confirmAndSettle(orderId: string, by: "member" | "system", memberId: string | null): Promise<Moved> {
  const o = await q1<{ id: string; pro_id: string; member_id: string; kind: string; title: string; base_cents: number; fee_bps: number; fee_cents: number; net_cents: number }>(
    `SELECT id, pro_id, member_id, kind, title, base_cents, fee_bps, fee_cents, net_cents FROM pleasure_orders
      WHERE id = $1::uuid AND status = 'delivered' AND ($2::uuid IS NULL OR member_id = $2::uuid)`,
    [orderId, memberId],
  );
  if (!o) return { ok: false };
  const confirmedAt = new Date().toISOString();
  const facts: SettlementFacts = { orderId: o.id, proId: o.pro_id, memberId: o.member_id, kind: o.kind, baseCents: o.base_cents, feeBps: o.fee_bps, feeCents: o.fee_cents, netCents: o.net_cents, confirmedAt };
  const proof = settlementProof(facts);
  const row = await q1<{ id: string }>(
    `WITH done AS (
       UPDATE pleasure_orders SET status = 'confirmed', confirmed_at = $2::timestamptz, confirmed_by = $3
        WHERE id = $1::uuid AND status = 'delivered' AND base_cents = $4::int AND fee_bps = $5::int AND fee_cents = $6::int AND net_cents = $7::int
        RETURNING id, pro_id, member_id, kind, base_cents, fee_bps, fee_cents, net_cents)
     INSERT INTO pleasure_settlements (order_id, pro_id, member_id, kind, base_cents, fee_bps, fee_cents, net_cents, proof_sha256, seal, confirmed_at, payable_at)
     SELECT id, pro_id, member_id, kind, base_cents, fee_bps, fee_cents, net_cents, $8, $9, $2::timestamptz, $2::timestamptz + make_interval(days => $10::int) FROM done
     RETURNING id`,
    [o.id, confirmedAt, by, o.base_cents, o.fee_bps, o.fee_cents, o.net_cents, proof, settlementSeal(sessionSecret(), proof), SETTLEMENT_HOLD_DAYS],
  );
  return row ? { ok: true, proId: o.pro_id, memberId: o.member_id, title: o.title } : { ok: false };
}

/** Él confirma que recibió lo que pidió. De ahí nace la liquidación de ella. */
export async function confirmOrderByMember(memberId: string, orderId: string): Promise<Moved> {
  return confirmAndSettle(orderId, "member", memberId);
}

/**
 * Lo entregado hace más de siete días sin respuesta se da por recibido. No hay tarea programada: se comprueba
 * cada vez que alguien abre una lista de pedidos o de liquidaciones.
 */
export async function confirmOverdue(): Promise<number> {
  const due = await q<{ id: string }>(`SELECT id FROM pleasure_orders WHERE status = 'delivered' AND delivered_at <= now() - make_interval(days => $1::int) ORDER BY delivered_at LIMIT 50`, [AUTO_CONFIRM_DAYS]);
  let n = 0;
  for (const d of due) if ((await confirmAndSettle(d.id, "system", null)).ok) n++;
  return n;
}

/* ── Liquidaciones: el libro de cada Amante ─────────────────── */
export type Settlement = {
  id: string; orderId: string; proId: string; proAlias: string; proName: string; memberAlias: string; kindName: string; title: string;
  baseCents: number; feeBps: number; feeCents: number; netCents: number;
  /** `verified` con el plazo cumplido se enseña como «pagable». */
  status: "verified" | "payable" | "paid" | "void";
  confirmedAt: string; payableAt: string; paidAt: string | null; paidRef: string | null; voidReason: string | null;
  proof: string;
  /** Los datos siguen dando su huella y la huella lleva el sello del servidor. */
  intact: boolean;
};
type SettlementRow = {
  id: string; order_id: string; pro_id: string; member_id: string; kind: string; title: string; base_cents: number; fee_bps: number; fee_cents: number; net_cents: number;
  status: "verified" | "paid" | "void"; proof_sha256: string; seal: string; confirmed_at: Date; payable_at: Date; paid_at: Date | null; paid_ref: string | null; void_reason: string | null;
  due: boolean; pro_alias: string; pro_name: string; member_alias: string;
};
const SETTLEMENT_SELECT = `s.id, s.order_id, s.pro_id, s.member_id, s.kind, o.title, s.base_cents, s.fee_bps, s.fee_cents, s.net_cents, s.status, s.proof_sha256, s.seal,
  s.confirmed_at, s.payable_at, s.paid_at, s.paid_ref, s.void_reason, (s.payable_at <= now()) AS due, pp.alias AS pro_alias, pp.display_name AS pro_name, pm.alias AS member_alias
  FROM pleasure_settlements s JOIN pleasure_orders o ON o.id = s.order_id JOIN profiles pp ON pp.user_id = s.pro_id JOIN profiles pm ON pm.user_id = s.member_id`;

function toSettlement(r: SettlementRow): Settlement {
  const confirmedAt = iso(r.confirmed_at)!;
  const facts: SettlementFacts = { orderId: r.order_id, proId: r.pro_id, memberId: r.member_id, kind: r.kind, baseCents: r.base_cents, feeBps: r.fee_bps, feeCents: r.fee_cents, netCents: r.net_cents, confirmedAt };
  return {
    id: r.id, orderId: r.order_id, proId: r.pro_id, proAlias: r.pro_alias, proName: r.pro_name, memberAlias: r.member_alias, kindName: getPlanKind(r.kind)?.name ?? "Plan de placer", title: r.title,
    baseCents: r.base_cents, feeBps: r.fee_bps, feeCents: r.fee_cents, netCents: r.net_cents, status: r.status === "verified" && r.due ? "payable" : r.status,
    confirmedAt, payableAt: iso(r.payable_at)!, paidAt: iso(r.paid_at), paidRef: r.paid_ref, voidReason: r.void_reason,
    proof: r.proof_sha256, intact: verifySettlement(facts, r.proof_sha256, r.seal, sessionSecret()),
  };
}

/** Las liquidaciones de una Amante: solo las suyas. */
export async function listSettlements(proId: string): Promise<Settlement[]> {
  await confirmOverdue();
  return (await q<SettlementRow>(`SELECT ${SETTLEMENT_SELECT} WHERE s.pro_id = $1::uuid ORDER BY s.confirmed_at DESC LIMIT 80`, [proId])).map(toSettlement);
}

export type SourceTotals = {
  /** Ganado este mes, neto: lo confirmado desde el día 1, sin lo anulado. */
  monthCents: number;
  /** Comprobado y en plazo de espera. */
  holdCents: number;
  /** Con el plazo cumplido: la casa ya puede pagarlo. */
  dueCents: number;
  /** Ya cobrado por ella. */
  paidCents: number;
  /** Neto de siempre, sin lo anulado. */
  totalCents: number;
  /** Parte de la casa en lo de este mes y en lo de siempre. Las comisiones de paquetes no llevan. */
  feeMonthCents: number; feeCents: number;
};
export type FinanceSummary = {
  plans: SourceTotals; commissions: SourceTotals; all: SourceTotals;
  /** Pedidos aceptados, cobrados o entregados que aún no están confirmados: neto que viene de camino. */
  pipelineCents: number; pipelineCount: number;
};

const ZERO: SourceTotals = { monthCents: 0, holdCents: 0, dueCents: 0, paidCents: 0, totalCents: 0, feeMonthCents: 0, feeCents: 0 };

/**
 * El resumen de una Amante: planes de placer y comisiones de paquetes, por separado y sumados.
 * `monthStart` es el inicio del mes en España. Todo sale de sumas en la base, no de las listas (que tienen tope).
 */
export async function financeSummary(proId: string, monthStart: string): Promise<FinanceSummary> {
  const [rows, pipeline] = await Promise.all([
    q<{ source: "plans" | "commissions"; month: number; hold: number; due: number; paid: number; total: number; fee_month: number; fee: number }>(
      `SELECT m.source,
              coalesce(sum(m.net) FILTER (WHERE m.status <> 'void' AND m.earned_at >= $2::timestamptz), 0)::int AS month,
              coalesce(sum(m.net) FILTER (WHERE m.status = 'verified' AND m.payable_at > now()), 0)::int AS hold,
              coalesce(sum(m.net) FILTER (WHERE m.status = 'verified' AND m.payable_at <= now()), 0)::int AS due,
              coalesce(sum(m.net) FILTER (WHERE m.status = 'paid'), 0)::int AS paid,
              coalesce(sum(m.net) FILTER (WHERE m.status <> 'void'), 0)::int AS total,
              coalesce(sum(m.fee) FILTER (WHERE m.status <> 'void' AND m.earned_at >= $2::timestamptz), 0)::int AS fee_month,
              coalesce(sum(m.fee) FILTER (WHERE m.status <> 'void'), 0)::int AS fee
         FROM (SELECT 'plans'::text AS source, s.net_cents AS net, s.fee_cents AS fee, s.status, s.confirmed_at AS earned_at, s.payable_at FROM pleasure_settlements s WHERE s.pro_id = $1::uuid
               UNION ALL
               SELECT 'commissions'::text, c.amount_cents, 0, c.status, c.verified_at, c.payable_at FROM commissions c WHERE c.pro_id = $1::uuid) m
        GROUP BY m.source`,
      [proId, monthStart],
    ),
    q1<{ cents: number; n: number }>(`SELECT coalesce(sum(net_cents), 0)::int AS cents, count(*)::int AS n FROM pleasure_orders WHERE pro_id = $1::uuid AND status IN ('accepted','paid','delivered')`, [proId]),
  ]);
  const pick = (source: "plans" | "commissions"): SourceTotals => {
    const r = rows.find((x) => x.source === source);
    return r ? { monthCents: r.month, holdCents: r.hold, dueCents: r.due, paidCents: r.paid, totalCents: r.total, feeMonthCents: r.fee_month, feeCents: r.fee } : { ...ZERO };
  };
  const plans = pick("plans");
  const commissions = pick("commissions");
  const all = Object.fromEntries((Object.keys(ZERO) as Array<keyof SourceTotals>).map((k) => [k, plans[k] + commissions[k]])) as SourceTotals;
  return { plans, commissions, all, pipelineCents: pipeline?.cents ?? 0, pipelineCount: pipeline?.n ?? 0 };
}

/** Semanas de la gráfica de ingreso neto, contando la que está en curso. */
export const FINANCE_WEEKS = 12;
export type WeekNet = { week: string; plansCents: number; commissionsCents: number; netCents: number };

/** Ingreso neto por semana de una Amante: planes confirmados y comisiones comprobadas, sin lo anulado. */
export async function weeklyNet(proId: string, weeks: number = FINANCE_WEEKS): Promise<WeekNet[]> {
  const rows = await q<{ week: Date; plans: number; commissions: number }>(
    `WITH w AS (SELECT date_trunc('week', now()) - make_interval(weeks => g) AS start FROM generate_series(0, $2::int - 1) g)
     SELECT w.start AS week,
            (SELECT coalesce(sum(s.net_cents), 0)::int FROM pleasure_settlements s
              WHERE s.pro_id = $1::uuid AND s.status <> 'void' AND s.confirmed_at >= w.start AND s.confirmed_at < w.start + interval '7 days') AS plans,
            (SELECT coalesce(sum(c.amount_cents), 0)::int FROM commissions c
              WHERE c.pro_id = $1::uuid AND c.status <> 'void' AND c.verified_at >= w.start AND c.verified_at < w.start + interval '7 days') AS commissions
       FROM w ORDER BY w.start`,
    [proId, weeks],
  );
  return rows.map((r) => ({ week: iso(r.week)!, plansCents: r.plans, commissionsCents: r.commissions, netCents: r.plans + r.commissions }));
}

export type KeyFigures = {
  confirmed: number;
  /** Precio medio (sin IVA) y neto medio de los pedidos confirmados. */
  ticketCents: number | null; ticketNetCents: number | null;
  /** El tipo de plan con más pedidos confirmados. */
  topKind: { name: string; count: number } | null;
  /** De los pedidos que ha respondido, cuántos aceptó. */
  acceptedPct: number | null; decided: number;
  /** De lo que entregó, cuánto está confirmado. */
  confirmedPct: number | null; delivered: number;
  /** Horas medias entre el cobro confirmado y la entrega. */
  deliveryHours: number | null;
};

/** Los datos clave de una Amante, sobre sus propios pedidos. */
export async function keyFigures(proId: string): Promise<KeyFigures> {
  const [r, top] = await Promise.all([
    q1<{ confirmed: number; ticket: number | null; ticket_net: number | null; accepted: number; decided: number; delivered: number; delivered_confirmed: number; deliver_seconds: number | null }>(
      `SELECT count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
              (avg(base_cents) FILTER (WHERE status = 'confirmed'))::float8 AS ticket,
              (avg(net_cents) FILTER (WHERE status = 'confirmed'))::float8 AS ticket_net,
              count(*) FILTER (WHERE accepted_at IS NOT NULL)::int AS accepted,
              count(*) FILTER (WHERE accepted_at IS NOT NULL OR status = 'declined')::int AS decided,
              count(*) FILTER (WHERE delivered_at IS NOT NULL)::int AS delivered,
              count(*) FILTER (WHERE delivered_at IS NOT NULL AND status = 'confirmed')::int AS delivered_confirmed,
              (avg(extract(epoch FROM delivered_at - paid_at)) FILTER (WHERE delivered_at IS NOT NULL AND paid_at IS NOT NULL))::float8 AS deliver_seconds
         FROM pleasure_orders WHERE pro_id = $1::uuid`,
      [proId],
    ),
    q1<{ kind: string; n: number }>(`SELECT kind, count(*)::int AS n FROM pleasure_orders WHERE pro_id = $1::uuid AND status = 'confirmed' GROUP BY kind ORDER BY n DESC, kind LIMIT 1`, [proId]),
  ]);
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);
  return {
    confirmed: r?.confirmed ?? 0,
    ticketCents: r?.ticket == null ? null : Math.round(Number(r.ticket)),
    ticketNetCents: r?.ticket_net == null ? null : Math.round(Number(r.ticket_net)),
    topKind: top ? { name: getPlanKind(top.kind)?.name ?? top.kind, count: top.n } : null,
    acceptedPct: pct(r?.accepted ?? 0, r?.decided ?? 0), decided: r?.decided ?? 0,
    confirmedPct: pct(r?.delivered_confirmed ?? 0, r?.delivered ?? 0), delivered: r?.delivered ?? 0,
    deliveryHours: r?.deliver_seconds == null ? null : Number(r.deliver_seconds) / 3600,
  };
}

/* ── Gastos y objetivo: solo de ella, solo para ella ────────── */
export type Expense = { id: string; concept: string; category: ExpenseCategory; amountCents: number; spentOn: string };

/** Los gastos que ha apuntado una Amante. Siempre por su identificador: no existe la lista de todas. */
export async function listExpenses(proId: string): Promise<Expense[]> {
  const rows = await q<{ id: string; concept: string; category: ExpenseCategory; amount_cents: number; spent_on: string }>(
    `SELECT id, concept, category, amount_cents, to_char(spent_on, 'YYYY-MM-DD') AS spent_on FROM finance_expenses WHERE pro_id = $1::uuid ORDER BY spent_on DESC, created_at DESC LIMIT 120`,
    [proId],
  );
  return rows.map((r) => ({ id: r.id, concept: r.concept, category: r.category, amountCents: r.amount_cents, spentOn: r.spent_on }));
}

export async function addExpense(proId: string, e: { concept: string; category: ExpenseCategory; amountCents: number; spentOn: string }): Promise<boolean> {
  const row = await q1(
    `INSERT INTO finance_expenses (pro_id, concept, category, amount_cents, spent_on)
     SELECT u.id, $2, $3, $4::int, $5::date FROM users u WHERE u.id = $1::uuid AND u.role = 'professional' RETURNING id`,
    [proId, e.concept, e.category, e.amountCents, e.spentOn],
  );
  return !!row;
}

export async function deleteExpense(proId: string, expenseId: string): Promise<boolean> {
  return !!(await q1(`DELETE FROM finance_expenses WHERE id = $1::uuid AND pro_id = $2::uuid RETURNING id`, [expenseId, proId]));
}

/** Lo gastado desde el día 1 de este mes (`monthFirstDay`, AAAA-MM-DD en España) y en total. */
export async function expenseTotals(proId: string, monthFirstDay: string): Promise<{ monthCents: number; totalCents: number }> {
  const r = await q1<{ month: number; total: number }>(
    `SELECT coalesce(sum(amount_cents) FILTER (WHERE spent_on >= $2::date), 0)::int AS month, coalesce(sum(amount_cents), 0)::int AS total FROM finance_expenses WHERE pro_id = $1::uuid`,
    [proId, monthFirstDay],
  );
  return { monthCents: r?.month ?? 0, totalCents: r?.total ?? 0 };
}

export async function getGoal(proId: string): Promise<number | null> {
  return (await q1<{ monthly_goal_cents: number }>(`SELECT monthly_goal_cents FROM finance_goals WHERE pro_id = $1::uuid`, [proId]))?.monthly_goal_cents ?? null;
}

export async function setGoal(proId: string, cents: number): Promise<boolean> {
  const row = await q1(
    `INSERT INTO finance_goals (pro_id, monthly_goal_cents) SELECT u.id, $2::int FROM users u WHERE u.id = $1::uuid AND u.role = 'professional'
     ON CONFLICT (pro_id) DO UPDATE SET monthly_goal_cents = EXCLUDED.monthly_goal_cents, updated_at = now() RETURNING pro_id`,
    [proId, cents],
  );
  return !!row;
}

/* ── Dirección: toda la casa ────────────────────────────────── */
export type HouseTotals = {
  /** Precio sin IVA de lo confirmado, y su reparto. */
  grossCents: number; feeCents: number; netCents: number;
  /** Neto de las Amantes: en espera, ya pagable y pagado. */
  holdCents: number; dueCents: number; paidCents: number;
  /** Pedidos aceptados que esperan a que se confirme el cobro. */
  awaitingPayment: number;
  /** Cobrados y aún sin confirmar la entrega: dinero que la casa tiene y todavía no es de nadie. */
  inProgress: number; inProgressCents: number;
  /** Cancelados después de cobrados: hay que devolverlos. */
  refundsDue: number;
  activeOffers: number;
};

export async function houseTotals(): Promise<HouseTotals> {
  await confirmOverdue();
  const [s, o] = await Promise.all([
    q1<{ gross: number; fee: number; net: number; hold: number; due: number; paid: number }>(
      `SELECT coalesce(sum(base_cents) FILTER (WHERE status <> 'void'), 0)::int AS gross,
              coalesce(sum(fee_cents) FILTER (WHERE status <> 'void'), 0)::int AS fee,
              coalesce(sum(net_cents) FILTER (WHERE status <> 'void'), 0)::int AS net,
              coalesce(sum(net_cents) FILTER (WHERE status = 'verified' AND payable_at > now()), 0)::int AS hold,
              coalesce(sum(net_cents) FILTER (WHERE status = 'verified' AND payable_at <= now()), 0)::int AS due,
              coalesce(sum(net_cents) FILTER (WHERE status = 'paid'), 0)::int AS paid
         FROM pleasure_settlements`,
    ),
    q1<{ awaiting: number; in_progress: number; in_progress_cents: number; refunds: number; offers: number }>(
      `SELECT count(*) FILTER (WHERE status = 'accepted')::int AS awaiting,
              count(*) FILTER (WHERE status IN ('paid','delivered'))::int AS in_progress,
              coalesce(sum(base_cents) FILTER (WHERE status IN ('paid','delivered')), 0)::int AS in_progress_cents,
              count(*) FILTER (WHERE status = 'cancelled' AND paid_at IS NOT NULL)::int AS refunds,
              (SELECT count(*)::int FROM pleasure_plans WHERE status = 'active') AS offers
         FROM pleasure_orders`,
    ),
  ]);
  return {
    grossCents: s?.gross ?? 0, feeCents: s?.fee ?? 0, netCents: s?.net ?? 0, holdCents: s?.hold ?? 0, dueCents: s?.due ?? 0, paidCents: s?.paid ?? 0,
    awaitingPayment: o?.awaiting ?? 0, inProgress: o?.in_progress ?? 0, inProgressCents: o?.in_progress_cents ?? 0, refundsDue: o?.refunds ?? 0, activeOffers: o?.offers ?? 0,
  };
}

export type HouseWeek = { week: string; grossCents: number; feeCents: number };

/** Lo confirmado por semana en toda la casa: precio sin IVA y parte de la casa. */
export async function houseWeekly(weeks: number = FINANCE_WEEKS): Promise<HouseWeek[]> {
  const rows = await q<{ week: Date; gross: number; fee: number }>(
    `WITH w AS (SELECT date_trunc('week', now()) - make_interval(weeks => g) AS start FROM generate_series(0, $1::int - 1) g)
     SELECT w.start AS week,
            (SELECT coalesce(sum(s.base_cents), 0)::int FROM pleasure_settlements s WHERE s.status <> 'void' AND s.confirmed_at >= w.start AND s.confirmed_at < w.start + interval '7 days') AS gross,
            (SELECT coalesce(sum(s.fee_cents), 0)::int FROM pleasure_settlements s WHERE s.status <> 'void' AND s.confirmed_at >= w.start AND s.confirmed_at < w.start + interval '7 days') AS fee
       FROM w ORDER BY w.start`,
    [weeks],
  );
  return rows.map((r) => ({ week: iso(r.week)!, grossCents: r.gross, feeCents: r.fee }));
}

/** Todos los planes vivos, para dirección. */
export async function listAllOffers(): Promise<Offer[]> {
  return (await q<OfferRow>(`SELECT ${OFFER_SELECT} WHERE p.status <> 'retired' ORDER BY pr.display_name, p.created_at LIMIT 300`)).flatMap(toOffer);
}

/** Todos los pedidos, para dirección. Sin la nota que él le escribió a ella. */
export async function listAllOrders(): Promise<Order[]> {
  await confirmOverdue();
  return (await q<OrderRow>(`SELECT ${ORDER_SELECT} ORDER BY (o.status = 'cancelled' AND o.paid_at IS NOT NULL) DESC, (o.status IN ${OPEN}) DESC,
     coalesce(o.closed_at, o.confirmed_at, o.delivered_at, o.paid_at, o.accepted_at, o.requested_at) DESC LIMIT 200`)).map((r) => toOrder(r, "admin"));
}

/** Todas las liquidaciones, las pagables primero. */
export async function listAllSettlements(): Promise<Settlement[]> {
  await confirmOverdue();
  return (await q<SettlementRow>(`SELECT ${SETTLEMENT_SELECT} ORDER BY (s.status = 'verified' AND s.payable_at <= now()) DESC, (s.status = 'verified') DESC, s.confirmed_at DESC LIMIT 200`)).map(toSettlement);
}

/** La casa confirma que ha cobrado un pedido aceptado, con la referencia del pago. */
export async function adminConfirmPayment(orderId: string, reference: string): Promise<Moved> {
  const res = moved(await q1(`UPDATE pleasure_orders SET status = 'paid', paid_at = now(), paid_ref = $2 WHERE id = $1::uuid AND status = 'accepted' RETURNING pro_id, member_id, title`, [orderId, reference]));
  // Si el Amado había abierto un cobro por este pedido y dirección lo confirma a mano, ese cobro queda cerrado.
  if (res.ok) await q(`UPDATE payments SET status = 'paid', paid_at = now(), settled_via = 'manual', settled_ref = $2 WHERE order_id = $1::uuid AND status = 'pending'`, [orderId, reference.slice(0, 120)]);
  return res;
}

/** Dirección cancela cualquier pedido vivo. Si estaba cobrado, queda pendiente de devolución. */
export async function adminCancelOrder(orderId: string, note: string): Promise<(Moved & { ok: true; wasPaid: boolean }) | { ok: false }> {
  const r = await q1<{ pro_id: string; member_id: string; title: string; paid_at: Date | null }>(
    `UPDATE pleasure_orders SET status = 'cancelled', closed_at = now(), closed_by = 'admin', close_note = $2 WHERE id = $1::uuid AND status IN ${OPEN} RETURNING pro_id, member_id, title, paid_at`,
    [orderId, note],
  );
  return r ? { ok: true, proId: r.pro_id, memberId: r.member_id, title: r.title, wasPaid: !!r.paid_at } : { ok: false };
}

/**
 * Dirección devuelve el dinero de un pedido cobrado. Si ya tenía liquidación sin pagar, la anula.
 * Si la liquidación ya se pagó a la Amante, no: eso hay que arreglarlo fuera, hablando con ella.
 */
export async function adminRefundOrder(orderId: string, reference: string): Promise<{ ok: true; proId: string; memberId: string; title: string } | { ok: false; reason: "missing" | "settled" }> {
  const settled = await q1(`SELECT 1 AS x FROM pleasure_settlements WHERE order_id = $1::uuid AND status = 'paid'`, [orderId]);
  if (settled) return { ok: false, reason: "settled" };
  const r = await q1<{ pro_id: string; member_id: string; title: string }>(
    `UPDATE pleasure_orders o SET status = 'refunded', closed_at = now(), closed_by = 'admin', close_note = $2
      WHERE o.id = $1::uuid AND o.paid_at IS NOT NULL AND o.status IN ('paid','delivered','confirmed','cancelled')
        AND NOT EXISTS (SELECT 1 FROM pleasure_settlements s WHERE s.order_id = o.id AND s.status = 'paid')
      RETURNING pro_id, member_id, title`,
    [orderId, `Devolución: ${reference}`.slice(0, 200)],
  );
  if (!r) return { ok: false, reason: "missing" };
  await q(`UPDATE pleasure_settlements SET status = 'void', void_reason = 'pedido reembolsado' WHERE order_id = $1::uuid AND status = 'verified'`, [orderId]);
  return { ok: true, proId: r.pro_id, memberId: r.member_id, title: r.title };
}

/** Dirección corrige el importe de un pedido antes de que se liquide. El reparto se recalcula con el porcentaje del pedido. */
export async function adminEditOrderAmount(orderId: string, baseCents: number): Promise<Moved> {
  if (!validPrice(baseCents)) return { ok: false };
  const o = await q1<{ fee_bps: number }>(`SELECT fee_bps FROM pleasure_orders WHERE id = $1::uuid AND status IN ${OPEN}`, [orderId]);
  if (!o) return { ok: false };
  const s = splitOrder(baseCents, o.fee_bps);
  return moved(
    await q1(
      `UPDATE pleasure_orders SET base_cents = $2::int, fee_cents = $3::int, net_cents = $4::int, vat_cents = $5::int
        WHERE id = $1::uuid AND status IN ${OPEN} AND fee_bps = $6::int RETURNING pro_id, member_id, title`,
      [orderId, s.baseCents, s.feeCents, s.netCents, s.vatCents, s.feeBps],
    ),
  );
}

type OfferMoved = { ok: true; proId: string; title: string } | { ok: false };

/** Dirección pausa o reanuda cualquier plan. No lo crea: ofrecer es cosa de ella. */
export async function adminSetOfferStatus(offerId: string, status: "active" | "paused"): Promise<OfferMoved> {
  const r = await q1<{ pro_id: string; title: string }>(
    `UPDATE pleasure_plans p SET status = $2, updated_at = now() FROM users u
      WHERE p.id = $1::uuid AND u.id = p.pro_id AND p.status <> 'retired' AND p.status <> $2 AND ($2 = 'paused' OR (${OFFERING})) RETURNING p.pro_id, p.title`,
    [offerId, status],
  );
  return r ? { ok: true, proId: r.pro_id, title: r.title } : { ok: false };
}

export async function adminUpdateOffer(offerId: string, f: OfferFields): Promise<OfferMoved> {
  if (!validPrice(f.priceCents)) return { ok: false };
  const r = await q1<{ pro_id: string; title: string }>(
    `UPDATE pleasure_plans SET title = $2, description = $3, price_cents = $4::int, updated_at = now() WHERE id = $1::uuid AND status <> 'retired' RETURNING pro_id, title`,
    [offerId, f.title, f.description, f.priceCents],
  );
  return r ? { ok: true, proId: r.pro_id, title: r.title } : { ok: false };
}

/**
 * Dirección borra un plan. Los pedidos sin cobrar se cancelan; si hay alguno cobrado y sin terminar, antes hay que
 * dejar que se entregue o devolverlo. Los pedidos ya hechos conservan su título y sus importes.
 */
export async function adminDeleteOffer(offerId: string): Promise<{ ok: true; proId: string; title: string; cancelled: Array<{ memberId: string; title: string }> } | { ok: false; reason: "missing" | "busy" }> {
  const busy = await q1(`SELECT 1 AS x FROM pleasure_orders WHERE plan_id = $1::uuid AND status IN ('paid','delivered')`, [offerId]);
  if (busy) return { ok: false, reason: "busy" };
  const cancelled = await closeUnpaid(offerId, "admin", "La casa ha retirado este plan.");
  const r = await q1<{ pro_id: string; title: string }>(
    `DELETE FROM pleasure_plans p WHERE p.id = $1::uuid AND NOT EXISTS (SELECT 1 FROM pleasure_orders o WHERE o.plan_id = p.id AND o.status IN ('paid','delivered')) RETURNING pro_id, title`,
    [offerId],
  );
  return r ? { ok: true, proId: r.pro_id, title: r.title, cancelled } : { ok: false, reason: "missing" };
}

type SettlementMoved = { ok: true; proId: string; netCents: number };

/** Solo se paga lo que está comprobado, íntegro y con el plazo cumplido. */
export async function paySettlement(settlementId: string, reference: string): Promise<SettlementMoved | { ok: false; reason: "missing" | "early" | "tampered" }> {
  const [row] = await q<SettlementRow>(`SELECT ${SETTLEMENT_SELECT} WHERE s.id = $1::uuid AND s.status = 'verified'`, [settlementId]);
  if (!row) return { ok: false, reason: "missing" };
  const s = toSettlement(row);
  if (!s.intact) return { ok: false, reason: "tampered" };
  if (s.status !== "payable") return { ok: false, reason: "early" };
  const paid = await q1<{ pro_id: string; net_cents: number }>(
    `UPDATE pleasure_settlements SET status = 'paid', paid_at = now(), paid_ref = $2 WHERE id = $1::uuid AND status = 'verified' AND payable_at <= now() RETURNING pro_id, net_cents`,
    [settlementId, reference],
  );
  return paid ? { ok: true, proId: paid.pro_id, netCents: paid.net_cents } : { ok: false, reason: "missing" };
}

/** Dirección anula una liquidación que aún no se ha pagado, y dice por qué. */
export async function voidSettlement(settlementId: string, reason: string): Promise<SettlementMoved | { ok: false }> {
  const r = await q1<{ pro_id: string; net_cents: number }>(
    `UPDATE pleasure_settlements SET status = 'void', void_reason = $2 WHERE id = $1::uuid AND status = 'verified' RETURNING pro_id, net_cents`,
    [settlementId, reason],
  );
  return r ? { ok: true, proId: r.pro_id, netCents: r.net_cents } : { ok: false };
}

/**
 * Dirección borra una liquidación sin pagar o anulada. Una pagada no se borra: es el justificante de un pago ya hecho
 * y forma parte del libro de ella. Devuelve los datos borrados para que queden en la auditoría.
 */
export async function deleteSettlement(settlementId: string): Promise<(SettlementMoved & { facts: Record<string, unknown> }) | { ok: false }> {
  const r = await q1<{ pro_id: string; order_id: string; base_cents: number; fee_cents: number; net_cents: number; status: string; proof_sha256: string }>(
    `DELETE FROM pleasure_settlements WHERE id = $1::uuid AND status <> 'paid' RETURNING pro_id, order_id, base_cents, fee_cents, net_cents, status, proof_sha256`,
    [settlementId],
  );
  return r
    ? { ok: true, proId: r.pro_id, netCents: r.net_cents, facts: { orderId: r.order_id, baseCents: r.base_cents, feeCents: r.fee_cents, netCents: r.net_cents, status: r.status, proof: r.proof_sha256 } }
    : { ok: false };
}
