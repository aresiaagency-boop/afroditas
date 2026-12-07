"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import {
  addMyExpense, answerOrder, cancelMyOrder, cancelOrderAsAdmin, cancelOrderAsPro, confirmOrderPayment, confirmReceived, deletePlanAsAdmin, deleteSettlementAsAdmin,
  deliverPlan, editOrderAmount, editPlanAsAdmin, orderPlan, paySettlementAsAdmin, publishPlan, refundOrder, removeMyExpense, retirePlan, saveMyGoal,
  setPlanStatusAsAdmin, togglePlan, updatePlan, voidSettlementAsAdmin,
} from "@/app/finance-actions";
import { PlasmaInput, PlasmaSelect, PlasmaTextarea, useNotify } from "@/components/diamond";

const Problem = ({ state }: { state: ActionResult | null }) =>
  state && !state.ok ? (
    <p role="alert" className="text-sm text-[#ff9ad1]">
      {state.error}
    </p>
  ) : null;

/** Botón que ejecuta una acción y avisa. `ask` pide un texto antes (motivo, referencia); `confirm` pregunta. */
function Act({ run, done, children, confirm, ask, primary = false }: {
  run: (answer: string) => Promise<ActionResult>; done: string; children: React.ReactNode; confirm?: string; ask?: string; primary?: boolean;
}) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={primary ? "ld-btn ld-plasma" : "ld-btn"}
      data-variant={primary ? "primary" : "ghost"}
      data-size="sm"
      disabled={pending}
      onClick={() => {
        let answer = "";
        if (ask) {
          const typed = window.prompt(ask);
          if (!typed) return;
          answer = typed;
        } else if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const res = await run(answer);
          notify(res.ok ? { title: done } : { title: "No se pudo", body: res.error });
        });
      }}
    >
      <span className="relative">{children}</span>
    </button>
  );
}

export type KindOption = { id: string; name: string; what: string; suggested: string; note: string | null };

/* ── La Amante: planes ──────────────────────────────────────── */
export function PublishPlanForm({ kinds }: { kinds: KindOption[] }) {
  const EMPTY = { title: "", description: "", price: "" };
  // Campos con estado propio: si el servidor rechaza algo, lo escrito no se pierde. Se vacían solo al publicar.
  const [draft, setDraft] = useState(EMPTY);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await publishPlan(prev, form);
    if (res.ok) setDraft(EMPTY);
    return res;
  }, null);
  const [kind, setKind] = useState(kinds[0]?.id ?? "");
  const notify = useNotify();
  const set = (key: keyof typeof draft) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: e.target.value }));
  const picked = kinds.find((k) => k.id === kind);
  useEffect(() => {
    if (state?.ok) notify({ title: "Plan publicado", body: "Ya lo ven los Amados con los que tienes match." });
  }, [state, notify]);
  if (kinds.length === 0) return <p className="text-[var(--ink-soft)]">Ya ofreces todos los tipos de plan del catálogo.</p>;
  return (
    <form action={action} className="grid gap-3.5">
      <PlasmaSelect id="plan-kind" name="kind" label="Tipo de plan" value={kind} onChange={(e) => setKind(e.target.value)}>
        {kinds.map((k) => (
          <option key={k.id} value={k.id}>
            {k.name}
          </option>
        ))}
      </PlasmaSelect>
      {picked && (
        <p className="text-sm text-[var(--ink-soft)]">
          {picked.what} Precio orientativo: {picked.suggested}, sin IVA.
          {picked.note && <span className="mt-1 block text-[var(--ink-faint)]">{picked.note}</span>}
        </p>
      )}
      <PlasmaInput id="plan-title" name="title" label="Tu título" placeholder="La reina te escribe" maxLength={80} value={draft.title} onChange={set("title")} required />
      <PlasmaTextarea id="plan-description" name="description" label="Qué incluye, en dos líneas" maxLength={400} rows={3} value={draft.description} onChange={set("description")} />
      <PlasmaInput id="plan-price" name="price" label="Precio en euros, sin IVA" inputMode="decimal" placeholder="120" hint="De cada pedido, el 80 % es para ti y el 20 % para la casa. El IVA va aparte." value={draft.price} onChange={set("price")} required />
      <Problem state={state} />
      <button type="submit" className="ld-btn ld-plasma justify-self-start" data-variant="primary" disabled={pending}>
        <span className="relative">{pending ? "Publicando…" : "Publicar el plan"}</span>
      </button>
    </form>
  );
}

