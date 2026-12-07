import "server-only";
import { PLANS, type PlanId } from "@/lib/billing/plans";
import { DEFAULT_SERIES, DEFAULT_VAT_BPS, invoiceHash, invoiceTotals, kindFor, partyComplete, quarterOf, RECTIFY_SERIES, type InvoiceKind, type InvoiceLine, type InvoiceParty } from "@/lib/billing/invoice";
import { issuer } from "@/lib/billing/issuer";
import { q, q1 } from "@/lib/db";

/**
 * Facturación: datos fiscales de cada persona, borradores, emisión con número correlativo y rectificativas.
 *
 * Reglas que este archivo hace cumplir:
 *  - Un borrador no tiene número. Al emitirse recibe el siguiente de su serie y año, en la misma sentencia que lo
 *    marca como emitido: si la factura no se emite, el contador no avanza (no quedan huecos).
 *  - Una factura emitida no se edita ni se borra. Se corrige con una rectificativa, que la referencia.
 *  - Los datos del emisor y del cliente se copian en la factura al emitir.
 *  - Una persona solo lee sus propias facturas. Dirección las lee todas.
 */
const iso = (d: Date | string | null): string | null => (d == null ? null : new Date(d).toISOString());

export type BillingProfile = { legalName: string; taxId: string; address: string; postalCode: string; city: string; country: string };

export async function getBillingProfile(userId: string): Promise<BillingProfile | null> {
  const r = await q1<{ legal_name: string; tax_id: string; address: string; postal_code: string; city: string; country: string }>(
    `SELECT legal_name, tax_id, address, postal_code, city, country FROM billing_profiles WHERE user_id = $1::uuid`,
    [userId],
  );
  return r ? { legalName: r.legal_name, taxId: r.tax_id, address: r.address, postalCode: r.postal_code, city: r.city, country: r.country } : null;
}

export async function saveBillingProfile(userId: string, p: BillingProfile): Promise<void> {
  await q(
    `INSERT INTO billing_profiles (user_id, legal_name, tax_id, address, postal_code, city, country) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (user_id) DO UPDATE SET legal_name = EXCLUDED.legal_name, tax_id = EXCLUDED.tax_id, address = EXCLUDED.address,
       postal_code = EXCLUDED.postal_code, city = EXCLUDED.city, country = EXCLUDED.country, updated_at = now()`,
    [userId, p.legalName, p.taxId, p.address, p.postalCode, p.city, p.country],
  );
}

/** El destinatario de una factura: sus datos fiscales si los ha dado; si no, solo su alias. */
async function customerOf(userId: string): Promise<(InvoiceParty & { alias: string }) | null> {
  const r = await q1<{ alias: string; legal_name: string | null; tax_id: string | null; address: string | null; postal_code: string | null; city: string | null; country: string | null }>(
    `SELECT p.alias, b.legal_name, b.tax_id, b.address, b.postal_code, b.city, b.country
       FROM profiles p LEFT JOIN billing_profiles b ON b.user_id = p.user_id WHERE p.user_id = $1::uuid`,
    [userId],
  );
  if (!r) return null;
  return { alias: r.alias, name: r.legal_name ?? `@${r.alias}`, taxId: r.tax_id ?? "", address: r.address ?? "", postalCode: r.postal_code ?? "", city: r.city ?? "", country: r.country ?? "ES" };
}

export type Invoice = {
  id: string; userId: string | null; kind: InvoiceKind; status: "draft" | "issued"; code: string | null; series: string | null; year: number | null; number: number | null;
  rectifiesId: string | null; rectifiesCode: string | null; rectifyReason: string | null; source: "paquete" | "plan" | "libre"; sourceRef: string | null;
  issuer: InvoiceParty & { registry?: string; email?: string; iban?: string }; customer: InvoiceParty & { alias?: string }; lines: InvoiceLine[];
  baseCents: number; vatCents: number; totalCents: number; operationDate: string; issuedAt: string | null; prevHash: string | null; hash: string | null;
  paymentMethod: string; paymentRef: string; createdAt: string;
  /** La huella guardada sigue saliendo de sus datos. `null` en un borrador. */
  intact: boolean | null;
  /** Ya tiene una rectificativa emitida. */
  rectified: boolean;
};

