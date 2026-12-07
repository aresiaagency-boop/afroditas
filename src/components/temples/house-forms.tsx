"use client";

import { useActionState, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import { acceptHouseTermsAction, answerInviteAction, endMemberAction, inviteAction, leaveHouseAction, payTempleAction, removeLogoAction, saveHouseAction, showHouseOnProfileAction, uploadLogoAction } from "@/app/house-actions";
import { PlasmaInput, PlasmaTextarea, useNotify } from "@/components/diamond";

const Problem = ({ state }: { state: ActionResult | null }) =>
  state && !state.ok ? (
    <p role="alert" className="text-sm text-[#ff9ad1]">
      {state.error}
    </p>
  ) : null;

/** Botón que ejecuta una acción y avisa. `confirm` pregunta antes. */
function Act({ run, done, children, confirm, primary = false }: { run: () => Promise<ActionResult>; done: string; children: React.ReactNode; confirm?: string; primary?: boolean }) {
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
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const res = await run();
          notify(res.ok ? { title: done } : { title: "No se pudo", body: res.error });
        });
      }}
    >
      <span className="relative">{children}</span>
    </button>
  );
}

/* ── La cuenta del Templo ───────────────────────────────────── */
export type HouseValues = { name: string; legalName: string; city: string; zone: string; address: string; phone: string; website: string; hours: string; description: string; spaces: string; houseRules: string };

export function HouseForm({ values, created }: { values: HouseValues; created: boolean }) {
  const notify = useNotify();
  // Campos con estado propio: si el servidor rechaza algo, lo escrito no se pierde.
  const [v, setV] = useState(values);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await saveHouseAction(prev, form);
    if (res.ok) notify(created ? { title: "Ficha guardada" } : { title: "Club dado de alta", body: "Queda pendiente: nadie lo ve hasta que Dirección lo afilie." });
    return res;
  }, null);
  const set = (key: keyof HouseValues) => (e: { target: { value: string } }) => setV((d) => ({ ...d, [key]: e.target.value }));
  return (
    <form action={action} className="grid gap-3.5 sm:grid-cols-2">
      <PlasmaInput id="house-name" name="name" label="Nombre del club" maxLength={80} value={v.name} onChange={set("name")} required />
      <PlasmaInput id="house-legal" name="legalName" label="Quién responde del local" hint="Razón social o persona titular. No se publica." maxLength={120} value={v.legalName} onChange={set("legalName")} required />
      <PlasmaInput id="house-city" name="city" label="Ciudad" maxLength={60} value={v.city} onChange={set("city")} required />
      <PlasmaInput id="house-zone" name="zone" label="Zona o barrio" maxLength={80} value={v.zone} onChange={set("zone")} />
      <PlasmaInput className="sm:col-span-2" id="house-address" name="address" label="Dirección" maxLength={200} autoComplete="street-address" value={v.address} onChange={set("address")} />
      <PlasmaInput id="house-phone" name="phone" label="Teléfono del club" inputMode="tel" maxLength={24} autoComplete="tel" value={v.phone} onChange={set("phone")} />
      <PlasmaInput id="house-web" name="website" label="Web" placeholder="https://" inputMode="url" maxLength={180} value={v.website} onChange={set("website")} />
      <PlasmaInput className="sm:col-span-2" id="house-hours" name="hours" label="Horario" placeholder="De jueves a domingo, de 22:00 a 06:00" maxLength={200} value={v.hours} onChange={set("hours")} />
      <PlasmaTextarea className="sm:col-span-2" id="house-desc" name="description" label="Cómo es el club" rows={3} maxLength={1200} value={v.description} onChange={set("description")} />
      <PlasmaInput className="sm:col-span-2" id="house-spaces" name="spaces" label="Espacios, separados por comas" placeholder="Barra, terraza, spa" maxLength={400} value={v.spaces} onChange={set("spaces")} />
      <PlasmaTextarea className="sm:col-span-2" id="house-rules" name="houseRules" label="Normas de la casa" rows={3} maxLength={1200} value={v.houseRules} onChange={set("houseRules")} />
      <div className="grid gap-3 sm:col-span-2">
        <Problem state={state} />
        <button type="submit" className="ld-btn ld-plasma justify-self-start" data-variant="primary" disabled={pending}>
          <span className="relative">{pending ? "Guardando…" : created ? "Guardar la ficha" : "Dar de alta el club"}</span>
        </button>
      </div>
    </form>
  );
}

export function LogoForm({ hasLogo }: { hasLogo: boolean }) {
  const notify = useNotify();
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await uploadLogoAction(prev, form);
    if (res.ok) notify({ title: "Logotipo guardado" });
    return res;
  }, null);
  return (
    <div className="grid gap-3">
      <form action={action} className="grid gap-3">
        <div>
          <label className="ld-label" htmlFor="house-logo">
            Imagen del logotipo
          </label>
          <input id="house-logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" required className="block w-full max-w-full text-sm text-[var(--ink-soft)] file:mr-3 file:min-h-[var(--ctl)] file:rounded-full file:border-0 file:bg-white/10 file:px-4 file:text-[var(--ink)]" />
        </div>
        <Problem state={state} />
        <button type="submit" className="ld-btn justify-self-start" disabled={pending}>
          {pending ? "Subiendo…" : hasLogo ? "Cambiar el logotipo" : "Subir el logotipo"}
        </button>
      </form>
      {hasLogo && (
        <div>
          <Act run={() => removeLogoAction()} done="Logotipo quitado" confirm="¿Quitar el logotipo?">
            Quitar el logotipo
          </Act>
        </div>
      )}
    </div>
  );
}

