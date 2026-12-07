import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Fold, ShineTitle, SimBadge } from "@/components/diamond";
import { KeyOpens } from "@/components/palace/key-opens";
import s from "@/components/palace/palace.module.css";
import { AgreementExplainer } from "@/components/redoor/agreement-explainer";
import { Excluded } from "@/components/redoor/excluded";
import { googleConfigured } from "@/lib/auth/google";
import { hasPortalPass } from "@/lib/auth/portal-pass";
import { requireRole } from "@/lib/auth/session";
import { isSimulation } from "@/lib/env";
import { GATE } from "@/lib/redside/palace";
import { redoorAccess } from "@/lib/repos/redoor";

export const metadata: Metadata = { title: "La puerta de El Portal Rojo" };

/**
 * La puerta del palacio. Es otra casa: ni la cabecera ni la barra de la app.
 * Quien tiene El Portal Rojo vuelve a identificarse aquí y recibe su pase; quien no, ve la puerta cerrada y qué abre la llave.
 */
export default async function GatePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const viewer = await requireRole("member", "professional");
  if (await hasPortalPass(viewer.id)) redirect("/portal-rojo");
  const access = await redoorAccess(viewer.id);
  const isAmante = viewer.role === "professional";
  const allowed = !!access && (isAmante ? access.ageVerified : access.ultravip);
  const copy = GATE[isAmante ? "professional" : "member"];
  const { error } = await searchParams;

  return (
    <>
      <section className={s.gate} data-gate={allowed ? "open" : "closed"}>
        <picture>
          <source type="image/webp" srcSet="/palacio/puerta-768.webp 768w, /palacio/puerta-1344.webp 1344w" sizes="100vw" />
          <img className={s.gateImg} src="/palacio/puerta.jpg" alt="" width={1344} height={752} fetchPriority="high" />
        </picture>
        <div className={s.gateTop}>
          <Link href="/feed" className="ld-btn" data-variant="ghost" data-size="sm">
            Volver a AFRODITAS
          </Link>
          {isSimulation && <SimBadge>Demo</SimBadge>}
        </div>
        <div className={s.gateBody}>
          <p className="eyebrow">Solo ULTRAVIP · la puerta del palacio</p>
          <ShineTitle tone="fuego" className="mt-3 text-5xl leading-[1.02] sm:text-7xl">
            El Portal Rojo
          </ShineTitle>
          <p className="display-italic mx-auto mt-4 max-w-[30ch] text-2xl leading-snug [text-wrap:balance] sm:text-3xl">{copy.lead}</p>
          <p className="mx-auto mt-4 max-w-[52ch] text-[var(--ink-soft)] [text-wrap:pretty]">{copy.body}</p>

          {error && (
            <p role="alert" className="ld-chip mx-auto mt-5 !whitespace-normal !rounded-2xl !px-4 !py-3" data-tone="warn">
              {error}
            </p>
          )}

          {allowed ? (
            <form action="/api/auth/portal" method="post" className="mt-7 grid justify-items-center gap-3">
              <button type="submit" className="pal-key text-base" data-gate-key>
                {googleConfigured() ? "Volver a identificarme con Google" : "Entrar con mi cuenta"}
              </button>
              <p className="max-w-[46ch] text-sm text-[var(--ink-faint)]">
                {copy.key}
                {!googleConfigured() && " En esta demostración la cuenta de ejemplo no tiene contraseña: el pase se da a la sesión que ya tienes abierta."}
              </p>
            </form>
          ) : (
            <div className="mt-7 grid justify-items-center gap-3">
              <p className="ld-chip !whitespace-normal !rounded-2xl !px-4 !py-3" data-tone="warn" role="status">
                {isAmante
                  ? "Podrás abrir tu Portal Rojo cuando administración haya verificado tu edad."
                  : "La puerta está cerrada. Se abre con el paquete El Portal Rojo, el más alto de la casa: con él eres ULTRAVIP."}
              </p>
              {!isAmante && (
                <p className="ld-actions justify-center">
                  <Link href="/membresias" className="pal-key">
                    Ver los paquetes
                  </Link>
                  <Link href="/cupido" className="ld-btn" data-size="sm">
                    Preguntar a Cupido
                  </Link>
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      <div className={s.below}>
        <p className="pal-rule" aria-hidden="true">
          <span />
        </p>
        <div className="mt-6 grid gap-3">
          <Fold shine="diamante" tone="pink" title="Lo que abre la llave" hint="Tres razones, y lo que cuesta">
            <KeyOpens />
          </Fold>
          <AgreementExplainer />
          <Excluded />
        </div>
      </div>
    </>
  );
}
