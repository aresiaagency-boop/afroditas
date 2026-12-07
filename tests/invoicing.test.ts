import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { can } from "@/lib/auth/rbac";
import { afterSettled } from "@/lib/billing/after-payment";
import { acceptanceSeal, acceptanceSignature, buildContract, buildMandate, CONTRACT_VERSION, contractClauses, documentHash, MANDATE_AUTHORIZATION, mandateReference, verifyAcceptance } from "@/lib/billing/contract";
import { DEMO_ISSUER } from "@/lib/billing/demo-issuer";
import { maskIban, normalizeIban, prettyIban, validIban } from "@/lib/billing/iban";
import { invoiceCode, invoiceHash, invoiceTotals, kindFor, quarterOf, SIMPLIFIED_MAX_CENTS } from "@/lib/billing/invoice";
import { issuer } from "@/lib/billing/issuer";
import { matchTransfers, parseNorma43 } from "@/lib/billing/norma43";
import { PLANS, withVat } from "@/lib/billing/plans";
import { getDb, q, q1 } from "@/lib/db";
import { DEMO, DEMO_BILLING, DEMO_FINANCE, uid } from "@/lib/db/seed";
import { sessionSecret } from "@/lib/env";
import { buildRedsysForm, redsysSignature, REDSYS_URL, validOrder, verifyRedsysNotification, type RedsysConfig } from "@/lib/integrations/redsys";
import { bizumEnabled, redsysConfig } from "@/lib/integrations/redsys-config";
import { getMembership } from "@/lib/repos/billing";
import { cancelOrderByMember, decideOrder } from "@/lib/repos/finance";
import { billableOrders, createDraft, deleteDraft, getBillingProfile, getInvoice, issueInvoice, listInvoices, listUserInvoices, rectifyInvoice, saveBillingProfile, vatByQuarter } from "@/lib/repos/invoices";
import {
  acceptContract, cancelPayment, exportMandates, getAcceptance, getMandate, getOpenPayment, listMandates, listPayments, openPayment, payablesOf, pendingTransfers,
  revokeMandate, settlePayment, signMandate,
} from "@/lib/repos/payments";

// Personas de la demostración (datos ficticios): ver src/lib/db/seed.ts.
const admin = DEMO.admin;
const adrian = DEMO.member; // debe el audio de Isis
const leo = uid(51); // tiene datos fiscales, contrato, orden y facturas
const mateo = uid(52); // no debe nada
const nico = uid(55); // ha pedido el paquete Oro
const bruno = uid(56); // ha pedido la carta de Valeria, sin responder
const valeria = DEMO.pro;
const today = new Date().toISOString().slice(0, 10);
const year = Number(today.slice(0, 4));
const counter = async (series: string) => (await q1<{ last_number: number }>(`SELECT last_number FROM invoice_counters WHERE series = $1 AND year = $2`, [series, year]))?.last_number ?? 0;
const pay = { method: "Transferencia", ref: "PRUEBA" };

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

type Case =
  | { id: string; kind: "iban"; value: string; valid: boolean }
  | { id: string; kind: "invoice-kind"; total: number; identified: boolean; expect: "completa" | "simplificada" | null }
  | { id: string; kind: "totals"; base: number; vat: number; total: number }
  | { id: string; kind: "redsys"; order: string; params: string; signature: string }
  | { id: string; kind: "q43"; concept: string; amount: number; code: string; due: number; expect: "matched" | "wrongAmount" | "none" };
const cases = readFileSync(new URL("../eval/facturacion.jsonl", import.meta.url), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Case);

/** Una línea de movimiento (22) y su concepto (23), con las posiciones del Cuaderno 43. */
const q43 = (yymmdd: string, sign: "1" | "2", cents: number, concept: string) =>
  [`22    2088${yymmdd}${yymmdd}02007${sign}${String(cents).padStart(14, "0")}${"0".repeat(10)}${" ".repeat(12)}${" ".repeat(16)}`, `2301${concept.slice(0, 38).padEnd(38)}${concept.slice(38, 76).padEnd(38)}`];
