import "server-only";
import { randomInt } from "node:crypto";
import { acceptanceSeal, acceptanceSignature, buildContract, buildMandate, CONTRACT_VERSION, documentHash, mandateReference, verifyAcceptance, type ContractRole } from "@/lib/billing/contract";
import { normalizeIban, validIban } from "@/lib/billing/iban";
import { issuer } from "@/lib/billing/issuer";
import { PLANS, withVat, type PlanId } from "@/lib/billing/plans";
import { q, q1 } from "@/lib/db";
import { env, isSimulation, sessionSecret } from "@/lib/env";
import { decryptToken, encryptToken } from "@/lib/security/crypto";
import { setMembership } from "./billing";
import { adminConfirmPayment } from "./finance";

/**
 * Cobros, contrato y domiciliación.
 *
 *  - Un cobro nace cuando alguien va a pagar algo que ya debe: un paquete que ha pedido o un plan que le han aceptado.
 *    Lleva una referencia única. Se da por cobrado de tres formas: a mano por dirección, por el extracto del banco
 *    o por el aviso firmado del TPV. Las tres pasan por `settlePayment`, que aplica el efecto una sola vez.
 *  - El contrato y la orden de domiciliación se aceptan con huella, firma y sello. El IBAN se guarda cifrado.
 */
const iso = (d: Date | string | null): string | null => (d == null ? null : new Date(d).toISOString());
const ALPHABET = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // sin I ni O: se dictan y se teclean sin confundirse

/** Clave para cifrar los IBAN. En demostración no hay datos reales que proteger. */
function ibanKey(): string {
  if (env.tokenEncryptionKey) return env.tokenEncryptionKey;
  if (isSimulation) return "afroditas-simulation-only-not-a-secret";
  throw new Error("TOKEN_ENCRYPTION_KEY es obligatorio para guardar un IBAN.");
}

/* ── Contrato ───────────────────────────────────────────────── */
export type Acceptance = { version: string; role: ContractRole; documentSha256: string; acceptedAt: string; intact: boolean };

export async function getAcceptance(userId: string): Promise<Acceptance | null> {
  const r = await q1<{ version: string; role: ContractRole; document_sha256: string; accepted_at: Date; signature: string; seal: string }>(
    `SELECT version, role, document_sha256, accepted_at, signature, seal FROM contract_acceptances WHERE user_id = $1::uuid AND version = $2`,
    [userId, CONTRACT_VERSION],
  );
  if (!r) return null;
  const at = iso(r.accepted_at)!;
  return { version: r.version, role: r.role, documentSha256: r.document_sha256, acceptedAt: at, intact: verifyAcceptance(sessionSecret(), "contrato", { hash: r.document_sha256, userId, at, signature: r.signature, seal: r.seal }) };
}

/** El texto del contrato para esta persona, hoy. Es el que se enseña y el que se firma. */
export async function contractFor(userId: string, date: string): Promise<{ text: string; role: ContractRole; alias: string } | null> {
  const who = await q1<{ alias: string; role: string }>(`SELECT p.alias, u.role FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = $1::uuid AND u.status = 'active'`, [userId]);
  if (!who || (who.role !== "member" && who.role !== "professional")) return null;
  return { text: buildContract({ issuer: issuer(), role: who.role, alias: who.alias, date }), role: who.role, alias: who.alias };
}

export async function acceptContract(userId: string, now: Date = new Date()): Promise<boolean> {
  const at = now.toISOString();
  const c = await contractFor(userId, at.slice(0, 10));
  if (!c) return false;
  const hash = documentHash(c.text);
  const signature = acceptanceSignature(hash, userId, at);
  await q(
    `INSERT INTO contract_acceptances (user_id, version, role, document_sha256, accepted_at, signature, seal) VALUES ($1::uuid, $2, $3, $4, $5::timestamptz, $6, $7)
     ON CONFLICT (user_id, version) DO NOTHING`,
    [userId, CONTRACT_VERSION, c.role, hash, at, signature, acceptanceSeal(sessionSecret(), "contrato", hash, signature)],
  );
  return true;
}

