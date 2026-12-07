import type { OrderStatus } from "./settlement.ts";

/** Cómo se llama cada estado de un pedido, para quien lo mira. */
export const ORDER_LABEL: Record<OrderStatus, { pro: string; member: string; admin: string; tone?: "ok" | "warn" | "live" }> = {
  requested: { pro: "Te lo piden", member: "Esperando su respuesta", admin: "Pedido", tone: "warn" },
  accepted: { pro: "Aceptado: falta el cobro", member: "Aceptado: falta tu pago", admin: "Aceptado: falta cobrarlo", tone: "warn" },
  declined: { pro: "Dijiste que no", member: "No aceptado", admin: "No aceptado" },
  paid: { pro: "Cobrado: te toca entregar", member: "Pagado: ella lo prepara", admin: "Cobrado: pendiente de entrega", tone: "live" },
  delivered: { pro: "Entregado: falta que lo confirme", member: "Entregado: confírmalo", admin: "Entregado: sin confirmar", tone: "live" },
  confirmed: { pro: "Confirmado", member: "Recibido", admin: "Confirmado", tone: "ok" },
  cancelled: { pro: "Cancelado", member: "Cancelado", admin: "Cancelado" },
  refunded: { pro: "Reembolsado", member: "Te lo devolvieron", admin: "Reembolsado" },
};

export const SETTLEMENT_LABEL = {
  verified: { label: "En plazo de espera", tone: "warn" },
  payable: { label: "Lista para pagar", tone: "live" },
  paid: { label: "Pagada", tone: "ok" },
  void: { label: "Anulada", tone: undefined },
} as const;