const statement = (...rows: string[][]) => [`11${"2100".padEnd(78)}`, ...rows.flat(), `33${"".padEnd(78)}`, `88${"9".repeat(18).padEnd(78)}`].join("\r\n");
// La clave de pruebas pública de Redsys: no abre nada.
const TEST: RedsysConfig = { merchantCode: "999008881", terminal: "1", secretKey: "sq7HjrUOBfKmC576ILgskD5srU870gJ7", env: "test" };
const notice = (data: Record<string, string>, key = TEST.secretKey) => {
  const params = Buffer.from(JSON.stringify(data), "utf8").toString("base64");
  return { Ds_SignatureVersion: "HMAC_SHA256_V1", Ds_MerchantParameters: params, Ds_Signature: redsysSignature(key, data.Ds_Order!, params).replace(/\+/g, "-").replace(/\//g, "_") };
};

describe("Evals de facturación (eval/facturacion.jsonl)", () => {
  it("hay casos de cada tipo", () => {
    for (const kind of ["iban", "invoice-kind", "totals", "redsys", "q43"]) expect(cases.filter((c) => c.kind === kind).length, kind).toBeGreaterThanOrEqual(2);
  });
  for (const c of cases) {
    it(`${c.kind} · ${c.id}`, () => {
      if (c.kind === "iban") expect(validIban(c.value)).toBe(c.valid);
      else if (c.kind === "invoice-kind") {
        const who = c.identified ? { name: "Persona de Prueba", taxId: "00000000T", address: "Calle Inventada 1", postalCode: "00000", city: "Ejemplo", country: "ES" } : { name: "@alias", taxId: "", address: "", postalCode: "", city: "", country: "ES" };
        expect(kindFor(who, c.total)).toBe(c.expect);
      } else if (c.kind === "totals") {
        expect(invoiceTotals([{ concept: "x", baseCents: c.base, vatBps: 2100 }])).toEqual({ baseCents: c.base, vatCents: c.vat, totalCents: c.total });
        expect(withVat(c.base)).toBe(c.total);
      } else if (c.kind === "redsys") expect(redsysSignature(TEST.secretKey, c.order, c.params)).toBe(c.signature);
      else {
        const { entries } = parseNorma43(statement(q43("261207", "2", c.amount, c.concept)));
        const res = matchTransfers(entries, [{ code: c.code, amountCents: c.due }]);
        expect(res.matched.length).toBe(c.expect === "matched" ? 1 : 0);
        expect(res.wrongAmount.length).toBe(c.expect === "wrongAmount" ? 1 : 0);
      }
    });
  }
});

describe("Piezas puras", () => {
  it("el IBAN se normaliza, se enmascara y se lee en bloques", () => {
    expect(normalizeIban(" es91 2100-0418 4502 0005 1332 ")).toBe("ES9121000418450200051332");
    expect(prettyIban("ES9121000418450200051332")).toBe("ES91 2100 0418 4502 0005 1332");
    expect(maskIban("ES", "1332")).not.toMatch(/2100|0418|4502/);
  });

  it("numeración, trimestre y tope de la simplificada", () => {
    expect(invoiceCode("A", 2026, 7)).toBe("A-2026-000007");
    expect(quarterOf("2026-12-07")).toBe("2026-T4");
    expect(quarterOf("2027-01-01")).toBe("2027-T1");
    expect(SIMPLIFIED_MAX_CENTS).toBe(40_000);
  });

  it("la huella de una factura cambia con cualquier dato y con la anterior", () => {
    const f = { code: "A-2026-000001", issuedAt: "2026-12-07T10:00:00.000Z", issuerTaxId: "B00000000", customerTaxId: "", baseCents: 9900, vatCents: 2079, totalCents: 11979, prevHash: null };
    const h = invoiceHash(f);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(invoiceHash({ ...f })).toBe(h);
    for (const change of [{ totalCents: 11980 }, { code: "A-2026-000002" }, { customerTaxId: "00000000T" }, { prevHash: "a".repeat(64) }, { issuedAt: "2026-12-07T10:00:00.001Z" }]) expect(invoiceHash({ ...f, ...change })).not.toBe(h);
  });

  it("el contrato dice lo que la casa no hace, sin promesas, y es el mismo texto para las mismas entradas", () => {
    for (const role of ["member", "professional"] as const) {
      const text = buildContract({ issuer: DEMO_ISSUER, role, alias: "alias.prueba", date: "2026-12-07" });
      expect(text).toBe(buildContract({ issuer: DEMO_ISSUER, role, alias: "alias.prueba", date: "2026-12-07" }));
      expect(text).toContain(CONTRACT_VERSION);
      expect(text).toContain(DEMO_ISSUER.taxId);
      expect(text).toMatch(/no pone\s+precio, no reserva, no negocia y no cobra encuentros/);
      expect(text).toMatch(/mayores de 18 años/);
      expect(text).toMatch(/desistir en 14 días/);
      expect(text).not.toMatch(/inhackeable|100 ?% segur|garantizamos|seguridad absoluta/i);
      expect(documentHash(text)).not.toBe(documentHash(buildContract({ issuer: DEMO_ISSUER, role, alias: "otra.persona", date: "2026-12-07" })));
      expect(contractClauses(role).length).toBeGreaterThanOrEqual(9);
    }
    // La Amante: lo suyo es suyo, y la casa no cobra por sus encuentros.
    const pro = buildContract({ issuer: DEMO_ISSUER, role: "professional", alias: "a", date: "2026-12-07" });
    expect(pro).toMatch(/20 %/);
    expect(pro).toMatch(/retirar/);
  });

  it("la orden de domiciliación lleva el texto SEPA y nunca el IBAN entero", () => {
    const iban = "ES9121000418450200051332";
    const text = buildMandate({ issuer: DEMO_ISSUER, reference: "AFR-20261207-ABCDEF0123", holder: "Persona de Prueba", country: "ES", ibanLast4: "1332", ibanSha256: documentHash(iban), recurrent: true, date: "2026-12-07", alias: "alias.prueba" });
    expect(text).toContain(MANDATE_AUTHORIZATION);
    expect(text).toMatch(/ocho semanas/);
    expect(text).toContain("1332");
    expect(text.replace(/\s/g, "")).not.toContain(iban);
    expect(text).not.toContain("2100");
    expect(mandateReference(leo, new Date("2026-12-07T00:00:00Z"))).toMatch(/^[A-Z0-9-]{6,35}$/);
  });

  it("una aceptación manipulada no pasa la comprobación", () => {
    const secret = sessionSecret();
    const hash = documentHash("texto");
    const at = "2026-12-07T10:00:00.000Z";
    const signature = acceptanceSignature(hash, leo, at);
    const seal = acceptanceSeal(secret, "contrato", hash, signature);
    expect(verifyAcceptance(secret, "contrato", { hash, userId: leo, at, signature, seal, document: "texto" })).toBe(true);
    expect(verifyAcceptance(secret, "contrato", { hash, userId: adrian, at, signature, seal })).toBe(false);
    expect(verifyAcceptance(secret, "mandato", { hash, userId: leo, at, signature, seal })).toBe(false);
    expect(verifyAcceptance(secret, "contrato", { hash, userId: leo, at, signature, seal, document: "otro texto" })).toBe(false);
    expect(verifyAcceptance(new Uint8Array(32), "contrato", { hash, userId: leo, at, signature, seal })).toBe(false);
  });
});

describe("TPV virtual (Redsys): tarjeta y Bizum", () => {
  it("sin las claves del banco no existe: en demostración no se ofrece ni se llama a nadie", () => {
    expect(redsysConfig()).toBeNull();
    expect(bizumEnabled()).toBe(false);
  });

  it("la referencia de un cobro sirve de número de pedido", () => {
    expect(validOrder(DEMO_BILLING.adrianCode())).toBe(true);
    expect(validOrder("ABCD12345678")).toBe(false);
    expect(validOrder("2612K7P4M2QXZ")).toBe(false);
  });

  it("el formulario va al banco, firmado; Bizum se pide con «z» y la tarjeta sin ese campo", () => {
    const base = { order: "2612K7P4M2QX", amountCents: 11979, description: "AFRODITAS", notifyUrl: "https://example.com/n", okUrl: "https://example.com/ok", koUrl: "https://example.com/ko" };
    const bizum = buildRedsysForm(TEST, { ...base, method: "bizum" });
    const card = buildRedsysForm({ ...TEST, env: "live" }, { ...base, method: "tarjeta" });
    expect(bizum.action).toBe(REDSYS_URL.test);
    expect(card.action).toBe("https://sis.redsys.es/sis/realizarPago");
    const read = (b64: string) => JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as Record<string, string>;
    expect(read(bizum.fields.Ds_MerchantParameters)).toMatchObject({ DS_MERCHANT_PAYMETHODS: "z", DS_MERCHANT_AMOUNT: "11979", DS_MERCHANT_CURRENCY: "978", DS_MERCHANT_ORDER: "2612K7P4M2QX" });
    expect(read(card.fields.Ds_MerchantParameters).DS_MERCHANT_PAYMETHODS).toBeUndefined();
    expect(bizum.fields.Ds_Signature).toBe(redsysSignature(TEST.secretKey, "2612K7P4M2QX", bizum.fields.Ds_MerchantParameters));
    expect(() => buildRedsysForm(TEST, { ...base, method: "bizum", amountCents: 0 })).toThrow();
    expect(() => buildRedsysForm(TEST, { ...base, method: "bizum", order: "mal" })).toThrow();
  });

  it("un aviso solo vale con la firma del comercio: autorizado, denegado, manipulado y de otra clave", () => {
    const ok = verifyRedsysNotification(TEST, notice({ Ds_Order: "2612K7P4M2QX", Ds_Amount: "11979", Ds_Response: "0000", Ds_MerchantCode: "999008881" }));
    expect(ok).toEqual({ order: "2612K7P4M2QX", amountCents: 11979, responseCode: "0000", authorized: true, merchantCode: "999008881" });
    expect(verifyRedsysNotification(TEST, notice({ Ds_Order: "2612K7P4M2QX", Ds_Amount: "11979", Ds_Response: "0190", Ds_MerchantCode: "999008881" }))?.authorized).toBe(false);
    expect(verifyRedsysNotification(TEST, notice({ Ds_Order: "2612K7P4M2QX", Ds_Amount: "11979", Ds_Response: "9915", Ds_MerchantCode: "999008881" }))?.authorized).toBe(false);
    const good = notice({ Ds_Order: "2612K7P4M2QX", Ds_Amount: "11979", Ds_Response: "0000", Ds_MerchantCode: "999008881" });
    // Mismo aviso con el importe cambiado y la firma vieja.
    const forged = { ...good, Ds_MerchantParameters: Buffer.from(JSON.stringify({ Ds_Order: "2612K7P4M2QX", Ds_Amount: "1", Ds_Response: "0000", Ds_MerchantCode: "999008881" })).toString("base64") };
    expect(verifyRedsysNotification(TEST, forged)).toBeNull();
    expect(verifyRedsysNotification(TEST, notice({ Ds_Order: "2612K7P4M2QX", Ds_Amount: "11979", Ds_Response: "0000" }, Buffer.alloc(24, 7).toString("base64")))).toBeNull();
    expect(verifyRedsysNotification(TEST, { ...good, Ds_SignatureVersion: "OTRA" })).toBeNull();
    expect(verifyRedsysNotification(TEST, { ...good, Ds_Signature: "" })).toBeNull();
    expect(verifyRedsysNotification(TEST, {})).toBeNull();
  });

  it("el aviso del banco no depende de ninguna sesión y la ida al banco sí", () => {
    const notify = readFileSync(new URL("../src/app/api/payments/redsys/notify/route.ts", import.meta.url), "utf8");
    const start = readFileSync(new URL("../src/app/api/payments/redsys/start/route.ts", import.meta.url), "utf8");
    expect(notify).toMatch(/verifyRedsysNotification/);
    expect(notify).not.toMatch(/getViewer/);
    expect(notify).toMatch(/n\.amountCents/);
    expect(start).toMatch(/getViewer/);
    expect(start).toMatch(/getOpenPayment\(viewer\.id/);
    expect(start).not.toMatch(/formData\(\)\)\.get\("amount/);
  });
});

describe("Extracto del banco (Cuaderno 43)", () => {
  it("lee solo los abonos, con su fecha, su importe y su concepto", () => {
    const file = statement(q43("261205", "2", 11979, "TRANSFERENCIA DE NICO 2612DEMA0002"), q43("261206", "1", 4500, "COMISION MANTENIMIENTO"), q43("261207", "2", 5445, "2612 DEMA 0001"));
    const { entries, skipped } = parseNorma43(file);
    expect(skipped).toBe(0);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ date: "2026-12-05", amountCents: 11979 });
    expect(entries[0]!.text).toContain("2612DEMA0002");
    expect(entries[1]).toMatchObject({ date: "2026-12-07", amountCents: 5445 });
  });

  it("un fichero que no es un extracto no produce abonos", () => {
    expect(parseNorma43("hola\nesto no es un Q43\n").entries).toHaveLength(0);
    expect(parseNorma43("").entries).toHaveLength(0);
    expect(parseNorma43("22 línea corta").entries).toHaveLength(0);
  });

  it("un abono paga un solo cobro, aunque dos lleven la misma referencia en el texto", () => {
    const { entries } = parseNorma43(statement(q43("261207", "2", 5445, "2612AAAA0001")));
    const res = matchTransfers(entries, [{ code: "2612AAAA0001", amountCents: 5445 }, { code: "2612AAAA0001", amountCents: 5445 }]);
    expect(res.matched).toHaveLength(1);
  });
});

describe("Quién factura", () => {
  it("en demostración es una sociedad inventada, con una cuenta que no existe", () => {
    const i = issuer();
    expect(i.demo).toBe(true);
    expect(i.taxId).toBe("B00000000");
    expect(validIban(i.iban)).toBe(false);
    expect(i.missing).toEqual([]);
  });

  it("en el repositorio no hay un NIF de sociedad ni un IBAN que no sean los de ejemplo", () => {
    // El repositorio es público: los datos de la sociedad viven en variables de entorno.
    // Un IBAN solo cuenta si su control es válido: los de los casos de prueba, mal a propósito, no son de nadie.
    const real = (hit: string) => !/^ES/.test(hit) || validIban(hit);
    const allowed = new Set(["B00000000", "ES0000000000000000000000", "ES9121000418450200051332"]);
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name.startsWith(".")) continue;
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(ts|tsx|md|sql|mjs|json|jsonl|py|css)$/.test(name) && name !== "package-lock.json") {
          const text = readFileSync(path, "utf8");
          for (const m of text.matchAll(/\b[ABJ]\d{8}\b|\bES\d{2}(?:[ -]?\d{4}){5}\b/g)) if (!allowed.has(m[0].replace(/[ -]/g, "")) && real(m[0])) found.push(`${path}: ${m[0]}`);
        }
      }
    };
    const root = new URL("..", import.meta.url).pathname;
    for (const dir of ["src", "docs", "db", "scripts", "eval", "tests", "worker", "n8n"]) walk(join(root, dir));
    for (const file of ["CLAUDE.md", "MEMORY.md", "SECURITY.md", "DESIGN_SYSTEM.md"]) {
      const text = readFileSync(join(root, file), "utf8");
      for (const m of text.matchAll(/\b[ABJ]\d{8}\b|\bES\d{2}(?:[ -]?\d{4}){5}\b/g)) if (!allowed.has(m[0].replace(/[ -]/g, "")) && real(m[0])) found.push(`${file}: ${m[0]}`);
    }
    expect(found).toEqual([]);
  });
});