/* ── Domiciliación ──────────────────────────────────────────── */
export type Mandate = { id: string; reference: string; holder: string; country: string; ibanLast4: string; recurrent: boolean; document: string; documentSha256: string; signedAt: string; intact: boolean };

export async function getMandate(userId: string): Promise<Mandate | null> {
  const r = await q1<{ id: string; reference: string; holder: string; country: string; iban_last4: string; recurrent: boolean; document: string; document_sha256: string; signed_at: Date; signature: string; seal: string }>(
    `SELECT id, reference, holder, country, iban_last4, recurrent, document, document_sha256, signed_at, signature, seal FROM sepa_mandates WHERE user_id = $1::uuid AND revoked_at IS NULL`,
    [userId],
  );
  if (!r) return null;
  const at = iso(r.signed_at)!;
  return {
    id: r.id, reference: r.reference, holder: r.holder, country: r.country, ibanLast4: r.iban_last4, recurrent: r.recurrent, document: r.document, documentSha256: r.document_sha256, signedAt: at,
    intact: verifyAcceptance(sessionSecret(), "mandato", { hash: r.document_sha256, userId, at, signature: r.signature, seal: r.seal, document: r.document }),
  };
}

export type MandateError = "iban" | "contract" | "exists" | "account";

/** Firma la orden de domiciliación. Antes hay que haber aceptado el contrato: la orden es su anexo. */
export async function signMandate(userId: string, input: { holder: string; iban: string }, now: Date = new Date()): Promise<{ ok: true; reference: string } | { ok: false; reason: MandateError }> {
  if (!validIban(input.iban)) return { ok: false, reason: "iban" };
  if (!(await getAcceptance(userId))) return { ok: false, reason: "contract" };
  const who = await q1<{ alias: string }>(`SELECT p.alias FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = $1::uuid AND u.status = 'active' AND u.role IN ('member','professional')`, [userId]);
  if (!who) return { ok: false, reason: "account" };
  const iban = normalizeIban(input.iban);
  const at = now.toISOString();
  const reference = mandateReference(userId, now);
  const document = buildMandate({ issuer: issuer(), reference, holder: input.holder, country: iban.slice(0, 2), ibanLast4: iban.slice(-4), ibanSha256: documentHash(iban), recurrent: true, date: at.slice(0, 10), alias: who.alias });
  const hash = documentHash(document);
  const signature = acceptanceSignature(hash, userId, at);
  const row = await q1<{ reference: string }>(
    `INSERT INTO sepa_mandates (user_id, reference, holder, iban_enc, iban_last4, country, document, document_sha256, signed_at, signature, seal)
     VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz, $10, $11) ON CONFLICT DO NOTHING RETURNING reference`,
    [userId, reference, input.holder, encryptToken(iban, ibanKey()), iban.slice(-4), iban.slice(0, 2), document, hash, at, signature, acceptanceSeal(sessionSecret(), "mandato", hash, signature)],
  );
  return row ? { ok: true, reference: row.reference } : { ok: false, reason: "exists" };
}

export async function revokeMandate(userId: string): Promise<boolean> {
  return !!(await q1(`UPDATE sepa_mandates SET revoked_at = now() WHERE user_id = $1::uuid AND revoked_at IS NULL RETURNING id`, [userId]));
}

export type MandateRow = { reference: string; alias: string; holder: string; country: string; ibanLast4: string; signedAt: string; revokedAt: string | null };

