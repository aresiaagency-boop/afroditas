"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { blockUser, createContactRequest, startConversation, toggleFollow, toggleSubscription, type ActionResult } from "@/app/actions";
import { GlassModal, LiquidDiamondButton, PlasmaInput, PlasmaSelect, PlasmaTextarea, useNotify } from "@/components/diamond";
import { formatDuration, formatMoney, type Service } from "@/lib/types";

export function ProfileActions({
  alias,
  displayName,
  isFollowing,
  isSubscribed,
  canContact,
  services,
}: {
  alias: string;
  displayName: string;
  isFollowing: boolean;
  isSubscribed: boolean;
  canContact: boolean;
  services: Service[];
}) {
  const notify = useNotify();
  const router = useRouter();
  const [following, setFollowing] = useState(isFollowing);
  const [subscribed, setSubscribed] = useState(isSubscribed);
  const [requestOpen, setRequestOpen] = useState(false);
  const [pending, start] = useTransition();
  const [reqState, reqAction, reqPending] = useActionState<ActionResult | null, FormData>(createContactRequest, null);

  return (
    <>
      {/* Sin caja propia: los botones se colocan en la fila de acciones del perfil, junto al de la llama. */}
      <div className="contents">
        <LiquidDiamondButton
          variant={following ? "glass" : "primary"}
          aria-pressed={following}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await toggleFollow(alias);
              if (res.ok) setFollowing(res.following);
              else notify({ title: "No se pudo actualizar", body: res.error });
            })
          }
        >
          {following ? "Siguiendo" : "Seguir"}
        </LiquidDiamondButton>
        {canContact && (
          <>
            <LiquidDiamondButton
              aria-pressed={subscribed}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await toggleSubscription(alias);
                  if (res.ok) {
                    setSubscribed(res.subscribed);
                    notify({ title: res.subscribed ? `Suscripción a ${displayName} activa` : "Suscripción cancelada", body: res.subscribed ? "Cobro simulado: no se ha movido dinero." : undefined });
                  } else notify({ title: "Suscripción no disponible", body: res.error });
                })
              }
            >
              {subscribed ? "Suscrito" : "Suscribirme"}
            </LiquidDiamondButton>
            <form action={startConversation.bind(null, alias)} className="contents">
              <LiquidDiamondButton type="submit">Enviar mensaje</LiquidDiamondButton>
            </form>
            <LiquidDiamondButton onClick={() => setRequestOpen(true)}>Solicitar cita</LiquidDiamondButton>
          </>
        )}
        <LiquidDiamondButton
          variant="ghost"
          disabled={pending}
          onClick={() => {
            if (!window.confirm(`¿Bloquear a ${displayName}? Dejaréis de veros y de poder escribiros.`)) return;
            start(async () => {
              const res = await blockUser(alias);
              if (res.ok) router.push("/feed");
              else notify({ title: "No se pudo bloquear", body: res.error });
            });
          }}
        >
          Bloquear
        </LiquidDiamondButton>
      </div>

      <GlassModal open={requestOpen} onClose={() => setRequestOpen(false)} title={`Solicitar cita con ${displayName}`}>
        {reqState?.ok ? (
          <div>
            <p>Solicitud enviada. {displayName} la verá en su panel y te responderá ella misma; si acepta, se abrirá vuestra conversación.</p>
            <LiquidDiamondButton className="mt-5" onClick={() => setRequestOpen(false)}>
              Cerrar
            </LiquidDiamondButton>
          </div>
        ) : (
          <form action={reqAction} className="grid gap-4">
            <input type="hidden" name="proAlias" value={alias} />
            <p className="text-sm text-[var(--ink-soft)]">
              Esto es una solicitud, no una reserva. Las condiciones las acordáis directamente entre vosotros.
            </p>
            {services.length > 0 && (
              <PlasmaSelect id="serviceId" name="serviceId" label="Servicio que te interesa" defaultValue="">
                <option value="">Sin especificar</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {formatDuration(s.durationMin)} · {formatMoney(s.priceCents, s.currency)}
                  </option>
                ))}
              </PlasmaSelect>
            )}
            <PlasmaInput id="preferredAt" name="preferredAt" type="datetime-local" label="Fecha y hora que prefieres (opcional)" />
            <PlasmaTextarea id="note" name="note" label="Mensaje para ella" maxLength={600} placeholder="Preséntate y cuéntale qué tienes en mente." />
            {reqState && !reqState.ok && <p role="alert" className="text-sm text-[#ff9ad1]">{reqState.error}</p>}
            <div className="flex flex-wrap gap-3">
              <LiquidDiamondButton type="submit" variant="primary" disabled={reqPending}>
                {reqPending ? "Enviando…" : "Enviar solicitud"}
              </LiquidDiamondButton>
              <LiquidDiamondButton type="button" variant="ghost" onClick={() => setRequestOpen(false)}>
                Cancelar
              </LiquidDiamondButton>
            </div>
          </form>
        )}
      </GlassModal>
    </>
  );
}