describe("Permisos", () => {
  it("cada persona gestiona lo suyo y solo dirección factura", () => {
    expect(can("member", "billing.own")).toBe(true);
    expect(can("professional", "billing.own")).toBe(true);
    expect(can("admin", "billing.own")).toBe(false);
    expect(can("admin", "billing.manage")).toBe(true);
    expect(can("member", "billing.manage")).toBe(false);
    expect(can("professional", "billing.manage")).toBe(false);
  });

  it("toda acción de facturación pasa por guard() con su permiso", () => {
    const src = readFileSync(new URL("../src/app/invoice-actions.ts", import.meta.url), "utf8");
    const actions = src.split(/\nexport async function /).slice(1);
    expect(actions.length).toBeGreaterThanOrEqual(12);
    const manage = ["prepareInvoice", "issueDraft", "removeDraft", "rectify", "markPaymentReceived", "reconcileStatement"];
    for (const a of actions) {
      const name = a.slice(0, a.indexOf("("));
      expect(a, name).toMatch(manage.includes(name) ? /await guard\("billing\.manage"/ : /await guard\("billing\.own"/);
    }
    // La descarga de cuentas completas: solo dirección y con apunte.
    const csv = readFileSync(new URL("../src/app/api/admin/mandatos/route.ts", import.meta.url), "utf8");
    expect(csv).toMatch(/can\(viewer\.role, "billing\.manage"\)/);
    expect(csv).toMatch(/audit\(viewer\.id, "mandates\.exported"/);
  });
});

describe("Facturas", () => {
  it("la demostración trae dos emitidas, encadenadas e intactas, y un borrador sin número", async () => {
    const all = await listInvoices();
    const issued = all.filter((f) => f.status === "issued").sort((a, b) => a.number! - b.number!);
    const drafts = all.filter((f) => f.status === "draft");
    expect(issued.length).toBe(2);
    expect(issued.every((f) => f.intact === true && f.kind === "completa")).toBe(true);
    expect(issued[1]!.prevHash).toBe(issued[0]!.hash);
    expect(issued[0]!.prevHash).toBeNull();
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ code: null, number: null, hash: null, intact: null });
  });

  it("cada persona lee solo sus facturas emitidas; un borrador es cosa de dirección", async () => {
    const mine = await listUserInvoices(leo);
    expect(mine.length).toBe(2);
    expect(await listUserInvoices(adrian)).toEqual([]);
    expect(await getInvoice(DEMO_BILLING.invoiceFirst, { id: leo, role: "member" })).not.toBeNull();
    expect(await getInvoice(DEMO_BILLING.invoiceFirst, { id: adrian, role: "member" })).toBeNull();
    expect(await getInvoice(DEMO_BILLING.invoiceFirst, { id: valeria, role: "professional" })).toBeNull();
    expect(await getInvoice(DEMO_BILLING.invoiceDraft, { id: leo, role: "member" })).toBeNull();
    expect(await getInvoice(DEMO_BILLING.invoiceDraft, { id: admin, role: "admin" })).not.toBeNull();
  });

  it("emitir da el siguiente número, sin huecos, y la huella que guarda la base es la que calcula el código", async () => {
    const before = await counter("A");
    const res = await issueInvoice(DEMO_BILLING.invoiceDraft);
    expect(res).toEqual({ ok: true, code: invoiceCode("A", year, before + 1) });
    expect(await counter("A")).toBe(before + 1);
    const f = (await getInvoice(DEMO_BILLING.invoiceDraft, { id: admin, role: "admin" }))!;
    expect(f).toMatchObject({ status: "issued", number: before + 1, intact: true, kind: "completa" });
    const prev = await q1<{ hash: string }>(`SELECT hash FROM invoices WHERE series = 'A' AND year = $1 AND number = $2`, [year, before]);
    expect(f.prevHash).toBe(prev?.hash ?? null);
    // Emitir otra vez lo mismo, o algo que no existe, no gasta número.
    expect(await issueInvoice(DEMO_BILLING.invoiceDraft)).toEqual({ ok: false, reason: "missing" });
    expect(await issueInvoice(uid(999999))).toEqual({ ok: false, reason: "missing" });
    expect(await counter("A")).toBe(before + 1);
  });

  it("tocar una factura emitida por fuera se nota", async () => {
    const before = (await getInvoice(DEMO_BILLING.invoiceFirst, { id: admin, role: "admin" }))!;
    await q(`UPDATE invoices SET base_cents = base_cents - 100, total_cents = total_cents - 100 WHERE id = $1::uuid`, [DEMO_BILLING.invoiceFirst]);
    expect((await getInvoice(DEMO_BILLING.invoiceFirst, { id: admin, role: "admin" }))!.intact).toBe(false);
    await q(`UPDATE invoices SET base_cents = $2, total_cents = $3 WHERE id = $1::uuid`, [DEMO_BILLING.invoiceFirst, before.baseCents, before.totalCents]);
    expect((await getInvoice(DEMO_BILLING.invoiceFirst, { id: admin, role: "admin" }))!.intact).toBe(true);
  });

  it("una emitida no se borra; la base no admite una emitida sin número ni un borrador con él", async () => {
    expect(await deleteDraft(DEMO_BILLING.invoiceFirst)).toBe(false);
    await expect(q(`UPDATE invoices SET status = 'draft' WHERE id = $1::uuid`, [DEMO_BILLING.invoiceFirst])).rejects.toThrow();
    await expect(q(`UPDATE invoices SET number = NULL WHERE id = $1::uuid`, [DEMO_BILLING.invoiceFirst])).rejects.toThrow();
    await expect(q(`UPDATE invoices SET total_cents = total_cents + 1 WHERE id = $1::uuid`, [DEMO_BILLING.invoiceFirst])).rejects.toThrow();
    await expect(q(`UPDATE invoices SET number = 1 WHERE id = $1::uuid`, [DEMO_BILLING.invoiceSecond])).rejects.toThrow();
  });

  it("dos emisiones a la vez reciben números distintos y seguidos", async () => {
    const a = await createDraft(admin, { source: "libre", alias: "leo.park", concept: "Concepto de prueba uno", baseCents: 1000 }, today, pay);
    const b = await createDraft(admin, { source: "libre", alias: "leo.park", concept: "Concepto de prueba dos", baseCents: 2000 }, today, pay);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    const before = await counter("A");
    const [ra, rb] = await Promise.all([issueInvoice(a.id), issueInvoice(b.id)]);
    expect(ra.ok && rb.ok).toBe(true);
    if (!ra.ok || !rb.ok) return;
    expect([ra.code, rb.code].sort()).toEqual([invoiceCode("A", year, before + 1), invoiceCode("A", year, before + 2)]);
    expect(await counter("A")).toBe(before + 2);
    const numbers = (await q<{ number: number }>(`SELECT number FROM invoices WHERE series = 'A' AND year = $1 ORDER BY number`, [year])).map((r) => r.number);
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
  });

  it("sin datos fiscales: simplificada hasta 400 € con IVA; por encima no se emite hasta que la persona los dé", async () => {
    expect(await getBillingProfile(bruno)).toBeNull();
    const small = await createDraft(admin, { source: "libre", alias: "bruno.s", concept: "Concepto pequeño de prueba", baseCents: 10_000 }, today, pay);
    const big = await createDraft(admin, { source: "libre", alias: "bruno.s", concept: "Concepto grande de prueba", baseCents: 40_000 }, today, pay);
    expect(small.ok && big.ok).toBe(true);
    if (!small.ok || !big.ok) return;
    expect((await issueInvoice(small.id)).ok).toBe(true);
    expect(await getInvoice(small.id, { id: admin, role: "admin" })).toMatchObject({ kind: "simplificada", intact: true });
    const before = await counter("A");
    expect(await issueInvoice(big.id)).toEqual({ ok: false, reason: "customer" });
    expect(await counter("A")).toBe(before);
    await saveBillingProfile(bruno, { legalName: "Bruno Ejemplo Prueba", taxId: "00000000T", address: "Calle Inventada 3", postalCode: "00000", city: "Ejemplo", country: "ES" });
    expect((await issueInvoice(big.id)).ok).toBe(true);
    const issued = (await getInvoice(big.id, { id: admin, role: "admin" }))!;
    // Al emitir se copian los datos que la persona tiene en ese momento.
    expect(issued).toMatchObject({ kind: "completa", intact: true });
    expect(issued.customer).toMatchObject({ name: "Bruno Ejemplo Prueba", taxId: "00000000T" });
  });

  it("no se factura dos veces lo mismo, ni un pedido sin cobrar, ni un paquete que no es de esa persona", async () => {
    expect(await createDraft(admin, { source: "plan", orderId: DEMO_FINANCE.orderPaid }, today, pay)).toEqual({ ok: false, reason: "duplicate" });
    expect(await createDraft(admin, { source: "plan", orderId: DEMO_FINANCE.orderRequested }, today, pay)).toEqual({ ok: false, reason: "order" });
    expect(await createDraft(admin, { source: "paquete", alias: "valeria.noir", planId: "oro", period: today.slice(0, 7) }, today, pay)).toEqual({ ok: false, reason: "plan" });
    expect(await createDraft(admin, { source: "paquete", alias: "nadie.existe", planId: "oro", period: today.slice(0, 7) }, today, pay)).toEqual({ ok: false, reason: "customer" });
    expect(await createDraft(admin, { source: "libre", alias: "leo.park", concept: "Importe imposible", baseCents: 0 }, today, pay)).toEqual({ ok: false, reason: "amount" });
    const first = await createDraft(admin, { source: "paquete", alias: "leo.park", planId: "portal-rojo", period: "2026-11" }, today, pay);
    expect(first.ok).toBe(true);
    expect(await createDraft(admin, { source: "paquete", alias: "leo.park", planId: "portal-rojo", period: "2026-11" }, today, pay)).toEqual({ ok: false, reason: "duplicate" });
    if (first.ok) expect(await deleteDraft(first.id)).toBe(true);
    expect((await billableOrders()).every((b) => b.orderId !== DEMO_FINANCE.orderPaid)).toBe(true);
  });

  it("una emitida se corrige con una rectificativa, en su propia serie y en negativo, una sola vez", async () => {
    const before = await counter("R");
    const res = await rectifyInvoice(admin, DEMO_BILLING.invoiceSecond, "Error en el concepto");
    expect(res).toEqual({ ok: true, code: invoiceCode("R", year, before + 1) });
    const original = (await getInvoice(DEMO_BILLING.invoiceSecond, { id: admin, role: "admin" }))!;
    expect(original.rectified).toBe(true);
    expect(original.intact).toBe(true);
    const rect = (await listInvoices()).find((f) => f.rectifiesId === DEMO_BILLING.invoiceSecond)!;
    expect(rect).toMatchObject({ kind: "rectificativa", series: "R", status: "issued", baseCents: -original.baseCents, vatCents: -original.vatCents, totalCents: -original.totalCents, rectifiesCode: original.code, intact: true });
    expect(await rectifyInvoice(admin, DEMO_BILLING.invoiceSecond, "Otra vez")).toEqual({ ok: false, reason: "already" });
    expect(await rectifyInvoice(admin, rect.id, "Rectificar la rectificativa")).toEqual({ ok: false, reason: "missing" });
    expect(await counter("R")).toBe(before + 1);
    // Su destinatario también la ve.
    expect((await listUserInvoices(leo)).some((f) => f.id === rect.id)).toBe(true);
  });

  it("el IVA por trimestre es la suma de lo emitido, rectificativas incluidas", async () => {
    const rows = await q<{ base: number; vat: number }>(`SELECT sum(base_cents)::int AS base, sum(vat_cents)::int AS vat FROM invoices WHERE status = 'issued'`);
    const quarters = await vatByQuarter();
    expect(quarters.reduce((s, x) => s + x.baseCents, 0)).toBe(rows[0]!.base);
    expect(quarters.reduce((s, x) => s + x.vatCents, 0)).toBe(rows[0]!.vat);
    expect(quarters.every((x) => /^\d{4}-T[1-4]$/.test(x.quarter))).toBe(true);
  });
});

describe("Cobros", () => {
  it("cada persona ve lo que debe, con el importe que pone el servidor", async () => {
    const due = await payablesOf(adrian);
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ purpose: "plan", orderId: DEMO_FINANCE.orderAccepted, baseCents: 4500, totalCents: 5445, payment: { code: DEMO_BILLING.adrianCode(), method: "transferencia" } });
    expect(await payablesOf(mateo)).toEqual([]);
    expect((await payablesOf(nico))[0]).toMatchObject({ purpose: "paquete", planId: "oro", totalCents: withVat(PLANS.oro.monthlyCents) });
    expect((await pendingTransfers()).map((p) => p.code).sort()).toEqual([DEMO_BILLING.adrianCode(), DEMO_BILLING.requestCode()].sort());
  });

  it("nadie abre, ve ni anula el cobro de otra persona", async () => {
    expect(await openPayment(leo, { purpose: "plan", orderId: DEMO_FINANCE.orderAccepted }, "transferencia")).toBeNull();
    expect(await openPayment(mateo, { purpose: "paquete", planId: "oro" }, "transferencia")).toBeNull();
    expect(await getOpenPayment(leo, DEMO_BILLING.adrianCode())).toBeNull();
    expect(await getOpenPayment(adrian, DEMO_BILLING.adrianCode())).toMatchObject({ amountCents: 5445 });
    expect(await cancelPayment(leo, DEMO_BILLING.adrianCode())).toBe(false);
    // Volver a abrirlo devuelve el mismo cobro: no hay dos referencias vivas para lo mismo.
    expect(await openPayment(adrian, { purpose: "plan", orderId: DEMO_FINANCE.orderAccepted }, "transferencia")).toMatchObject({ code: DEMO_BILLING.adrianCode(), amountCents: 5445 });
    expect((await listPayments()).filter((p) => p.status === "pending" && p.alias === "adrian.m")).toHaveLength(1);
  });

  it("un importe distinto no cobra nada; el exacto cobra una sola vez y confirma el pedido", async () => {
    const code = DEMO_BILLING.adrianCode();
    expect(await settlePayment(code, "extracto", "Q43", 5400)).toEqual({ ok: false, reason: "amount" });
    expect((await q1<{ status: string }>(`SELECT status FROM pleasure_orders WHERE id = $1::uuid`, [DEMO_FINANCE.orderAccepted]))!.status).toBe("accepted");
    const [a, b] = await Promise.all([settlePayment(code, "extracto", "Q43 uno", 5445), settlePayment(code, "tpv", "Redsys 0000", 5445)]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    const won = (a.ok ? a : b) as Extract<typeof a, { ok: true }>;
    expect(won).toMatchObject({ userId: adrian, purpose: "plan", proId: uid(11), orderId: DEMO_FINANCE.orderAccepted });
    expect((await q1<{ status: string }>(`SELECT status FROM pleasure_orders WHERE id = $1::uuid`, [DEMO_FINANCE.orderAccepted]))!.status).toBe("paid");
    expect(await settlePayment(code, "manual", "otra vez")).toEqual({ ok: false, reason: "missing" });
    expect(await payablesOf(adrian)).toEqual([]);

    // Después del cobro: aviso a quien pagó y a la Amante, y el borrador de la factura preparado. Una sola vez.
    await afterSettled(won, code, "extracto", admin);
    await afterSettled(won, code, "extracto", admin);
    const drafts = (await listInvoices()).filter((f) => f.source === "plan" && f.sourceRef === DEMO_FINANCE.orderAccepted);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ status: "draft", userId: adrian, totalCents: 5445, paymentRef: code });
    expect((await q<{ id: string }>(`SELECT id FROM notifications WHERE user_id = $1::uuid AND kind = 'billing' AND title = 'Cobro confirmado'`, [uid(11)])).length).toBeGreaterThanOrEqual(1);
  });

  it("cobrar un paquete lo activa 30 días y deja su borrador", async () => {
    const code = DEMO_BILLING.requestCode();
    const res = await settlePayment(code, "manual", "Transferencia del 7 de diciembre");
    expect(res).toMatchObject({ ok: true, userId: nico, purpose: "paquete", planId: "oro" });
    const m = await getMembership(nico);
    expect(m?.plan.id).toBe("oro");
    expect(m?.active).toBe(true);
    if (res.ok) await afterSettled(res, code, "manual", admin);
    const draft = (await listInvoices()).find((f) => f.source === "paquete" && f.userId === nico);
    expect(draft).toMatchObject({ status: "draft", baseCents: PLANS.oro.monthlyCents, totalCents: withVat(PLANS.oro.monthlyCents) });
    expect(draft!.lines[0]!.concept).toMatch(/cuota mensual de uso de la plataforma/);
    expect(await payablesOf(nico)).toEqual([]);
  });

  it("si el pedido se canceló mientras llegaba el dinero, el cobro queda apuntado y avisa de que hay que devolverlo", async () => {
    expect((await decideOrder(valeria, DEMO_FINANCE.orderRequested, true)).ok).toBe(true);
    const p = await openPayment(bruno, { purpose: "plan", orderId: DEMO_FINANCE.orderRequested }, "transferencia");
    expect(p).toMatchObject({ amountCents: withVat(6000) });
    expect((await cancelOrderByMember(bruno, DEMO_FINANCE.orderRequested)).ok).toBe(true);
    expect(await settlePayment(p!.code, "extracto", "Q43", withVat(6000))).toEqual({ ok: false, reason: "stale" });
    expect((await listPayments()).find((x) => x.code === p!.code)).toMatchObject({ status: "paid", settledVia: "extracto" });
  });

  it("anular la referencia es cosa de quien paga, y solo mientras está abierta", async () => {
    await q(`INSERT INTO membership_requests (user_id, plan) VALUES ($1::uuid, 'ultra')`, [mateo]);
    const p = await openPayment(mateo, { purpose: "paquete", planId: "ultra" }, "transferencia");
    expect(p).toMatchObject({ amountCents: withVat(PLANS.ultra.monthlyCents) });
    expect(p!.code).toMatch(/^[0-9]{4}[0-9A-HJ-NP-Z]{8}$/);
    expect(await cancelPayment(mateo, p!.code)).toBe(true);
    expect(await cancelPayment(mateo, p!.code)).toBe(false);
    expect(await settlePayment(p!.code, "manual", "tarde")).toEqual({ ok: false, reason: "missing" });
    // Sigue debiéndolo: puede abrir otra referencia, distinta.
    const again = await openPayment(mateo, { purpose: "paquete", planId: "ultra" }, "transferencia");
    expect(again!.code).not.toBe(p!.code);
  });
});

