import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/actions";
import { DiamondAvatar, DiamondCard, Fold, ShineTitle, toneForRole } from "@/components/diamond";
import { SecurityNotice } from "@/components/shell/security-notice";
import { AdInterestsForm } from "@/components/ads/ad-forms";
import { NicknameForm } from "@/components/fantasies/fantasy-forms";
import { SettingsPanel } from "@/components/social/settings-panel";
import { requireViewer } from "@/lib/auth/session";
import { AD_CATEGORIES, DECLARABLE_IDS, MAX_INTERESTS } from "@/lib/ads/catalog";
import { q1 } from "@/lib/db";
import { getAdInterests, seesAds } from "@/lib/repos/ads";
import { getNickname } from "@/lib/repos/fantasies";

export const metadata: Metadata = { title: "Ajustes" };

const ROLE = { admin: "Administración", professional: "Amante", member: "Amado" } as const;

export default async function SettingsPage() {
  const viewer = await requireViewer();
  const profile = await q1<{ is_private: boolean }>(`SELECT is_private FROM profiles WHERE user_id = $1::uuid`, [viewer.id]);
  const tone = toneForRole(viewer.role);
  const isAmado = viewer.role === "member";
  const [adInterests, withAds] = isAmado ? await Promise.all([getAdInterests(viewer.id), seesAds(viewer)]) : [[], false];
  const nickname = isAmado ? await getNickname(viewer.id) : null;

  return (
    <div className="mx-auto max-w-2xl">
      <ShineTitle tone={tone} className="text-5xl">
        Ajustes
      </ShineTitle>
      <p className="mt-3 text-[var(--ink-soft)]">Tu cuenta, tu privacidad y tus datos. Aquí decides qué se ve de ti.</p>
      <DiamondCard className="mt-6 p-5" plasma="live">
        <div className="flex items-center gap-4">
          <DiamondAvatar seed={viewer.alias} name={viewer.displayName} size={64} />
          <div className="min-w-0">
            <p className="display text-2xl">{viewer.displayName}</p>
            <p className="text-[var(--ink-soft)] [overflow-wrap:anywhere]">
              @{viewer.alias} · {ROLE[viewer.role]}
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="ld-chip" data-wrap data-tone={viewer.ageVerified ? "ok" : "warn"}>
            {viewer.ageVerified ? "Edad comprobada con documento" : "Has declarado que eres mayor de edad. Aún no se ha comprobado con un documento"}
          </span>
        </div>
        <div className="ld-actions mt-4">
          <Link href={`/perfil/${viewer.alias}`} className="ld-btn" data-size="sm">Ver mi perfil</Link>
          <Link href="/diosas" className="ld-btn" data-size="sm">Las Diosas</Link>
          <Link href="/notificaciones" className="ld-btn" data-size="sm">Notificaciones</Link>
        </div>
      </DiamondCard>
      <div className="mt-5">
        {viewer.role !== "admin" && (
          <Fold tone="pink" title="Membresía" hint={viewer.role === "professional" ? "Tu cuota mensual" : "Tu paquete y los demás"}>
            <p className="max-w-[62ch] text-[var(--ink-soft)]">
              {viewer.role === "professional" ? "Aquí ves tu cuota y hasta cuándo está activa." : "Aquí ves tu paquete, cuántas llamas te quedan este mes y lo que abre cada uno."}
            </p>
            <p className="mt-3">
              <Link href="/membresias" className="ld-btn" data-size="sm">
                Ver membresías
              </Link>
            </p>
          </Fold>
        )}
        {viewer.role !== "admin" && (
          <Fold tone="pink" title="Pagos y facturas" hint="Lo que tienes pendiente, tu contrato, tu domiciliación y tus facturas">
            <p className="max-w-[62ch] text-[var(--ink-soft)]">Aquí pagas lo que contratas, lees y aceptas tu contrato, firmas o revocas la domiciliación y guardas tus facturas.</p>
            <p className="mt-3">
              <Link href="/pagos" className="ld-btn" data-size="sm">
                Ir a pagos y facturas
              </Link>
            </p>
          </Fold>
        )}
        {isAmado && (
          <Fold tone="pink" title="Tu apodo" hint={nickname ? `En el muro de fantasías sales como ${nickname}` : "El nombre con el que firmas en el muro de fantasías"}>
            <NicknameForm nickname={nickname} />
            <p className="mt-4">
              <Link href="/fantasias" className="ld-btn" data-size="sm">
                Ir al muro de fantasías
              </Link>
            </p>
          </Fold>
        )}
        {isAmado && (
          <div id="publicidad" className="scroll-mt-24">
            <Fold tone="pink" title="Publicidad" hint={withAds ? "Qué te interesa, si quieres decirlo" : "Con tu paquete no ves ninguna"}>
              <div className="grid max-w-[62ch] gap-3 text-[var(--ink-soft)]">
                <p>
                  {withAds
                    ? "En modo gratis ves anuncios de marcas. Con cualquier paquete desaparecen."
                    : "Tienes un paquete activo: no ves publicidad. Lo que marques aquí solo contaría si volvieras al modo gratis."}
                </p>
                <p>
                  Si marcas algún interés, esos anuncios te salen primero. Si no marcas nada, salen por turno. Para la publicidad nunca se usan tus
                  33 experiencias, tus llamas, tus mensajes ni a quién sigues, y ninguna empresa recibe datos tuyos.
                </p>
              </div>
              <div className="mt-4">
                <AdInterestsForm options={DECLARABLE_IDS.map((id) => ({ id, name: AD_CATEGORIES[id].name }))} selected={adInterests} max={MAX_INTERESTS} />
              </div>
              {withAds && (
                <p className="mt-4">
                  <Link href="/membresias" className="ld-btn" data-size="sm">
                    Quitar la publicidad
                  </Link>
                </p>
              )}
            </Fold>
          </div>
        )}
        <Fold shine="safe" title="Seguridad de tu cuenta" hint="Aviso importante: tu cuenta solo la abres tú, con tu Google">
          <SecurityNotice />
        </Fold>
      </div>
      <div className="mt-5">
        <SettingsPanel isPrivate={profile?.is_private ?? false} canBePrivate={viewer.role === "member"} tone={tone} />
      </div>
      <form action={logout} className="mt-6">
        <button className="ld-btn" type="submit">
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}
