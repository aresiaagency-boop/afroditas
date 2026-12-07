/**
 * Comprueba el camino entero del TPV virtual (tarjeta y Bizum por Redsys) SIN banco: la ida firmada y el aviso de
 * vuelta, que aquí fabrica el propio guion con la clave del comercio. Sirve para saber que, el día que el banco dé
 * las claves, el código ya hace lo que debe.
 *
 *   BASE_URL=http://localhost:3200 AUTH_SECRET=… DATABASE_URL=… REDSYS_MERCHANT_CODE=999008881 \
 *   REDSYS_SECRET_KEY=sq7HjrUOBfKmC576ILgskD5srU870gJ7 npm run tpv:check
 *
 * Necesita un servidor en modo real, recién sembrado con `npm run db:seed-demo` y arrancado con esas mismas
 * variables de Redsys (la clave de arriba es la pública de pruebas de Redsys: no abre nada) y REDSYS_BIZUM=true.
 * Da por cobrado el pago de ejemplo de la base: solo funciona sobre los datos ficticios. No es para producción.
 * Lo que este guion NO prueba: que el banco acepte el comercio, ni un pago real. Eso solo se ve con el TPV contratado.
 */
import { createCipheriv, createHmac } from "node:crypto";
import { SignJWT } from "jose";
import pg from "pg";