describe("Contrato y domiciliación", () => {
  it("la demostración trae el contrato y la orden de Leo, firmados e intactos", async () => {
    expect(await getAcceptance(leo)).toMatchObject({ version: CONTRACT_VERSION, role: "member", intact: true });
    expect(await getMandate(leo)).toMatchObject({ holder: "Leo Ejemplo Demostración", country: "ES", ibanLast4: "1332", intact: true });
  });

  it("sin contrato no hay orden; la orden guarda la cuenta cifrada y no la enseña", async () => {
    expect(await getAcceptance(adrian)).toBeNull();
    expect(await signMandate(adrian, { holder: "Adrián Ejemplo", iban: "ES9121000418450200051332" })).toEqual({ ok: false, reason: "contract" });
    expect(await acceptContract(adrian)).toBe(true);
    expect(await acceptContract(adrian)).toBe(true); // repetir no cambia la primera aceptación
    const acc = (await getAcceptance(adrian))!;
    expect(acc).toMatchObject({ role: "member", intact: true });
    expect((await q(`SELECT 1 FROM contract_acceptances WHERE user_id = $1::uuid`, [adrian])).length).toBe(1);
    expect(await signMandate(adrian, { holder: "Adrián Ejemplo", iban: "ES9121000418450200051333" })).toEqual({ ok: false, reason: "iban" });
    const signed = await signMandate(adrian, { holder: "Adrián Ejemplo", iban: "ES91 2100 0418 4502 0005 1332" });
    expect(signed.ok).toBe(true);
    expect(await signMandate(adrian, { holder: "Adrián Ejemplo", iban: "DE89370400440532013000" })).toEqual({ ok: false, reason: "exists" });
    const m = (await getMandate(adrian))!;
    expect(m).toMatchObject({ ibanLast4: "1332", intact: true, recurrent: true });
    expect(m.document.replace(/\s/g, "")).not.toContain("ES9121000418450200051332");
    const row = (await q1<{ iban_enc: string }>(`SELECT iban_enc FROM sepa_mandates WHERE user_id = $1::uuid AND revoked_at IS NULL`, [adrian]))!;
    expect(row.iban_enc).toMatch(/^v1\./);
    expect(row.iban_enc).not.toContain("2100");
    // Dirección ve la cuenta enmascarada en pantalla; entera, solo en la descarga para la remesa.
    expect(JSON.stringify(await listMandates())).not.toContain("21000418");
    expect((await exportMandates()).find((x) => x.alias === "adrian.m")!.iban).toBe("ES9121000418450200051332");
  });

  it("una orden tocada por fuera deja de estar intacta", async () => {
    await q(`UPDATE sepa_mandates SET holder = 'Otra Persona', document = replace(document, 'Adrián Ejemplo', 'Otra Persona') WHERE user_id = $1::uuid AND revoked_at IS NULL`, [adrian]);
    expect((await getMandate(adrian))!.intact).toBe(false);
  });

  it("la orden se revoca cuando se quiera, y después se puede firmar otra", async () => {
    expect(await revokeMandate(adrian)).toBe(true);
    expect(await revokeMandate(adrian)).toBe(false);
    expect(await getMandate(adrian)).toBeNull();
    expect((await listMandates()).find((x) => x.alias === "adrian.m")?.revokedAt).not.toBeNull();
    expect((await exportMandates()).some((x) => x.alias === "adrian.m")).toBe(false);
    expect((await signMandate(adrian, { holder: "Adrián Ejemplo", iban: "DE89370400440532013000" })).ok).toBe(true);
    expect((await getMandate(adrian))!.country).toBe("DE");
  });

  it("administración no firma contrato ni orden de usuario", async () => {
    expect(await acceptContract(admin)).toBe(false);
    expect(await signMandate(admin, { holder: "Dirección", iban: "ES9121000418450200051332" })).toEqual({ ok: false, reason: "contract" });
  });
});

