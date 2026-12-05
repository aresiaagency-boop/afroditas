"use client";

import { useActionState, useState } from "react";
import type { ActionResult } from "@/app/actions";
import { completeWelcome } from "@/app/experience-actions";
import { LiquidDiamondButton, PlasmaInput } from "@/components/diamond";

const KINDS = [
  { value: "amante", title: "Soy Amante", text: "Ofrezco experiencias. Tendré mi perfil, mi carta de servicios, mi agenda y ayudantes de IA." },
  { value: "amado", title: "Soy Amado", text: "Busco experiencias. Elegiré lo que deseo y veré con quién coincido." },
] as const;

export function WelcomeForm() {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(completeWelcome, null);
  const [kind, setKind] = useState<string>("");

  return (
    <form action={action} className="grid gap-6">
      <fieldset>
        <legend className="eyebrow">Cómo entras</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {KINDS.map((k) => (
            <label key={k.value} className={`ld-xp block cursor-pointer p-5 ${kind === k.value ? "ld-ember" : ""}`}>
              <input type="radio" name="kind" value={k.value} className="sr-only" checked={kind === k.value} onChange={() => setKind(k.value)} required />
              <span className="display block text-3xl">{k.title}</span>
              <span className="mt-2 block text-sm text-[var(--ink-soft)]">{k.text}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <PlasmaInput id="displayName" name="displayName" label="Nombre visible" placeholder="Como quieres que te llamen" hint="El nombre que verán los demás. No tiene que ser el real." maxLength={40} required autoComplete="off" />
        <PlasmaInput id="alias" name="alias" label="Alias" placeholder="tu.alias" hint="Tu nombre de usuario: de 3 a 24 letras minúsculas, números, punto o guion bajo." maxLength={24} required autoComplete="off" autoCapitalize="none" spellCheck={false} />
      </div>
      <PlasmaInput id="city" name="city" label="Ciudad (opcional)" placeholder="Madrid" maxLength={60} autoComplete="off" />

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="adult" required className="mt-1 h-4 w-4 accent-[#ff1493]" />
        <span>Soy mayor de 18 años y quiero ver contenido para adultos.</span>
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="intimate" required className="mt-1 h-4 w-4 accent-[#ff1493]" />
        <span>
          Doy permiso para que AFRODITAS guarde las que elija de entre las 33 experiencias y las use para mostrar coincidencias. Son datos
          íntimos: puedes borrarlos desmarcándolas o eliminando tu cuenta.
        </span>
      </label>

      {state && !state.ok && (
        <p role="alert" className="text-sm text-[#ff9ad1]">
          {state.error}
        </p>
      )}
      <LiquidDiamondButton type="submit" variant="primary" disabled={pending} className="justify-self-start">
        {pending ? "Guardando…" : "Continuar a las 33 experiencias"}
      </LiquidDiamondButton>
      <p className="text-xs text-[var(--ink-faint)]">
        Tu nombre real y tu correo no aparecen en ningún sitio. Si entras como Amante, tu perfil no lo verá nadie hasta que moderación
        compruebe tu edad con un documento.
      </p>
    </form>
  );
}
