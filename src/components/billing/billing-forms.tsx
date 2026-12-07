"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import {
  acceptMyContract, cancelMyPayment, issueDraft, markPaymentReceived, prepareInvoice, reconcileStatement, rectify, removeDraft, revokeMyMandate, saveMyBillingProfile,
  signMyMandate, startPayment,
} from "@/app/invoice-actions";
import { PlasmaInput, PlasmaSelect, useNotify } from "@/components/diamond";

const Problem = ({ state }: { state: ActionResult | null }) =>
  state && !state.ok ? (
    <p role="alert" className="text-sm text-[#ff9ad1]">
      {state.error}
    </p>
  ) : null;

const Check = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <label className="flex min-h-[var(--ctl)] items-center gap-3 text-sm text-[var(--ink-soft)]">
    <input type="checkbox" name={name} className="size-5 shrink-0 accent-[var(--pink)]" />
    <span>{children}</span>
  </label>
);

/** Botón que ejecuta una acción y avisa. `ask` pide un texto antes; `confirm` pregunta. */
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

/* ── Cada persona ───────────────────────────────────────────── */
export type ProfileValues = { legalName: string; taxId: string; address: string; postalCode: string; city: string; country: string };

export function BillingProfileForm({ profile }: { profile: ProfileValues }) {
  const notify = useNotify();
  // Campos con estado propio: si el servidor rechaza algo, lo escrito no se pierde.
  const [v, setV] = useState(profile);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await saveMyBillingProfile(prev, form);
    if (res.ok) notify({ title: "Datos de facturación guardados" });
    return res;
  }, null);
  const set = (key: keyof ProfileValues) => (e: { target: { value: string } }) => setV((d) => ({ ...d, [key]: e.target.value }));
  return (
    <form action={action} className="grid gap-3.5 sm:grid-cols-2">
      <PlasmaInput className="sm:col-span-2" id="bill-name" name="legalName" label="Nombre completo o razón social" maxLength={120} autoComplete="name" value={v.legalName} onChange={set("legalName")} required />
      <PlasmaInput id="bill-nif" name="taxId" label="NIF, NIE o CIF" maxLength={20} value={v.taxId} onChange={set("taxId")} hint="Hace falta para una factura completa." />
      <PlasmaInput id="bill-country" name="country" label="País (dos letras)" maxLength={2} value={v.country} onChange={set("country")} />
      <PlasmaInput className="sm:col-span-2" id="bill-address" name="address" label="Domicilio" maxLength={200} autoComplete="street-address" value={v.address} onChange={set("address")} />
      <PlasmaInput id="bill-cp" name="postalCode" label="Código postal" maxLength={12} autoComplete="postal-code" value={v.postalCode} onChange={set("postalCode")} />
      <PlasmaInput id="bill-city" name="city" label="Ciudad" maxLength={80} autoComplete="address-level2" value={v.city} onChange={set("city")} />
      <div className="grid gap-3 sm:col-span-2">
        <Problem state={state} />
        <button type="submit" className="ld-btn justify-self-start" disabled={pending}>
          {pending ? "Guardando…" : "Guardar mis datos"}
        </button>
      </div>
    </form>
  );
}

export function AcceptContractForm() {
  const notify = useNotify();
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await acceptMyContract(prev, form);
    if (res.ok) notify({ title: "Contrato aceptado", body: "Queda guardado con su huella y la fecha." });
    return res;
  }, null);
  return (
    <form action={action} className="grid gap-3">
      <Check name="read">He leído el contrato entero y lo acepto.</Check>
      <Check name="adult">Soy mayor de edad y actúo en mi propio nombre.</Check>
      <Problem state={state} />
      <button type="submit" className="ld-btn ld-plasma justify-self-start" data-variant="primary" disabled={pending}>
        <span className="relative">{pending ? "Guardando…" : "Aceptar el contrato"}</span>
      </button>
    </form>
  );
}

export function MandateForm({ holder }: { holder: string }) {
  const notify = useNotify();
  const [v, setV] = useState({ holder, iban: "" });
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await signMyMandate(prev, form);
    if (res.ok) notify({ title: "Orden de domiciliación firmada", body: "Puedes revocarla cuando quieras." });
    return res;
  }, null);
  return (
    <form action={action} className="grid gap-3.5">
      <PlasmaInput id="sepa-holder" name="holder" label="Titular de la cuenta" maxLength={120} autoComplete="name" value={v.holder} onChange={(e) => setV((d) => ({ ...d, holder: e.target.value }))} required />
      <PlasmaInput id="sepa-iban" name="iban" label="IBAN" placeholder="ES00 0000 0000 0000 0000 0000" maxLength={42} autoComplete="off" spellCheck={false} value={v.iban} onChange={(e) => setV((d) => ({ ...d, iban: e.target.value }))} hint="Se guarda cifrado. En pantalla solo se enseñan las cuatro últimas cifras." required />
      <Check name="authorize">Autorizo a la sociedad a cargar en esta cuenta las cuotas que yo contrate, y he leído el texto de la orden que hay debajo.</Check>
      <Problem state={state} />
      <button type="submit" className="ld-btn ld-plasma justify-self-start" data-variant="primary" disabled={pending}>
        <span className="relative">{pending ? "Firmando…" : "Firmar la orden"}</span>
      </button>
    </form>
  );
}