export function EditPlanForm({ id, title, description, priceEuros, asAdmin = false }: { id: string; title: string; description: string; priceEuros: string; asAdmin?: boolean }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>((asAdmin ? editPlanAsAdmin : updatePlan).bind(null, id), null);
  const notify = useNotify();
  useEffect(() => {
    if (state?.ok) notify({ title: "Plan guardado" });
  }, [state, notify]);
  return (
    <form action={action} className="grid gap-3">
      <PlasmaInput id={`edit-title-${id}`} name="title" label="Título" defaultValue={title} maxLength={80} required />
      <PlasmaTextarea id={`edit-desc-${id}`} name="description" label="Qué incluye" defaultValue={description} maxLength={400} rows={2} />
      <PlasmaInput id={`edit-price-${id}`} name="price" label="Precio en euros, sin IVA" inputMode="decimal" defaultValue={priceEuros} required />
      <Problem state={state} />
      <button type="submit" className="ld-btn justify-self-start" data-size="sm" disabled={pending}>
        {pending ? "Guardando…" : "Guardar cambios"}
      </button>
    </form>
  );
}

export function PlanButtons({ id, status }: { id: string; status: "active" | "paused" | "retired" }) {
  return (
    <span className="ld-actions">
      <Act run={() => togglePlan(id, status === "active" ? "paused" : "active")} done={status === "active" ? "Plan en pausa" : "Plan reanudado"}>
        {status === "active" ? "Pausar" : "Reanudar"}
      </Act>
      <Act run={() => retirePlan(id)} done="Plan retirado" confirm="Retirar el plan cierra los pedidos que aún no se han cobrado. ¿Retirarlo?">
        Retirar
      </Act>
    </span>
  );
}

/* ── La Amante: pedidos ─────────────────────────────────────── */
export function ProOrderButtons({ id, status }: { id: string; status: string }) {
  return (
    <span className="ld-actions">
      {status === "requested" && (
        <>
          <Act run={() => answerOrder(id, true)} done="Pedido aceptado" primary>
            Aceptar
          </Act>
          <Act run={() => answerOrder(id, false)} done="Has dicho que no">
            Esta vez no
          </Act>
        </>
      )}
      {status === "paid" && (
        <Act run={() => deliverPlan(id)} done="Marcado como entregado" confirm="Márcalo solo cuando él ya lo tenga dentro de la app. ¿Está entregado?" primary>
          Marcar entregado
        </Act>
      )}
      {(status === "accepted" || status === "paid") && (
        <Act run={() => cancelOrderAsPro(id)} done="Pedido cancelado" confirm="Si ya estaba cobrado, la casa le devolverá el dinero. ¿Cancelar el pedido?">
          Cancelar
        </Act>
      )}
    </span>
  );
}

/* ── La Amante: gastos y objetivo ───────────────────────────── */
export function ExpenseForm({ categories, today }: { categories: ReadonlyArray<readonly [string, string]>; today: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(addMyExpense, null);
  const notify = useNotify();
  useEffect(() => {
    if (state?.ok) notify({ title: "Gasto apuntado" });
  }, [state, notify]);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <PlasmaInput id="exp-concept" name="concept" label="En qué" placeholder="Aro de luz" maxLength={120} required />
      <PlasmaSelect id="exp-category" name="category" label="Categoría" defaultValue={categories[0]?.[0]}>
        {categories.map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </PlasmaSelect>
      <PlasmaInput id="exp-amount" name="amount" label="Importe en euros" inputMode="decimal" placeholder="39,90" required />
      <PlasmaInput id="exp-date" name="spentOn" type="date" label="Fecha" defaultValue={today} max={today} required />
      <div className="sm:col-span-2">
        <Problem state={state} />
      </div>
      <button type="submit" className="ld-btn justify-self-start" data-size="sm" disabled={pending}>
        {pending ? "Apuntando…" : "Apuntar gasto"}
      </button>
    </form>
  );
}

export function ExpenseDelete({ id }: { id: string }) {
  return (
    <Act run={() => removeMyExpense(id)} done="Gasto borrado" confirm="¿Borrar este gasto?">
      Borrar
    </Act>
  );
}

export function GoalForm({ current }: { current: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(saveMyGoal, null);
  const notify = useNotify();
  useEffect(() => {
    if (state?.ok) notify({ title: "Objetivo guardado" });
  }, [state, notify]);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
      <PlasmaInput id="goal" name="goal" label="Objetivo de ingreso neto al mes, en euros" inputMode="decimal" defaultValue={current} placeholder="1500" required />
      <button type="submit" className="ld-btn" data-size="sm" disabled={pending}>
        {pending ? "Guardando…" : "Guardar objetivo"}
      </button>
      <div className="sm:col-span-2">
        <Problem state={state} />
      </div>
    </form>
  );
}

/* ── El Amado ───────────────────────────────────────────────── */
export function OrderPlanForm({ offerId, total }: { offerId: string; total: string }) {
  const notify = useNotify();
  const [note, setNote] = useState("");
  // El aviso sale desde la propia acción: al enviarse, este formulario deja de pintarse y un efecto no llegaría a tiempo.
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await orderPlan(offerId, prev, form);
    if (res.ok) notify({ title: "Pedido enviado", body: "Ella decide si lo acepta. No pagas nada hasta entonces." });
    return res;
  }, null);
  return (
    <form action={action} className="grid gap-3">
      <PlasmaTextarea id={`order-note-${offerId}`} name="note" label="Qué te gustaría (opcional)" maxLength={500} rows={2} placeholder="El personaje, el tono, lo que no" value={note} onChange={(e) => setNote(e.target.value)} />
      <Problem state={state} />
      <button type="submit" className="ld-btn ld-plasma justify-self-start" data-variant="primary" data-size="sm" disabled={pending}>
        <span className="relative">{pending ? "Enviando…" : `Pedir · ${total} con IVA`}</span>
      </button>
    </form>
  );
}

