"use client";

import { useActionState, useEffect, useRef } from "react";
import { createPost, type ActionResult } from "@/app/actions";
import { DiamondCard, LiquidDiamondButton, PlasmaSelect, PlasmaTextarea, useNotify } from "@/components/diamond";

export function Composer({ ageVerified }: { ageVerified: boolean }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createPost, null);
  const formRef = useRef<HTMLFormElement>(null);
  const notify = useNotify();

  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      notify(ageVerified ? { title: "Publicado" } : { title: "Enviado a revisión", body: "Se publicará cuando moderación verifique tu cuenta." });
    }
  }, [state, ageVerified, notify]);

  return (
    <DiamondCard className="p-5" plasma="live">
      <form ref={formRef} action={action} className="grid gap-4">
        <PlasmaTextarea id="caption" name="caption" label="Nueva publicación" placeholder="¿Qué quieres contar hoy?" maxLength={1200} required />
        <div className="grid grid-cols-2 gap-3">
          <PlasmaSelect id="kind" name="kind" label="Formato" defaultValue="photo">
            <option value="photo">Foto</option>
            <option value="reel">Vídeo corto</option>
            <option value="story">Historia (24 h)</option>
          </PlasmaSelect>
          <PlasmaSelect id="visibility" name="visibility" label="Quién la ve" defaultValue="public">
            <option value="public">Todo el mundo</option>
            <option value="followers">Solo seguidores</option>
            <option value="subscribers">Solo suscriptores</option>
          </PlasmaSelect>
          <PlasmaSelect className="col-span-2" id="rating" name="rating" label="Colección" defaultValue="abierto">
            <option value="abierto">Abierta · el gancho gratis</option>
            <option value="sexual">Sexual · solo suscriptores</option>
            <option value="explicito">Explícita · solo suscriptores</option>
          </PlasmaSelect>
        </div>
        <p className="text-xs text-[var(--ink-faint)]">
          Lo abierto es tu gancho: insinúa y lo ve cualquiera. Las colecciones Sexual y Explícita son de pago: solo las ven tus suscriptores.
        </p>
        <p className="text-xs text-[var(--ink-faint)]">
          La subida de fotos y vídeos se activará al conectar el almacenamiento de medios. Por ahora la publicación usa una portada
          generada.
        </p>
        {state && !state.ok && <p role="alert" className="text-sm text-[#ff9ad1]">{state.error}</p>}
        <LiquidDiamondButton type="submit" variant="primary" disabled={pending} className="justify-self-start">
          {pending ? "Publicando…" : "Publicar"}
        </LiquidDiamondButton>
      </form>
    </DiamondCard>
  );
}