export function HouseTermsForm({ signer }: { signer: string }) {
  const notify = useNotify();
  const [name, setName] = useState(signer);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await acceptHouseTermsAction(prev, form);
    if (res.ok) notify({ title: "Compromiso aceptado", body: "Queda guardado con su huella y la fecha." });
    return res;
  }, null);
  return (
    <form action={action} className="grid gap-3">
      <PlasmaInput id="terms-signer" name="signer" label="Nombre de quien acepta por el club" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} required />
      <label className="flex min-h-[var(--ctl)] items-center gap-3 text-sm text-[var(--ink-soft)]">
        <input type="checkbox" name="accept" className="size-5 shrink-0 accent-[#ff1493]" />
        <span>He leído el compromiso de la casa entero y lo acepto.</span>
      </label>
      <label className="flex min-h-[var(--ctl)] items-center gap-3 text-sm text-[var(--ink-soft)]">
        <input type="checkbox" name="responsible" className="size-5 shrink-0 accent-[#ff1493]" />
        <span>Respondo del local y de los datos que publico. AFRODITAS solo presta la red social.</span>
      </label>
      <Problem state={state} />
      <button type="submit" className="ld-btn ld-plasma justify-self-start" data-variant="primary" disabled={pending}>
        <span className="relative">{pending ? "Guardando…" : "Aceptar el compromiso"}</span>
      </button>
    </form>
  );
}

export function InviteForm() {
  const notify = useNotify();
  const [alias, setAlias] = useState("");
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await inviteAction(prev, form);
    if (res.ok) {
      setAlias("");
      notify({ title: "Invitación enviada", body: "Ella la ve en su panel y decide." });
    }
    return res;
  }, null);
  return (
    <form action={action} className="grid gap-3">
      <PlasmaInput id="invite-alias" name="alias" label="Alias de la Amante" placeholder="su.alias" hint="El que sale en su perfil. Ella tiene que tener ya su propia cuenta." maxLength={25} autoCapitalize="none" spellCheck={false} value={alias} onChange={(e) => setAlias(e.target.value)} required />
      <Problem state={state} />
      <button type="submit" className="ld-btn justify-self-start" disabled={pending}>
        {pending ? "Enviando…" : "Invitar a la casa"}
      </button>
    </form>
  );
}

export function EndMemberButton({ id, invited }: { id: string; invited: boolean }) {
  return (
    <Act run={() => endMemberAction(id)} done={invited ? "Invitación retirada" : "Retirada de la casa"} confirm={invited ? "¿Retirar la invitación?" : "¿Dejar de tenerla en la lista de la casa? Su cuenta y su perfil no cambian."}>
      {invited ? "Retirar la invitación" : "Quitar de la casa"}
    </Act>
  );
}

/* ── La Amante ──────────────────────────────────────────────── */
export function InviteAnswerButtons({ id }: { id: string }) {
  return (
    <>
      <Act primary run={() => answerInviteAction(id, true)} done="Ya figuras en la casa">
        Aceptar
      </Act>
      <Act run={() => answerInviteAction(id, false)} done="Invitación rechazada">
        No, gracias
      </Act>
    </>
  );
}

export function HouseMemberButtons({ id, shown }: { id: string; shown: boolean }) {
  return (
    <>
      <Act run={() => showHouseOnProfileAction(id, !shown)} done={shown ? "Ya no sale en tu perfil" : "Ya sale en tu perfil"}>
        {shown ? "No enseñarla en mi perfil" : "Enseñarla en mi perfil"}
      </Act>
      <Act run={() => leaveHouseAction(id)} done="Has dejado la casa" confirm="¿Dejar esta casa? Tu nombre sale de su lista ahora mismo. No hay coste ni tienes que dar motivos.">
        Dejar la casa
      </Act>
    </>
  );
}

/* ── Dirección ──────────────────────────────────────────────── */
/** Paga a un Templo la comisión que ya ha cumplido el plazo. Pide la referencia del pago. */
export function PayTempleButton({ templeId }: { templeId: string }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="ld-btn ld-plasma"
      data-variant="primary"
      data-size="sm"
      disabled={pending}
      onClick={() => {
        const reference = window.prompt("Referencia del pago al Templo (transferencia):");
        if (!reference) return;
        start(async () => {
          const res = await payTempleAction(templeId, reference);
          notify(res.ok ? { title: "Comisión pagada" } : { title: "No se pudo", body: res.error });
        });
      }}
    >
      <span className="relative">Marcar pagada</span>
    </button>
  );
}