export function MemberOrderButtons({ id, status }: { id: string; status: string }) {
  return (
    <span className="ld-actions">
      {status === "delivered" && (
        <Act run={() => confirmReceived(id)} done="Recepción confirmada" primary>
          Lo he recibido
        </Act>
      )}
      {(status === "requested" || status === "accepted") && (
        <Act run={() => cancelMyOrder(id)} done="Pedido cancelado" confirm="¿Cancelar este pedido?">
          Cancelar
        </Act>
      )}
    </span>
  );
}

/* ── Dirección ──────────────────────────────────────────────── */
export function AdminOrderButtons({ id, status, refundDue }: { id: string; status: string; refundDue: boolean }) {
  return (
    <span className="ld-actions">
      {status === "accepted" && (
        <Act run={(ref) => confirmOrderPayment(id, ref)} done="Cobro confirmado" ask="Referencia del cobro (por ejemplo, la de la transferencia):" primary>
          Confirmar cobro
        </Act>
      )}
      {(status === "requested" || status === "accepted") && (
        <Act run={(amount) => editOrderAmount(id, amount)} done="Importe cambiado" ask="Nuevo importe en euros, sin IVA:">
          Editar importe
        </Act>
      )}
      {["requested", "accepted", "paid", "delivered"].includes(status) && (
        <Act run={(note) => cancelOrderAsAdmin(id, note)} done="Pedido cancelado" ask="Motivo de la cancelación (lo leerán los dos):">
          Cancelar
        </Act>
      )}
      {(refundDue || status === "paid" || status === "delivered" || status === "confirmed") && (
        <Act run={(ref) => refundOrder(id, ref)} done="Reembolso apuntado" ask="Referencia de la devolución al Amado:">
          Reembolsar
        </Act>
      )}
    </span>
  );
}

export function AdminPlanButtons({ id, status }: { id: string; status: "active" | "paused" | "retired" }) {
  return (
    <span className="ld-actions">
      <Act run={() => setPlanStatusAsAdmin(id, status === "active" ? "paused" : "active")} done={status === "active" ? "Plan en pausa" : "Plan reanudado"}>
        {status === "active" ? "Pausar" : "Reanudar"}
      </Act>
      <Act run={() => deletePlanAsAdmin(id)} done="Plan borrado" confirm="Borrar el plan cierra sus pedidos sin cobrar. No se puede deshacer. ¿Borrarlo?">
        Borrar
      </Act>
    </span>
  );
}

export function AdminSettlementButtons({ id, status }: { id: string; status: "verified" | "payable" | "paid" | "void" }) {
  return (
    <span className="ld-actions">
      {status === "payable" && (
        <Act run={(ref) => paySettlementAsAdmin(id, ref)} done="Liquidación pagada" ask="Referencia del pago a la Amante:" primary>
          Marcar pagada
        </Act>
      )}
      {(status === "verified" || status === "payable") && (
        <Act run={(reason) => voidSettlementAsAdmin(id, reason)} done="Liquidación anulada" ask="Motivo de la anulación (ella lo va a leer):">
          Anular
        </Act>
      )}
      {status !== "paid" && (
        <Act run={() => deleteSettlementAsAdmin(id)} done="Liquidación borrada" confirm="Borrarla la saca del libro de ella. Queda apunte en auditoría. ¿Borrarla?">
          Borrar
        </Act>
      )}
    </span>
  );
}