type Row = {
  id: string; user_id: string | null; kind: InvoiceKind; status: "draft" | "issued"; code: string | null; series: string | null; year: number | null; number: number | null;
  rectifies_id: string | null; rectifies_code: string | null; rectify_reason: string | null; source: Invoice["source"]; source_ref: string | null;
  issuer: Invoice["issuer"]; customer: Invoice["customer"]; lines: InvoiceLine[]; base_cents: number; vat_cents: number; total_cents: number;
  operation_date: string; issued_at: Date | null; prev_hash: string | null; hash: string | null; payment_method: string; payment_ref: string; created_at: Date; rectified: boolean;
};

const SELECT = `i.id, i.user_id, i.kind, i.status, i.code, i.series, i.year, i.number, i.rectifies_id, o.code AS rectifies_code, i.rectify_reason, i.source, i.source_ref,
  i.issuer, i.customer, i.lines, i.base_cents, i.vat_cents, i.total_cents, to_char(i.operation_date, 'YYYY-MM-DD') AS operation_date, i.issued_at, i.prev_hash, i.hash,
  i.payment_method, i.payment_ref, i.created_at,
  EXISTS (SELECT 1 FROM invoices r WHERE r.rectifies_id = i.id AND r.status = 'issued') AS rectified
  FROM invoices i LEFT JOIN invoices o ON o.id = i.rectifies_id`;

const parse = <T>(v: T | string): T => (typeof v === "string" ? (JSON.parse(v) as T) : v);

function toInvoice(r: Row): Invoice {
  const issuedAt = iso(r.issued_at);
  const issuerData = parse(r.issuer);
  const customer = parse(r.customer);
  const intact =
    r.status === "issued" && r.code && issuedAt && r.hash
      ? invoiceHash({ code: r.code, issuedAt, issuerTaxId: issuerData.taxId, customerTaxId: customer.taxId, baseCents: r.base_cents, vatCents: r.vat_cents, totalCents: r.total_cents, prevHash: r.prev_hash }) === r.hash
      : null;
  return {
    id: r.id, userId: r.user_id, kind: r.kind, status: r.status, code: r.code, series: r.series, year: r.year, number: r.number, rectifiesId: r.rectifies_id, rectifiesCode: r.rectifies_code,
    rectifyReason: r.rectify_reason, source: r.source, sourceRef: r.source_ref, issuer: issuerData, customer, lines: parse(r.lines), baseCents: r.base_cents, vatCents: r.vat_cents,
    totalCents: r.total_cents, operationDate: r.operation_date, issuedAt, prevHash: r.prev_hash, hash: r.hash, paymentMethod: r.payment_method, paymentRef: r.payment_ref,
    createdAt: iso(r.created_at)!, intact, rectified: !!r.rectified,
  };
}

/** Lo que se copia del emisor en cada factura. */
function issuerSnapshot(): Invoice["issuer"] {
  const i = issuer();
  return { name: i.name, taxId: i.taxId, address: i.address, postalCode: i.postalCode, city: i.city, country: i.country, registry: i.registry, email: i.email, iban: i.iban };
}

export type DraftInput =
  | { source: "paquete"; alias: string; planId: PlanId; period: string }
  | { source: "plan"; orderId: string }
  | { source: "libre"; alias: string; concept: string; baseCents: number };
export type DraftError = "customer" | "plan" | "order" | "duplicate" | "amount";

