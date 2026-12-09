import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { NicknameForm, ReviewFantasy, ShareFantasyForm, WithdrawFantasy } from "@/components/fantasies/fantasy-forms";
import { DiamondCard, Fold, ShineTitle, toneForRole } from "@/components/diamond";
import { requireViewer } from "@/lib/auth/session";
import { getNickname, listOwn, listPending, listWall } from "@/lib/repos/fantasies";

export const metadata: Metadata = { title: "El muro de fantasías" };

const STATUS = { pending: "Esperando revisión", published: "En el muro", rejected: "No publicada", withdrawn: "Retirada" } as const;

/** El muro: lo que los Amados han querido contar, con su apodo. Solo con sesión; nunca en la portada abierta. */
export default async function FantasiesPage() {
  const viewer = await requireViewer();
  const isAmado = viewer.role === "member";
  const isAdmin = viewer.role === "admin";
  const [wall, nickname, own, pending] = await Promise.all([listWall(), isAmado ? getNickname(viewer.id) : null, isAmado ? listOwn(viewer.id) : [], isAdmin ? listPending() : []]);

  return (
    <div className="mx-auto max-w-4xl">
      <p className="eyebrow">Afrodita los escucha</p>
      <ShineTitle tone={toneForRole(viewer.role)} className="mt-2 text-4xl sm:text-5xl">
        El muro de <span className="display-italic">fantasías</span>
      </ShineTitle>
      <p className="mt-4 max-w-2xl text-[var(--ink-soft)]">
        Lo que sueñan los Amados, contado por ellos y firmado con su apodo. Cada texto lo ha enviado su autor para que se publique, lo ha revisado la casa
        y su autor lo retira cuando quiere. Aquí no se queda con nadie ni se pide nada: se cuenta.
      </p>

      {isAdmin && (
        <div className="mt-6">
          <Fold open={pending.length > 0} tone="pink" title="Por revisar" hint="Nada sale al muro sin que lo mires" value={pending.length}>
            {pending.length === 0 ? (
              <p className="text-[var(--ink-soft)]">No hay ninguna esperando.</p>
            ) : (
              <ul className="grid gap-3" data-fantasy-pending>
                {pending.map((f) => (
                  <li key={f.id} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
                    <p className="text-sm text-[var(--ink-faint)]">{f.nickname}</p>
                    <p className="mt-1 [overflow-wrap:anywhere]">{f.body}</p>
                    <ReviewFantasy id={f.id} />
                  </li>
                ))}
              </ul>
            )}
          </Fold>
        </div>
      )}

      {isAmado && (
        <div className="mt-6 grid gap-3">
          <Fold tone="pink" title="Cuenta la tuya" hint={nickname ? `Saldrá firmada como ${nickname}` : "Primero, tu apodo"}>
            <div className="grid gap-5">
              <NicknameForm nickname={nickname} />
              <ShareFantasyForm hasNickname={!!nickname} />
              <p className="max-w-[62ch] text-sm text-[var(--ink-faint)]">
                Una fantasía dice algo íntimo de ti: por eso solo se publica si marcas la casilla, sale con tu apodo y nunca con tu alias, y la retiras cuando
                quieras. Sin datos de contacto, sin nombres de otras personas y dentro de las reglas de la casa.
              </p>
            </div>
          </Fold>
          {own.length > 0 && (
            <Fold tone="lilac" title="Las tuyas" hint="Solo las ves tú, con su estado" value={own.length}>
              <ul className="grid gap-3" data-fantasy-own>
                {own.map((f) => (
                  <li key={f.id} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10" data-status={f.status}>
                    <p className="ld-chip" data-tone={f.status === "published" ? "ok" : f.status === "pending" ? "warn" : undefined}>
                      {STATUS[f.status]}
                    </p>
                    <p className="mt-2 [overflow-wrap:anywhere]">{f.body}</p>
                    {f.reviewNote && <p className="mt-1 text-sm text-[var(--ink-soft)]">Motivo: {f.reviewNote}</p>}
                    <p className="mt-3">
                      <WithdrawFantasy id={f.id} />
                    </p>
                  </li>
                ))}
              </ul>
            </Fold>
          )}
        </div>
      )}

      <section className="mt-8" aria-labelledby="muro-h">
        <h2 id="muro-h" className="sr-only">
          Fantasías publicadas
        </h2>
        {wall.length === 0 ? (
          <p className="py-10 text-center text-[var(--ink-soft)]">El muro está vacío. La primera fantasía puede ser la tuya.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2" data-fantasy-wall>
            {wall.map((f, i) => (
              <li key={f.id} className="ld-wish" style={{ "--i": Math.min(i, 12) } as CSSProperties}>
                <DiamondCard className="h-full p-5" plasma="live">
                  <p className="display text-xl leading-snug [overflow-wrap:anywhere]">«{f.body}»</p>
                  <p className="mt-3 text-sm text-[#ff9ad1]" data-fantasy-nick>
                    {f.nickname}
                  </p>
                </DiamondCard>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