const B = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
for (const name of ["AUTH_SECRET", "DATABASE_URL", "REDSYS_SECRET_KEY", "REDSYS_MERCHANT_CODE"]) {
  if (!process.env[name]) {
    console.error(`Falta ${name}: el mismo valor que usa el servidor que se comprueba.`);
    process.exit(2);
  }
}
const KEY = process.env.REDSYS_SECRET_KEY;
const MERCHANT = process.env.REDSYS_MERCHANT_CODE;
const out = [];
const check = (name, ok, detail = "") => { out.push(ok); console.log(ok ? "PASS" : "FAIL", name, detail ? `— ${detail}` : ""); };
const secret = new TextEncoder().encode(process.env.AUTH_SECRET);
const session = async (id) => `afr_session=${await new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(id).setIssuedAt().setExpirationTime("1h").sign(secret)}; afr_adult=1`;
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const post = (path, headers, body) => fetch(B + path, { method: "POST", redirect: "manual", headers: { origin: B, "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(body) });

// La firma de Redsys, escrita aquí aparte del código de la app: si las dos coinciden, ninguna copia a la otra.
function sign(order, params) {
  const data = Buffer.alloc(Math.ceil(order.length / 8) * 8, 0);
  data.write(order, "utf8");
  const c = createCipheriv("des-ede3-cbc", Buffer.from(KEY, "base64"), Buffer.alloc(8, 0));
  c.setAutoPadding(false);
  return createHmac("sha256", Buffer.concat([c.update(data), c.final()])).update(params, "utf8").digest("base64");
}
const notice = (data, key = sign) => {
  const params = Buffer.from(JSON.stringify(data), "utf8").toString("base64");
  return { Ds_SignatureVersion: "HMAC_SHA256_V1", Ds_MerchantParameters: params, Ds_Signature: key(data.Ds_Order, params).replace(/\+/g, "-").replace(/\//g, "_") };
};

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const adrianId = uid(50);
const orderId = uid(7515);
const pay = await one(`SELECT code, amount_cents FROM payments WHERE user_id = $1 AND order_id = $2 AND status = 'pending'`, [adrianId, orderId]);
if (!pay) {
  console.error("No encuentro el cobro abierto de ejemplo. Este guion solo funciona sobre una base recién sembrada con db:seed-demo.");
  process.exit(2);
}
const code = pay.code;
const amount = pay.amount_cents;
const state = async () => ({ ...(await one(`SELECT status, settled_via, response_code FROM payments WHERE code = $1`, [code])), order: (await one(`SELECT status FROM pleasure_orders WHERE id = $1`, [orderId])).status });
const adrian = await session(adrianId);
const leo = await session(uid(51));

// 1. La pantalla ofrece los medios del TPV
const page = await (await fetch(`${B}/pagos`, { headers: { cookie: adrian } })).text();
check("con el TPV configurado, Pagos ofrece Bizum y tarjeta además de la transferencia", /Pagar con Bizum/.test(page) && /Pagar con tarjeta/.test(page));

// 2. La ida al banco
await db.query(`UPDATE payments SET method = 'transferencia' WHERE code = $1`, [code]);
const asTransfer = await post("/api/payments/redsys/start", { cookie: adrian }, { code });
check("un cobro elegido por transferencia no va al TPV", asTransfer.status === 303 && (asTransfer.headers.get("location") ?? "").includes("/pagos?error="));
await db.query(`UPDATE payments SET method = 'bizum' WHERE code = $1`, [code]);
const anon = await post("/api/payments/redsys/start", {}, { code });
check("sin sesión no hay ida al banco", (anon.headers.get("location") ?? "").endsWith("/entrar"), anon.headers.get("location"));
const other = await post("/api/payments/redsys/start", { cookie: leo }, { code });
check("nadie lleva al banco el cobro de otra persona", other.status === 303 && (other.headers.get("location") ?? "").includes("/pagos?error="));
const go = await post("/api/payments/redsys/start", { cookie: adrian }, { code, amount: "1" });
const html = await go.text();
const field = (name) => html.match(new RegExp(`name="${name}" value="([^"]*)"`))?.[1]?.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))) ?? "";
const sent = JSON.parse(Buffer.from(field("Ds_MerchantParameters"), "base64").toString("utf8") || "{}");
check("la ida es un formulario hacia el TPV de pruebas de Redsys", go.status === 200 && /action="https:\/\/sis-t\.redsys\.es:25443\/sis\/realizarPago"/.test(html), `HTTP ${go.status}`);
check("lleva el importe del servidor (no el del navegador), el pedido, el comercio y Bizum", sent.DS_MERCHANT_AMOUNT === String(amount) && sent.DS_MERCHANT_ORDER === code && sent.DS_MERCHANT_MERCHANTCODE === MERCHANT && sent.DS_MERCHANT_PAYMETHODS === "z" && sent.DS_MERCHANT_CURRENCY === "978", JSON.stringify({ importe: sent.DS_MERCHANT_AMOUNT, pedido: sent.DS_MERCHANT_ORDER }));
check("el aviso y las vueltas apuntan a esta aplicación", /\/api\/payments\/redsys\/notify$/.test(sent.DS_MERCHANT_MERCHANTURL ?? "") && /\/pagos\?pago=ok$/.test(sent.DS_MERCHANT_URLOK ?? "") && /\/pagos\?pago=ko$/.test(sent.DS_MERCHANT_URLKO ?? ""), sent.DS_MERCHANT_MERCHANTURL);
check("la firma del formulario es la que calcula una implementación aparte", field("Ds_Signature") === sign(code, field("Ds_MerchantParameters")) && field("Ds_SignatureVersion") === "HMAC_SHA256_V1");
check("lo que se manda al banco no describe a nadie ni lo que compra", !/susurro|plan de placer|adrian/i.test(JSON.stringify(sent)), sent.DS_MERCHANT_PRODUCTDESCRIPTION);

// 3. Avisos que no deben mover nada
const base = { Ds_Order: code, Ds_Amount: String(amount), Ds_Currency: "978", Ds_MerchantCode: MERCHANT, Ds_Terminal: "1", Ds_TransactionType: "0" };
const forged = await post("/api/payments/redsys/notify", {}, { ...notice({ ...base, Ds_Response: "0000" }), Ds_Signature: "AAAA" });
check("un aviso con la firma mal se rechaza", forged.status === 400 && (await state()).status === "pending", `HTTP ${forged.status}`);
const otherKey = await post("/api/payments/redsys/notify", {}, notice({ ...base, Ds_Response: "0000" }, (o, p) => createHmac("sha256", Buffer.alloc(24, 9)).update(p).digest("base64")));
check("un aviso firmado con otra clave se rechaza", otherKey.status === 400 && (await state()).status === "pending");
const otherShop = await post("/api/payments/redsys/notify", {}, notice({ ...base, Ds_MerchantCode: "111111111", Ds_Response: "0000" }));
check("un aviso de otro comercio se rechaza aunque venga bien firmado", otherShop.status === 400 && (await state()).status === "pending");
const denied = await post("/api/payments/redsys/notify", {}, notice({ ...base, Ds_Response: "0190" }));
const afterDenied = await state();
check("un pago denegado queda apuntado con su código y no cobra nada", denied.status === 200 && afterDenied.status === "pending" && afterDenied.response_code === "0190" && afterDenied.order === "accepted", JSON.stringify(afterDenied));
const cheap = await post("/api/payments/redsys/notify", {}, notice({ ...base, Ds_Amount: "100", Ds_Response: "0000" }));
check("un aviso autorizado por otro importe no da el pedido por cobrado", cheap.status === 200 && (await state()).status === "pending" && (await state()).order === "accepted");

// 4. El aviso bueno, y su repetición
const ok = await post("/api/payments/redsys/notify", {}, notice({ ...base, Ds_Response: "0000", Ds_AuthorisationCode: "123456" }));
const paid = await state();
check("el aviso autorizado y bien firmado cobra el pedido", ok.status === 200 && paid.status === "paid" && paid.settled_via === "tpv" && paid.order === "paid", JSON.stringify(paid));
const again = await post("/api/payments/redsys/notify", {}, notice({ ...base, Ds_Response: "0000", Ds_AuthorisationCode: "123456" }));
const drafts = (await db.query(`SELECT status, total_cents, payment_ref FROM invoices WHERE source = 'plan' AND source_ref = $1`, [orderId])).rows;
check("repetir el mismo aviso no cobra ni factura dos veces", again.status === 200 && drafts.length === 1 && drafts[0].status === "draft" && drafts[0].total_cents === amount && drafts[0].payment_ref === code, JSON.stringify(drafts));
const notes = (await db.query(`SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND kind = 'billing' AND title = 'Pago recibido'`, [adrianId])).rows[0].n;
check("quien pagó recibe un solo aviso", notes === 1, String(notes));
const log = await one(`SELECT count(*)::int AS n FROM audit_log WHERE target = $1 AND action = 'payment.settled'`, [`payment:${code}`]);
check("el cobro queda en la auditoría", log.n === 1, String(log.n));
const late = await post("/api/payments/redsys/start", { cookie: adrian }, { code });
check("un cobro ya cerrado no vuelve al banco", late.status === 303 && (late.headers.get("location") ?? "").includes("/pagos?error="));

await db.end();
console.log(`\n${out.filter(Boolean).length}/${out.length}`);
process.exit(out.every(Boolean) ? 0 : 1);
