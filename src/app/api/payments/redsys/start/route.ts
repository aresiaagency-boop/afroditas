import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { buildRedsysForm } from "@/lib/integrations/redsys";
import { bizumEnabled, redsysConfig } from "@/lib/integrations/redsys-config";
import { getOpenPayment } from "@/lib/repos/payments";
import { rateLimit } from "@/lib/security/ratelimit";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Lleva a la persona al TPV virtual del banco (Redsys) para pagar con tarjeta o con Bizum.
 * El importe sale del cobro guardado en el servidor, nunca del navegador. La función responde en el acto con un
 * formulario firmado que el navegador envía al banco: aquí no se espera a que nadie pague.
 * Sin las claves del banco, esta ruta no hace nada.
 */
export async function POST(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const source = req.headers.get("origin");
  if (source && source !== origin) return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
  const viewer = await getViewer();
  if (!viewer) return NextResponse.redirect(new URL("/entrar", origin), 303);
  const back = (error: string) => NextResponse.redirect(new URL(`/pagos?error=${encodeURIComponent(error)}`, origin), 303);
  const config = redsysConfig();
  if (!config) return back("El pago con tarjeta y Bizum todavía no está activo. Usa la transferencia.");
  if (!(await rateLimit(`redsys:${viewer.id}`, 20, 600)).allowed) return back("Demasiados intentos seguidos. Espera unos minutos.");
  const code = String((await req.formData()).get("code") ?? "");
  const payment = /^[0-9]{4}[0-9A-Z]{8}$/.test(code) ? await getOpenPayment(viewer.id, code) : null;
  if (!payment || (payment.method !== "bizum" && payment.method !== "tarjeta")) return back("Ese pago ya no está abierto.");
  if (payment.method === "bizum" && !bizumEnabled()) return back("Bizum todavía no está activo. Usa la tarjeta o la transferencia.");
  const base = env.appUrl ?? origin;
  const form = buildRedsysForm(config, {
    order: payment.code,
    amountCents: payment.amountCents,
    method: payment.method,
    // Lo que verá el banco y el extracto: el nombre comercial del servicio, sin más detalle.
    description: "AFRODITAS - servicio digital",
    notifyUrl: `${base}/api/payments/redsys/notify`,
    okUrl: `${base}/pagos?pago=ok`,
    koUrl: `${base}/pagos?pago=ko`,
  });
  const inputs = Object.entries(form.fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join("");
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pago seguro</title></head>
<body style="font-family:system-ui,sans-serif;background:#17101a;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center">
<form id="tpv" method="post" action="${esc(form.action)}">${inputs}<p>Te llevamos a la pasarela del banco…</p><button type="submit" style="font:inherit;padding:.8rem 1.4rem;border-radius:999px;border:0">Continuar al banco</button></form>
<script>document.getElementById("tpv").submit()</script></body></html>`;
  return new NextResponse(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
