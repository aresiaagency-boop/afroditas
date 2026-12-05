"use client";

import { useState, useTransition } from "react";
import { requestMyData, setProfilePrivate } from "@/app/actions";
import { DiamondCard, GlassModal, LiquidDiamondButton, PlasmaToggle, useNotify } from "@/components/diamond";

export function SettingsPanel({ isPrivate, canBePrivate }: { isPrivate: boolean; canBePrivate: boolean }) {
  const notify = useNotify();
  const [priv, setPriv] = useState(isPrivate);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();

  return (
    <div className="grid gap-5">
      <DiamondCard className="p-5" aria-labelledby="priv-h">
        <h2 id="priv-h" className="display text-2xl">Privacidad</h2>
        <div className="mt-2">
          <PlasmaToggle
            label="Cuenta privada"
            description={canBePrivate ? "Otras personas solo verán tu alias y tu avatar." : "Los perfiles profesionales son públicos para poder aparecer en Explorar."}
            checked={priv}
            disabled={pending || !canBePrivate}
            onChange={(next) => {
              setPriv(next);
              start(async () => {
                const res = await setProfilePrivate(next);
                if (res.ok) notify({ title: next ? "Tu cuenta es privada" : "Tu cuenta es visible" });
                else {
                  setPriv(!next);
                  notify({ title: "No se pudo guardar", body: res.error });
                }
              });
            }}
          />
        </div>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">Tu correo de acceso nunca se muestra a nadie. Para bloquear a alguien, abre su perfil y pulsa «Bloquear».</p>
      </DiamondCard>

      <DiamondCard className="p-5" aria-labelledby="data-h">
        <h2 id="data-h" className="display text-2xl">Tus datos</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">Puedes pedir una copia de todo lo que guardamos de ti o la eliminación de tu cuenta.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <LiquidDiamondButton
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await requestMyData("export");
                notify(res.ok ? { title: "Copia solicitada", body: "Recibirás un aviso cuando esté lista." } : { title: "No se pudo solicitar", body: res.error });
              })
            }
          >
            Pedir copia de mis datos
          </LiquidDiamondButton>
          <LiquidDiamondButton variant="ghost" disabled={pending} onClick={() => setConfirming(true)}>
            Eliminar mi cuenta
          </LiquidDiamondButton>
        </div>
      </DiamondCard>

      <GlassModal open={confirming} onClose={() => setConfirming(false)} title="¿Eliminar tu cuenta?">
        <p className="text-[var(--ink-soft)]">
          Se borrarán tu perfil, publicaciones, mensajes y colecciones. El equipo tramita la petición y no se puede deshacer una vez completada.
        </p>
        <div className="mt-5 flex gap-3">
          <LiquidDiamondButton
            variant="primary"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await requestMyData("deletion");
                setConfirming(false);
                notify(res.ok ? { title: "Eliminación solicitada", body: "Te avisaremos cuando se complete." } : { title: "No se pudo solicitar", body: res.error });
              })
            }
          >
            Solicitar eliminación
          </LiquidDiamondButton>
          <LiquidDiamondButton variant="ghost" onClick={() => setConfirming(false)}>
            Conservar mi cuenta
          </LiquidDiamondButton>
        </div>
      </GlassModal>
    </div>
  );
}