export function RevokeMandateButton() {
  return (
    <Act run={() => revokeMyMandate()} done="Orden revocada" confirm="¿Revocar la orden de domiciliación? Desde ahora no se podrá cargar nada en esa cuenta.">
      Revocar la orden
    </Act>
  );
}

export type PayTarget = { purpose: "paquete"; planId: string } | { purpose: "plan"; orderId: string };

/** Elige cómo pagar algo pendiente. La transferencia enseña las instrucciones; tarjeta y Bizum llevan al banco. */
export function PayButtons({ target, card, bizum, current }: { target: PayTarget; card: boolean; bizum: boolean; current: string | null }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const go = (method: "transferencia" | "bizum" | "tarjeta") =>
    start(async () => {
      const res = await startPayment(target, method);
      if (!res.ok) return notify({ title: "No se pudo", body: res.error });
      if (method === "transferencia") return notify({ title: "Referencia creada", body: "Haz la transferencia con el concepto exacto que ves ahora." });
      // Tarjeta o Bizum: el navegador va al banco con el cobro que acaba de abrir el servidor.
      if (codeRef.current && formRef.current) {
        codeRef.current.value = res.payment.code;
        formRef.current.submit();
      }
    });
  return (
    <div className="ld-actions">
      {current !== "transferencia" && (
        <button type="button" className="ld-btn ld-plasma" data-variant="primary" data-size="sm" disabled={pending} onClick={() => go("transferencia")}>
          <span className="relative">Pagar por transferencia</span>
        </button>
      )}
      {bizum && (
        <button type="button" className="ld-btn" data-size="sm" disabled={pending} onClick={() => go("bizum")}>
          Pagar con Bizum
        </button>
      )}
      {card && (
        <button type="button" className="ld-btn" data-size="sm" disabled={pending} onClick={() => go("tarjeta")}>
          Pagar con tarjeta
        </button>
      )}
      <form ref={formRef} method="post" action="/api/payments/redsys/start" hidden>
        <input ref={codeRef} type="hidden" name="code" />
      </form>
    </div>
  );
}

export function CancelPaymentButton({ code }: { code: string }) {
  return (
    <Act run={() => cancelMyPayment(code)} done="Referencia anulada" confirm="¿Anular esta referencia? Si ya has hecho la transferencia, no la anules.">
      Anular la referencia
    </Act>
  );
}

/** Copia un dato de la transferencia. Un importe o un concepto mal tecleado es un cobro que no se casa solo. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const notify = useNotify();
  return (
    <button
      type="button"
      className="ld-btn"
      data-variant="ghost"
      data-size="sm"
      aria-label={`Copiar ${label}`}
      onClick={() => navigator.clipboard?.writeText(value).then(() => notify({ title: "Copiado", body: label }), () => notify({ title: "No se pudo copiar", body: "Selecciona el texto y cópialo a mano." }))}
    >
      Copiar
    </button>
  );
}

/* ── Dirección ──────────────────────────────────────────────── */
export type BillableOption = { orderId: string; label: string };
export type PlanOption = { id: string; name: string };