/** Prepara un borrador. No tiene número ni validez hasta que se emite. */
export async function createDraft(adminId: string | null, input: DraftInput, operationDate: string, payment: { method: string; ref: string }): Promise<{ ok: true; id: string } | { ok: false; reason: DraftError }> {
  let userId: string | null = null;
  let lines: InvoiceLine[];
  let sourceRef: string | null = null;
  if (input.source === "plan") {
    const o = await q1<{ member_id: string; title: string; base_cents: number }>(
      `SELECT member_id, title, base_cents FROM pleasure_orders WHERE id = $1::uuid AND paid_at IS NOT NULL AND status NOT IN ('refunded')`,
      [input.orderId],
    );
    if (!o) return { ok: false, reason: "order" };
    userId = o.member_id;
    lines = [{ concept: `Plan de placer «${o.title}» (contenido digital a distancia)`, baseCents: o.base_cents, vatBps: DEFAULT_VAT_BPS }];
    sourceRef = input.orderId;
  } else {
    const u = await q1<{ user_id: string; role: string }>(`SELECT p.user_id, u.role FROM profiles p JOIN users u ON u.id = p.user_id WHERE p.alias = $1`, [input.alias]);
    if (!u) return { ok: false, reason: "customer" };
    userId = u.user_id;
    if (input.source === "paquete") {
      const plan = PLANS[input.planId];
      if (!plan || plan.audience !== u.role || !/^\d{4}-\d{2}$/.test(input.period)) return { ok: false, reason: "plan" };
      lines = [{ concept: `Paquete ${plan.name} · cuota mensual de uso de la plataforma · ${input.period}`, baseCents: plan.monthlyCents, vatBps: DEFAULT_VAT_BPS }];
      sourceRef = `${userId}:${plan.id}:${input.period}`;
    } else {
      if (!Number.isInteger(input.baseCents) || input.baseCents <= 0 || input.baseCents > 100_000_000) return { ok: false, reason: "amount" };
      lines = [{ concept: input.concept, baseCents: input.baseCents, vatBps: DEFAULT_VAT_BPS }];
    }
  }
  const customer = await customerOf(userId);
  if (!customer) return { ok: false, reason: "customer" };
  const t = invoiceTotals(lines);
  const row = await q1<{ id: string }>(
    `INSERT INTO invoices (user_id, kind, source, source_ref, issuer, customer, lines, base_cents, vat_cents, total_cents, operation_date, payment_method, payment_ref, created_by)
     VALUES ($1::uuid, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8::int, $9::int, $10::int, $11::date, $12, $13, $14::uuid)
     ON CONFLICT (source, source_ref) WHERE source_ref IS NOT NULL AND kind <> 'rectificativa' DO NOTHING RETURNING id`,
    [userId, partyComplete(customer) ? "completa" : "simplificada", input.source, sourceRef, JSON.stringify(issuerSnapshot()), JSON.stringify(customer), JSON.stringify(lines), t.baseCents, t.vatCents, t.totalCents, operationDate, payment.method, payment.ref, adminId],
  );
  return row ? { ok: true, id: row.id } : { ok: false, reason: "duplicate" };
}

export async function deleteDraft(invoiceId: string): Promise<boolean> {
  return !!(await q1(`DELETE FROM invoices WHERE id = $1::uuid AND status = 'draft' RETURNING id`, [invoiceId]));
}

export type IssueError = "missing" | "issuer" | "customer";

/**
 * Emite un borrador. Refresca antes los datos del emisor y del cliente (por si los completó después) y, en una sola
 * sentencia, toma el siguiente número de la serie, calcula la huella encadenada y congela la factura.
 * Si la factura no llega a emitirse, la sentencia entera falla y el contador no avanza.
 * La fecha viaja dos veces ($4 como fecha, $10 como texto): la huella se calcula sobre el texto ISO exacto, el mismo
 * que usa `invoiceHash`, y un parámetro con tipo de fecha convertido a texto saldría con el formato de Postgres.
 */
