import "server-only";
import { q, q1 } from "@/lib/db";
import { createDraft } from "@/lib/repos/invoices";
import type { Settled } from "@/lib/repos/payments";

const METHOD = { manual: "Transferencia", extracto: "Transferencia", tpv: "Tarjeta o Bizum (TPV virtual)" } as const;

/**
 * Lo que pasa después de un cobro, venga de dirección, del extracto o del TPV:
 *  1. se avisa a quien pagó y, si era un plan, a la Amante que lo entrega;
 *  2. se deja preparado el borrador de la factura. Emitirla sigue siendo decisión de dirección.
 * Si el borrador no puede crearse (ya había factura de eso), el cobro no se toca.
 */
export async function afterSettled(res: Extract<Settled, { ok: true }>, code: string, via: keyof typeof METHOD, adminId: string | null): Promise<void> {
  const note = (userId: string, title: string, body: string, href: string) =>
    q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1::uuid, 'billing', $2, $3, $4)`, [userId, title, body, href]);
  await note(res.userId, "Pago recibido", `${res.label}. Gracias.`, "/pagos");
  if (res.proId) await note(res.proId, "Cobro confirmado", `La casa ha cobrado ${res.label}. Ya puedes entregarlo.`, "/studio/finanzas");
  const today = new Date().toISOString().slice(0, 10);
  const payment = { method: METHOD[via], ref: code };
  try {
    if (res.orderId) await createDraft(adminId, { source: "plan", orderId: res.orderId }, today, payment);
    else if (res.planId) {
      const who = await q1<{ alias: string }>(`SELECT alias FROM profiles WHERE user_id = $1::uuid`, [res.userId]);
      if (who) await createDraft(adminId, { source: "paquete", alias: who.alias, planId: res.planId, period: today.slice(0, 7) }, today, payment);
    }
  } catch (e) {
    console.error("[facturación] no se pudo preparar el borrador de un cobro", code, e);
  }
}