export function PrepareInvoiceForm({ billable, plans, today }: { billable: BillableOption[]; plans: PlanOption[]; today: string }) {
  const notify = useNotify();
  const EMPTY = { alias: "", concept: "", base: "", paymentRef: "" };
  const [source, setSource] = useState<"paquete" | "plan" | "libre">("paquete");
  const [v, setV] = useState(EMPTY);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await prepareInvoice(prev, form);
    if (res.ok) {
      setV(EMPTY);
      notify({ title: "Borrador preparado", body: "Revísalo y emítelo: hasta entonces no tiene número." });
    }
    return res;
  }, null);
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setV((d) => ({ ...d, [key]: e.target.value }));
  return (
    <form action={action} className="grid gap-3.5 sm:grid-cols-2">
      <PlasmaSelect className="sm:col-span-2" id="inv-source" name="source" label="Qué se factura" value={source} onChange={(e) => setSource(e.target.value as typeof source)}>
        <option value="paquete">Un paquete de membresía</option>
        <option value="plan">Un plan de placer ya cobrado</option>
        <option value="libre">Otro concepto</option>
      </PlasmaSelect>
      {source === "plan" ? (
        billable.length === 0 ? (
          <p className="text-[var(--ink-soft)] sm:col-span-2">No hay planes cobrados sin factura.</p>
        ) : (
          <PlasmaSelect className="sm:col-span-2" id="inv-order" name="orderId" label="Pedido" defaultValue={billable[0]!.orderId}>
            {billable.map((b) => (
              <option key={b.orderId} value={b.orderId}>
                {b.label}
              </option>
            ))}
          </PlasmaSelect>
        )
      ) : (
        <PlasmaInput id="inv-alias" name="alias" label="Alias de la persona, sin @" maxLength={24} autoCapitalize="none" spellCheck={false} value={v.alias} onChange={set("alias")} required />
      )}
      {source === "paquete" && (
        <>
          <PlasmaSelect id="inv-plan" name="planId" label="Paquete" defaultValue={plans[0]?.id}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </PlasmaSelect>
          <PlasmaInput id="inv-period" name="period" label="Mes que cubre" type="month" defaultValue={today.slice(0, 7)} required />
        </>
      )}
      {source === "libre" && (
        <>
          <PlasmaInput id="inv-base" name="base" label="Base en euros, sin IVA" inputMode="decimal" placeholder="120" value={v.base} onChange={set("base")} required />
          <PlasmaInput className="sm:col-span-2" id="inv-concept" name="concept" label="Concepto" maxLength={200} value={v.concept} onChange={set("concept")} required />
        </>
      )}
      <PlasmaInput id="inv-date" name="operationDate" label="Fecha de la operación" type="date" defaultValue={today} required />
      <PlasmaSelect id="inv-method" name="paymentMethod" label="Cómo se cobró" defaultValue="Transferencia">
        <option>Transferencia</option>
        <option>Bizum</option>
        <option>Tarjeta</option>
        <option>Domiciliación</option>
      </PlasmaSelect>
      <PlasmaInput className="sm:col-span-2" id="inv-ref" name="paymentRef" label="Referencia del cobro (opcional)" maxLength={120} value={v.paymentRef} onChange={set("paymentRef")} />
      <div className="grid gap-3 sm:col-span-2">
        <Problem state={state} />
        <button type="submit" className="ld-btn ld-plasma justify-self-start" data-variant="primary" disabled={pending}>
          <span className="relative">{pending ? "Preparando…" : "Preparar el borrador"}</span>
        </button>
      </div>
    </form>
  );
}

export function DraftButtons({ id }: { id: string }) {
  return (
    <>
      <Act primary run={() => issueDraft(id)} done="Factura emitida" confirm="¿Emitir esta factura? Recibe su número y ya no se puede editar ni borrar: solo rectificar.">
        Emitir
      </Act>
      <Act run={() => removeDraft(id)} done="Borrador borrado" confirm="¿Borrar este borrador?">
        Borrar el borrador
      </Act>
    </>
  );
}

export function RectifyButton({ id }: { id: string }) {
  return (
    <Act run={(reason) => rectify(id, reason)} done="Rectificativa emitida" ask="Motivo de la rectificación (saldrá en la factura rectificativa):">
      Rectificar
    </Act>
  );
}

export function ReceivedButton({ code }: { code: string }) {
  return (
    <Act primary run={(ref) => markPaymentReceived(code, ref)} done="Cobro apuntado" ask="Referencia del movimiento en el banco (fecha y concepto, o su número):">
      Marcar como cobrado
    </Act>
  );
}

export function StatementForm() {
  const [state, action, pending] = useActionState<ActionResult<{ summary: string }> | null, FormData>(reconcileStatement, null);
  return (
    <form action={action} className="grid gap-3.5">
      <div>
        <label className="ld-label" htmlFor="q43-file">
          Fichero del extracto (Cuaderno 43)
        </label>
        <input id="q43-file" name="statement" type="file" accept=".txt,.q43,.n43,.c43,text/plain" required className="block w-full max-w-full text-sm text-[var(--ink-soft)] file:mr-3 file:min-h-[var(--ctl)] file:rounded-full file:border-0 file:bg-white/10 file:px-4 file:text-[var(--ink)]" />
      </div>
      {state && (
        <p role={state.ok ? "status" : "alert"} className={state.ok ? "text-sm text-[var(--ink-soft)]" : "text-sm text-[#ff9ad1]"} data-statement-result>
          {state.ok ? state.summary : state.error}
        </p>
      )}
      <button type="submit" className="ld-btn justify-self-start" disabled={pending}>
        {pending ? "Leyendo…" : "Leer el extracto"}
      </button>
    </form>
  );
}