export async function issueInvoice(invoiceId: string, now: Date = new Date()): Promise<{ ok: true; code: string } | { ok: false; reason: IssueError }> {
  const draft = await q1<{ user_id: string | null; kind: InvoiceKind; total_cents: number; customer: Invoice["customer"] | string }>(
    `SELECT user_id, kind, total_cents, customer FROM invoices WHERE id = $1::uuid AND status = 'draft'`,
    [invoiceId],
  );
  if (!draft) return { ok: false, reason: "missing" };
  const i = issuer();
  if (i.missing.length) return { ok: false, reason: "issuer" };
  const customer = (draft.user_id ? await customerOf(draft.user_id) : null) ?? parse(draft.customer);
  const rectifying = draft.kind === "rectificativa";
  const kind = rectifying ? "rectificativa" : kindFor(customer, draft.total_cents);
  if (!kind) return { ok: false, reason: "customer" };
  const series = rectifying ? RECTIFY_SERIES : DEFAULT_SERIES;
  const issuedAt = now.toISOString();
  const year = Number(issuedAt.slice(0, 4));
  try {
    const row = await q1<{ code: string }>(
      `WITH c AS (
         INSERT INTO invoice_counters (series, year, last_number)
         SELECT $2, $3::int, 1 WHERE EXISTS (SELECT 1 FROM invoices WHERE id = $1::uuid AND status = 'draft')
         ON CONFLICT (series, year) DO UPDATE SET last_number = invoice_counters.last_number + 1
         RETURNING last_number
       ), n AS (
         SELECT c.last_number, $2 || '-' || $3::int || '-' || lpad(c.last_number::text, 6, '0') AS code,
                (SELECT p.hash FROM invoices p WHERE p.series = $2 AND p.year = $3::int AND p.number = c.last_number - 1) AS prev
           FROM c
       ), up AS (
         UPDATE invoices i SET status = 'issued', kind = $5, series = $2, year = $3::int, number = n.last_number, code = n.code, issued_at = $4::timestamptz,
                issuer = $6::jsonb, customer = $7::jsonb, prev_hash = n.prev,
                hash = encode(sha256(convert_to(concat_ws('|', 'factura', n.code, $10::text, $8::text, $9::text, i.base_cents, i.vat_cents, i.total_cents, coalesce(n.prev, 'inicio')), 'UTF8')), 'hex')
           FROM n WHERE i.id = $1::uuid AND i.status = 'draft' RETURNING i.code
       )
       SELECT (SELECT code FROM up) AS code, 1 / (SELECT count(*) FROM up)::int AS emitted`,
      [invoiceId, series, year, issuedAt, kind, JSON.stringify(issuerSnapshot()), JSON.stringify(customer), i.taxId, customer.taxId, issuedAt],
    );
    return row?.code ? { ok: true, code: row.code } : { ok: false, reason: "missing" };
  } catch {
    // La división por cero de la última línea: la factura ya no era un borrador. Nada cambió.
    return { ok: false, reason: "missing" };
  }
}

/** Rectifica una factura emitida: crea y emite otra, en la serie de rectificativas, con los importes en negativo. */
export async function rectifyInvoice(adminId: string, invoiceId: string, reason: string): Promise<{ ok: true; code: string } | { ok: false; reason: "missing" | "already" | IssueError }> {
  const o = await q1<Row>(`SELECT ${SELECT} WHERE i.id = $1::uuid AND i.status = 'issued' AND i.kind <> 'rectificativa'`, [invoiceId]);
  if (!o) return { ok: false, reason: "missing" };
  const original = toInvoice(o);
  if (original.rectified) return { ok: false, reason: "already" };
  const lines = original.lines.map((l) => ({ ...l, concept: `Rectificación de ${original.code}: ${l.concept}`, baseCents: -l.baseCents }));
  const t = invoiceTotals(lines);
  const draft = await q1<{ id: string }>(
    `INSERT INTO invoices (user_id, kind, rectifies_id, rectify_reason, source, issuer, customer, lines, base_cents, vat_cents, total_cents, operation_date, created_by)
     VALUES ($1::uuid, 'rectificativa', $2::uuid, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8::int, $9::int, $10::int, CURRENT_DATE, $11::uuid) RETURNING id`,
    [original.userId, invoiceId, reason, original.source, JSON.stringify(original.issuer), JSON.stringify(original.customer), JSON.stringify(lines), t.baseCents, t.vatCents, t.totalCents, adminId],
  );
  const issued = await issueInvoice(draft!.id);
  if (!issued.ok) await deleteDraft(draft!.id);
  return issued;
}