/** Para dirección: quién tiene orden de domiciliación. Sin el IBAN completo. */
export async function listMandates(): Promise<MandateRow[]> {
  const rows = await q<{ reference: string; alias: string; holder: string; country: string; iban_last4: string; signed_at: Date; revoked_at: Date | null }>(
    `SELECT m.reference, p.alias, m.holder, m.country, m.iban_last4, m.signed_at, m.revoked_at FROM sepa_mandates m JOIN profiles p ON p.user_id = m.user_id ORDER BY m.signed_at DESC LIMIT 300`,
  );
  return rows.map((r) => ({ reference: r.reference, alias: r.alias, holder: r.holder, country: r.country, ibanLast4: r.iban_last4, signedAt: iso(r.signed_at)!, revokedAt: iso(r.revoked_at) }));
}

/** Las órdenes vivas con su IBAN completo, para preparar la remesa en el banco. Cada llamada queda en auditoría. */
export async function exportMandates(): Promise<Array<{ reference: string; alias: string; holder: string; iban: string; signedOn: string }>> {
  const rows = await q<{ reference: string; alias: string; holder: string; iban_enc: string; signed_at: Date }>(
    `SELECT m.reference, p.alias, m.holder, m.iban_enc, m.signed_at FROM sepa_mandates m JOIN profiles p ON p.user_id = m.user_id WHERE m.revoked_at IS NULL ORDER BY m.signed_at`,
  );
  const key = ibanKey();
  // Una cuenta cifrada con otra clave (se cambió TOKEN_ENCRYPTION_KEY) no tumba la descarga: sale marcada.
  const open = (enc: string) => {
    try {
      return decryptToken(enc, key);
    } catch {
      return "NO SE PUDO DESCIFRAR";
    }
  };
  return rows.map((r) => ({ reference: r.reference, alias: r.alias, holder: r.holder, iban: open(r.iban_enc), signedOn: iso(r.signed_at)!.slice(0, 10) }));
}

/* ── Cobros ─────────────────────────────────────────────────── */
export type PayMethod = "transferencia" | "bizum" | "tarjeta" | "domiciliacion";
export type Payable = { purpose: "paquete" | "plan"; planId: string | null; orderId: string | null; label: string; baseCents: number; totalCents: number; payment: { code: string; method: PayMethod } | null };

/** Lo que una persona tiene pendiente de pagar: el paquete que ha pedido y los planes que le han aceptado. */
export async function payablesOf(userId: string): Promise<Payable[]> {
  const [req, orders, open] = await Promise.all([
    q1<{ plan: string }>(`SELECT plan FROM membership_requests WHERE user_id = $1::uuid AND status = 'open'`, [userId]),
    q<{ id: string; title: string; base_cents: number; vat_cents: number }>(`SELECT id, title, base_cents, vat_cents FROM pleasure_orders WHERE member_id = $1::uuid AND status = 'accepted' ORDER BY accepted_at`, [userId]),
    q<{ code: string; method: PayMethod; plan_id: string | null; order_id: string | null }>(`SELECT code, method, plan_id, order_id FROM payments WHERE user_id = $1::uuid AND status = 'pending'`, [userId]),
  ]);
  const out: Payable[] = [];
  const plan = req ? PLANS[req.plan as PlanId] : undefined;
  if (plan) {
    const p = open.find((o) => o.plan_id === plan.id);
    out.push({ purpose: "paquete", planId: plan.id, orderId: null, label: `Paquete ${plan.name} · un mes`, baseCents: plan.monthlyCents, totalCents: withVat(plan.monthlyCents), payment: p ? { code: p.code, method: p.method } : null });
  }
  for (const o of orders) {
    const p = open.find((x) => x.order_id === o.id);
    out.push({ purpose: "plan", planId: null, orderId: o.id, label: `Plan de placer «${o.title}»`, baseCents: o.base_cents, totalCents: o.base_cents + o.vat_cents, payment: p ? { code: p.code, method: p.method } : null });
  }
  return out;
}

function newCode(now: Date): string {
  const yymm = now.toISOString().slice(2, 7).replace("-", "");
  let tail = "";
  for (let i = 0; i < 8; i++) tail += ALPHABET[randomInt(ALPHABET.length)];
  return `${yymm}${tail}`;
}

