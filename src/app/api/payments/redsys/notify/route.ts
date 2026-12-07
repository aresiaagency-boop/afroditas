import { NextResponse, type NextRequest } from "next/server";
import { afterSettled } from "@/lib/billing/after-payment";
import { verifyRedsysNotification } from "@/lib/integrations/redsys";
import { redsysConfig } from "@/lib/integrations/redsys-config";
import { audit } from "@/lib/repos/admin";
import { failPayment, settlePayment } from "@/lib/repos/payments";

/**
 * El aviso del banco: Redsys llama aquí, de servidor a servidor, cuando un pago termina.
 * No hay sesión: lo único que da validez al aviso es su firma, calculada con la clave del comercio.
 * Un aviso sin firma válida, de otro comercio o con otro importe no mueve nada.
 */
export async function POST(req: NextRequest) {
  const config = redsysConfig();
  if (!config) return NextResponse.json({ error: "TPV no configurado" }, { status: 404 });
  let body: Record<string, string> = {};
  try {
    const type = req.headers.get("content-type") ?? "";
    if (type.includes("application/json")) body = (await req.json()) as Record<string, string>;
    else for (const [k, v] of (await req.formData()).entries()) if (typeof v === "string") body[k] = v;
  } catch {
    return NextResponse.json({ error: "Aviso ilegible" }, { status: 400 });
  }
  const n = verifyRedsysNotification(config, body);
  if (!n || n.merchantCode !== config.merchantCode) return NextResponse.json({ error: "Firma no válida" }, { status: 400 });
  const code = n.order.toUpperCase();
  if (!n.authorized) {
    await failPayment(code, n.responseCode);
    return NextResponse.json({ ok: true });
  }
  const res = await settlePayment(code, "tpv", `Redsys ${n.responseCode}`, n.amountCents, n.responseCode);
  await audit(null, res.ok ? "payment.settled" : "payment.notice.unapplied", `payment:${code}`, { via: "tpv", response: n.responseCode, reason: res.ok ? undefined : res.reason });
  if (res.ok) await afterSettled(res, code, "tpv", null);
  // Redsys solo necesita un 200: el resultado ya está guardado.
  return NextResponse.json({ ok: true });
}