export async function listInvoices(): Promise<Invoice[]> {
  return (await q<Row>(`SELECT ${SELECT} ORDER BY (i.status = 'draft') DESC, coalesce(i.issued_at, i.created_at) DESC LIMIT 200`)).map(toInvoice);
}

/** Las facturas emitidas a una persona. Los borradores son cosa de dirección. */
export async function listUserInvoices(userId: string): Promise<Invoice[]> {
  return (await q<Row>(`SELECT ${SELECT} WHERE i.user_id = $1::uuid AND i.status = 'issued' ORDER BY i.issued_at DESC LIMIT 100`, [userId])).map(toInvoice);
}

/** Una factura, para su destinatario (solo emitida) o para dirección. Para cualquier otra persona no existe. */
export async function getInvoice(invoiceId: string, viewer: { id: string; role: string }): Promise<Invoice | null> {
  const r = await q1<Row>(`SELECT ${SELECT} WHERE i.id = $1::uuid AND ($3 = 'admin' OR (i.user_id = $2::uuid AND i.status = 'issued'))`, [invoiceId, viewer.id, viewer.role]);
  return r ? toInvoice(r) : null;
}

export type QuarterVat = { quarter: string; invoices: number; baseCents: number; vatCents: number; totalCents: number };

/** Base y cuota de IVA de lo emitido, por trimestre natural de la fecha de emisión. Para preparar la liquidación con la gestoría. */
export async function vatByQuarter(): Promise<QuarterVat[]> {
  const rows = await q<{ day: string; base: number; vat: number; total: number }>(
    `SELECT to_char(issued_at AT TIME ZONE 'Europe/Madrid', 'YYYY-MM-DD') AS day, base_cents AS base, vat_cents AS vat, total_cents AS total FROM invoices WHERE status = 'issued'`,
  );
  const by = new Map<string, QuarterVat>();
  for (const r of rows) {
    const quarter = quarterOf(r.day);
    const v = by.get(quarter) ?? { quarter, invoices: 0, baseCents: 0, vatCents: 0, totalCents: 0 };
    v.invoices++;
    v.baseCents += r.base;
    v.vatCents += r.vat;
    v.totalCents += r.total;
    by.set(quarter, v);
  }
  return [...by.values()].sort((a, b) => b.quarter.localeCompare(a.quarter));
}

export type Billable = { orderId: string; title: string; memberAlias: string; baseCents: number; paidAt: string };

/** Planes de placer ya cobrados que aún no tienen factura. */
export async function billableOrders(): Promise<Billable[]> {
  const rows = await q<{ id: string; title: string; alias: string; base_cents: number; paid_at: Date }>(
    `SELECT o.id, o.title, p.alias, o.base_cents, o.paid_at FROM pleasure_orders o JOIN profiles p ON p.user_id = o.member_id
      WHERE o.paid_at IS NOT NULL AND o.status <> 'refunded'
        AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.source = 'plan' AND i.source_ref = o.id::text AND i.kind <> 'rectificativa')
      ORDER BY o.paid_at DESC LIMIT 100`,
  );
  return rows.map((r) => ({ orderId: r.id, title: r.title, memberAlias: r.alias, baseCents: r.base_cents, paidAt: iso(r.paid_at)! }));
}