export type PaymentIntent = { code: string; amountCents: number; method: PayMethod; label: string };

/**
 * Abre un cobro para algo que la persona debe de verdad. El importe lo pone el servidor, nunca quien paga.
 * Si ya había uno abierto para lo mismo, lo devuelve con el medio nuevo.
 */
export async function openPayment(userId: string, target: { purpose: "paquete"; planId: string } | { purpose: "plan"; orderId: string }, method: PayMethod, now: Date = new Date()): Promise<PaymentIntent | null> {
  const due = (await payablesOf(userId)).find((p) => (target.purpose === "paquete" ? p.purpose === "paquete" && p.planId === target.planId : p.purpose === "plan" && p.orderId === target.orderId));
  if (!due) return null;
  if (due.payment) {
    await q(`UPDATE payments SET method = $2 WHERE code = $1 AND status = 'pending'`, [due.payment.code, method]);
    return { code: due.payment.code, amountCents: due.totalCents, method, label: due.label };
  }
  const code = newCode(now);
  await q(`INSERT INTO payments (user_id, purpose, plan_id, order_id, amount_cents, method, code) VALUES ($1::uuid, $2, $3, $4::uuid, $5::int, $6, $7)`, [userId, due.purpose, due.planId, due.orderId, due.totalCents, method, code]);
  return { code, amountCents: due.totalCents, method, label: due.label };
}

/** Un cobro abierto de esta persona, por su referencia. De otra persona, o ya cerrado, no existe. */
export async function getOpenPayment(userId: string, code: string): Promise<PaymentIntent | null> {
  const r = await q1<{ code: string; amount_cents: number; method: PayMethod; purpose: string; plan_id: string | null; title: string | null }>(
    `SELECT y.code, y.amount_cents, y.method, y.purpose, y.plan_id, o.title FROM payments y LEFT JOIN pleasure_orders o ON o.id = y.order_id
      WHERE y.code = $1 AND y.user_id = $2::uuid AND y.status = 'pending'`,
    [code, userId],
  );
  if (!r) return null;
  return { code: r.code, amountCents: r.amount_cents, method: r.method, label: r.purpose === "paquete" ? `Paquete ${PLANS[r.plan_id as PlanId]?.name ?? ""}` : `Plan de placer «${r.title ?? ""}»` };
}

export type Settled = { ok: true; userId: string; purpose: "paquete" | "plan"; label: string; proId: string | null; planId: PlanId | null; orderId: string | null } | { ok: false; reason: "missing" | "amount" | "stale" };

/**
 * Da un cobro por cobrado y aplica su efecto una sola vez: activa el paquete un mes o confirma el cobro del pedido.
 * `amountCents` es lo que de verdad ha entrado (del extracto o del TPV); si no coincide con lo debido, no se aplica.
 */
export async function settlePayment(code: string, via: "manual" | "extracto" | "tpv", reference: string, amountCents: number | null = null, responseCode: string | null = null): Promise<Settled> {
  const p = await q1<{ user_id: string; purpose: "paquete" | "plan"; plan_id: string | null; order_id: string | null; amount_cents: number }>(
    `SELECT user_id, purpose, plan_id, order_id, amount_cents FROM payments WHERE code = $1 AND status = 'pending'`,
    [code],
  );
  if (!p) return { ok: false, reason: "missing" };
  if (amountCents !== null && amountCents !== p.amount_cents) return { ok: false, reason: "amount" };
  // Primero se marca cobrado (solo uno gana si llegan dos avisos a la vez) y después se aplica.
  const won = await q1(`UPDATE payments SET status = 'paid', paid_at = now(), settled_via = $2, settled_ref = $3, response_code = $4 WHERE code = $1 AND status = 'pending' RETURNING id`, [code, via, reference, responseCode]);
  if (!won) return { ok: false, reason: "missing" };
  if (p.purpose === "paquete" && p.plan_id && PLANS[p.plan_id as PlanId]) {
    const plan = PLANS[p.plan_id as PlanId];
    await setMembership(p.user_id, plan.id, 30, via === "tpv" ? "redsys" : "transferencia", code);
    return { ok: true, userId: p.user_id, purpose: "paquete", label: `Paquete ${plan.name}`, proId: null, planId: plan.id, orderId: null };
  }
  if (p.purpose === "plan" && p.order_id) {
    const res = await adminConfirmPayment(p.order_id, `${via.toUpperCase()}-${code}`);
    // El pedido ya no esperaba cobro (cancelado mientras tanto): el dinero ha entrado y hay que devolverlo.
    if (!res.ok) return { ok: false, reason: "stale" };
    return { ok: true, userId: p.user_id, purpose: "plan", label: `Plan de placer «${res.title}»`, proId: res.proId, planId: null, orderId: p.order_id };
  }
  return { ok: false, reason: "stale" };
}