describe("Los cobros a mano de siempre cierran el cobro abierto", () => {
  it("si dirección confirma un pedido o activa un paquete a mano, la referencia abierta no se queda esperando", async () => {
    // Mateo sigue debiendo el paquete Ultra, con una referencia abierta (del bloque anterior).
    const open = (await listPayments()).find((p) => p.alias === "mateo_bcn" && p.status === "pending")!;
    expect(open).toMatchObject({ orphan: false });
    const { setMembership } = await import("@/lib/repos/billing");
    expect(await setMembership(mateo, "ultra", 30)).toBe(true);
    expect((await listPayments()).find((p) => p.code === open.code)).toMatchObject({ status: "paid", settledVia: "manual" });
    expect(await settlePayment(open.code, "extracto", "Q43", open.amountCents)).toEqual({ ok: false, reason: "missing" });
  });

  it("un cobro abierto cuyo pedido ya no lo espera sale marcado para dirección", async () => {
    await q(`INSERT INTO membership_requests (user_id, plan) VALUES ($1::uuid, 'oro') ON CONFLICT DO NOTHING`, [bruno]);
    const p = await openPayment(bruno, { purpose: "paquete", planId: "oro" }, "transferencia");
    expect((await listPayments()).find((x) => x.code === p!.code)).toMatchObject({ orphan: false });
    await q(`UPDATE membership_requests SET status = 'dismissed' WHERE user_id = $1::uuid AND status = 'open'`, [bruno]);
    expect((await listPayments()).find((x) => x.code === p!.code)).toMatchObject({ status: "pending", orphan: true });
  });
});
