import { createCipheriv, createHmac, timingSafeEqual } from "node:crypto";

/**
 * TPV virtual Redsys por redirección: con él un comercio cobra con Bizum y con tarjeta.
 *
 * Bizum para empresas no tiene API propia: es un medio de pago dentro del TPV virtual que se contrata con el banco
 * (en CaixaBank, a través de su adquirente). Se pide enviando `DS_MERCHANT_PAYMETHODS = "z"`.
 *
 * Firma `HMAC_SHA256_V1`, tal como la describen los manuales de integración por redirección de Redsys:
 *  1. La clave del comercio (Base64) se diversifica con el número de pedido: 3DES-CBC, IV de ceros, relleno de ceros.
 *  2. Se firma con HMAC-SHA256 la cadena `Ds_MerchantParameters` (el JSON en Base64).
 *  3. La firma viaja en Base64. En la notificación de vuelta, en Base64 «URL-safe».
 *
 * Este archivo no guarda claves ni llama a nadie: solo construye el formulario y comprueba la notificación.
 */
export const REDSYS_URL = {
  test: "https://sis-t.redsys.es:25443/sis/realizarPago",
  live: "https://sis.redsys.es/sis/realizarPago",
} as const;

export type RedsysConfig = { merchantCode: string; terminal: string; secretKey: string; env: "test" | "live" };
export type RedsysMethod = "bizum" | "tarjeta";
export type RedsysRequest = {
  /** De 4 a 12 caracteres; los cuatro primeros, cifras. */
  order: string;
  /** En céntimos, IVA incluido. */
  amountCents: number;
  method: RedsysMethod;
  description: string;
  notifyUrl: string;
  okUrl: string;
  koUrl: string;
};

const SIGNATURE_VERSION = "HMAC_SHA256_V1";
const EUR = "978";

export function validOrder(order: string): boolean {
  return /^[0-9]{4}[0-9A-Za-z]{0,8}$/.test(order);
}

/** Clave de la operación: la del comercio diversificada con el número de pedido. */
function orderKey(secretKeyB64: string, order: string): Buffer {
  const key = Buffer.from(secretKeyB64, "base64");
  if (key.length !== 24) throw new Error("La clave de Redsys no tiene el tamaño esperado (24 bytes en Base64).");
  const data = Buffer.alloc(Math.ceil(order.length / 8) * 8, 0);
  data.write(order, "utf8");
  const cipher = createCipheriv("des-ede3-cbc", key, Buffer.alloc(8, 0));
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(data), cipher.final()]);
}

export function redsysSignature(secretKeyB64: string, order: string, merchantParameters: string): string {
  return createHmac("sha256", orderKey(secretKeyB64, order)).update(merchantParameters, "utf8").digest("base64");
}

/** Los tres campos del formulario que el navegador de la persona envía a Redsys. */
export function buildRedsysForm(config: RedsysConfig, r: RedsysRequest): { action: string; fields: { Ds_SignatureVersion: string; Ds_MerchantParameters: string; Ds_Signature: string } } {
  if (!validOrder(r.order)) throw new Error("Número de pedido no válido para Redsys.");
  if (!Number.isInteger(r.amountCents) || r.amountCents <= 0) throw new Error("Importe no válido.");
  const params: Record<string, string> = {
    DS_MERCHANT_AMOUNT: String(r.amountCents),
    DS_MERCHANT_ORDER: r.order,
    DS_MERCHANT_MERCHANTCODE: config.merchantCode,
    DS_MERCHANT_CURRENCY: EUR,
    DS_MERCHANT_TRANSACTIONTYPE: "0",
    DS_MERCHANT_TERMINAL: config.terminal,
    DS_MERCHANT_MERCHANTURL: r.notifyUrl,
    DS_MERCHANT_URLOK: r.okUrl,
    DS_MERCHANT_URLKO: r.koUrl,
    DS_MERCHANT_PRODUCTDESCRIPTION: r.description.slice(0, 125),
  };
  // «z» pide Bizum. Sin el campo, el TPV ofrece tarjeta.
  if (r.method === "bizum") params.DS_MERCHANT_PAYMETHODS = "z";
  const merchantParameters = Buffer.from(JSON.stringify(params), "utf8").toString("base64");
  return {
    action: REDSYS_URL[config.env],
    fields: { Ds_SignatureVersion: SIGNATURE_VERSION, Ds_MerchantParameters: merchantParameters, Ds_Signature: redsysSignature(config.secretKey, r.order, merchantParameters) },
  };
}

export type RedsysNotification = { order: string; amountCents: number; responseCode: string; authorized: boolean; merchantCode: string };

/**
 * Comprueba la notificación que Redsys envía al servidor. Devuelve `null` si la firma no coincide o falta algo:
 * una notificación sin firma válida no mueve nada.
 */
export function verifyRedsysNotification(config: RedsysConfig, body: { Ds_SignatureVersion?: string; Ds_MerchantParameters?: string; Ds_Signature?: string }): RedsysNotification | null {
  if (body.Ds_SignatureVersion !== SIGNATURE_VERSION || !body.Ds_MerchantParameters || !body.Ds_Signature) return null;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(decodeURIComponent(Buffer.from(body.Ds_MerchantParameters, "base64").toString("utf8"))) as Record<string, unknown>;
  } catch {
    return null;
  }
  const order = String(data.Ds_Order ?? data.DS_ORDER ?? "");
  if (!validOrder(order)) return null;
  let expected: Buffer;
  try {
    expected = Buffer.from(redsysSignature(config.secretKey, order, body.Ds_MerchantParameters), "base64");
  } catch {
    return null;
  }
  const given = Buffer.from(body.Ds_Signature.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const responseCode = String(data.Ds_Response ?? data.DS_RESPONSE ?? "");
  const code = Number(responseCode);
  return {
    order,
    amountCents: Number(data.Ds_Amount ?? data.DS_AMOUNT ?? 0),
    responseCode,
    // De 0000 a 0099: operación autorizada.
    authorized: /^\d{1,4}$/.test(responseCode) && code >= 0 && code <= 99,
    merchantCode: String(data.Ds_MerchantCode ?? data.DS_MERCHANTCODE ?? ""),
  };
}