export async function failPayment(code: string, responseCode: string): Promise<void> {
  await q(`UPDATE payments SET response_code = $2 WHERE code = $1 AND status = 'pending'`, [code, responseCode]);
}

export async function cancelPayment(userId: string, code: string): Promise<boolean> {
  return !!(await q1(`UPDATE payments SET status = 'cancelled' WHERE code = $1 AND user_id = $2::uuid AND status = 'pending' RETURNING id`, [code, userId]));
}

export type PaymentRow = { code: string; alias: string; purpose: "paquete" | "plan"; label: string; amountCents: number; method: PayMethod; status: "pending" | "paid" | "failed" | "cancelled"; settledVia: string | null; settledRef: string | null; createdAt: string; paidAt: string | null;
  /** Abierto, pero lo que pagaba ya no espera cobro (pedido cancelado, solicitud descartada). Si el dinero entra, hay que devolverlo. */
  orphan: boolean;
};

export async function listPayments(): Promise<PaymentRow[]> {
  const rows = await q<{ code: string; alias: string; purpose: "paquete" | "plan"; plan_id: string | null; title: string | null; amount_cents: number; method: PayMethod; status: PaymentRow["status"]; settled_via: string | null; settled_ref: string | null; created_at: Date; paid_at: Date | null; orphan: boolean }>(
    `SELECT y.code, p.alias, y.purpose, y.plan_id, o.title, y.amount_cents, y.method, y.status, y.settled_via, y.settled_ref, y.created_at, y.paid_at,
            (y.status = 'pending' AND CASE WHEN y.purpose = 'plan' THEN coalesce(o.status, '') <> 'accepted'
               ELSE NOT EXISTS (SELECT 1 FROM membership_requests r WHERE r.user_id = y.user_id AND r.plan = y.plan_id AND r.status = 'open') END) AS orphan
       FROM payments y JOIN profiles p ON p.user_id = y.user_id LEFT JOIN pleasure_orders o ON o.id = y.order_id
      ORDER BY (y.status = 'pending') DESC, coalesce(y.paid_at, y.created_at) DESC LIMIT 200`,
  );
  return rows.map((r) => ({
    code: r.code, alias: r.alias, purpose: r.purpose, label: r.purpose === "paquete" ? `Paquete ${PLANS[r.plan_id as PlanId]?.name ?? r.plan_id}` : `Plan «${r.title ?? "borrado"}»`,
    amountCents: r.amount_cents, method: r.method, status: r.status, settledVia: r.settled_via, settledRef: r.settled_ref, createdAt: iso(r.created_at)!, paidAt: iso(r.paid_at), orphan: !!r.orphan,
  }));
}

/** Cobros por transferencia que esperan: lo que se casa contra el extracto del banco. */
export async function pendingTransfers(): Promise<Array<{ code: string; amountCents: number }>> {
  return (await q<{ code: string; amount_cents: number }>(`SELECT code, amount_cents FROM payments WHERE status = 'pending' AND method = 'transferencia'`)).map((r) => ({ code: r.code, amountCents: r.amount_cents }));
}
