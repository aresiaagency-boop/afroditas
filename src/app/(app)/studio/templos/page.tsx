import type { Metadata } from "next";
import Link from "next/link";
import { Fold, ShineTitle } from "@/components/diamond";
import { AffiliationSummary } from "@/components/temples/network";
import { HelpForm, PresenceForm, RemovePresenceButton, ReviewForm } from "@/components/temples/temple-forms";
import { TrustBreakdown, TrustExplain } from "@/components/temples/trust";
import { HouseMemberButtons, InviteAnswerButtons } from "@/components/temples/house-forms";
import { TempleLogo } from "@/components/temples/temple-logo";
import { requireRole } from "@/lib/auth/session";
import { housesOf } from "@/lib/repos/house";
import { TEMPLE_COMMISSION_BPS } from "@/lib/temples/commission";
import { myPresences, reviewableTemples, templeOptions } from "@/lib/repos/temples";
import { ownTrust } from "@/lib/repos/trust";
import { fmtPresence } from "@/lib/temples/format";
import { madridToday, MAX_PRESENCE_DAYS, POLICE_LINE } from "@/lib/temples/network";

export const metadata: Metadata = { title: "Templos · Estoy en…" };

export default async function StudioTemplesPage() {
  const viewer = await requireRole("professional");
  // Aquí no se lee ninguna petición de ayuda: lo que ella escribe no vuelve a esta pantalla.
  const [temples, presences, reviewable, trust, houses] = await Promise.all([templeOptions(), myPresences(viewer.id), reviewableTemples(viewer.id), ownTrust(viewer), housesOf(viewer.id)]);
  const invites = houses.filter((h) => h.status === "invited");
  const mine = houses.filter((h) => h.status === "active");

  return (
    <>
      <ShineTitle tone="diosa" as="h1" className="mt-6 text-4xl leading-[1.04] sm:text-5xl">
        Templos
      </ShineTitle>
      <p className="mt-4 max-w-2xl text-[var(--ink-soft)]">
        Un Templo es un espacio afiliado: pone el sitio, la hostelería y la seguridad. Tú sigues siendo independiente. Si quieres, anuncias
        en cuál estás y hasta cuándo; lo quitas cuando quieras. Nadie más puede ponerte ni quitarte: ni el Templo, ni la casa.
      </p>
      <p className="ld-actions mt-5">
        <Link href="/templos" className="ld-btn" data-size="sm">
          Ver la red de Templos
        </Link>
      </p>

      <div className="mt-7 grid gap-3">
        <Fold open={invites.length > 0} tone={invites.length ? "ferrari" : "pink"} title="Casas" hint={invites.length ? "Un Templo te invita: tú decides" : mine.length ? "Los Templos donde figuras" : "Ningún Templo te ha invitado"} value={mine.length + invites.length || undefined}>
          {houses.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Cuando un Templo te invite a figurar en su casa, lo verás aquí y decidirás tú.</p>
          ) : (
            <ul className="grid gap-2.5" data-my-houses>
              {houses.map((h) => (
                <li key={h.id} className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10" data-my-house={h.status} data-temple={h.temple.slug}>
                  <div className="flex flex-wrap items-center gap-3">
                    <TempleLogo slug={h.temple.slug} name={h.temple.name} hasLogo={h.temple.hasLogo && h.temple.affiliated} size={44} />
                    <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <strong>{h.temple.name}</strong> <span className="text-[var(--ink-faint)]">· {h.temple.city}</span>
                      <span className="block text-sm text-[var(--ink-soft)]">
                        {h.status === "invited"
                          ? "Te invita a figurar en su casa."
                          : h.temple.affiliated
                            ? h.showOnProfile
                              ? "Figuras en su casa y sus datos salen en tu perfil."
                              : "Figuras en su casa. Sus datos no salen en tu perfil."
                            : "Figuras en su casa, pero el Templo aún no está en la red: no se ve."}
                      </span>
                    </p>
                  </div>
                  <div className="ld-actions mt-3">{h.status === "invited" ? <InviteAnswerButtons id={h.id} /> : <HouseMemberButtons id={h.id} shown={h.showOnProfile} />}</div>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 max-w-[66ch] text-sm text-[var(--ink-faint)]">
            Figurar en una casa no te cuesta nada ni te obliga a nada: el Templo no te cobra, no ve tus mensajes, tus ingresos ni tu agenda, y no puede usar tu cuenta. Te vas
            cuando quieras, con un botón. Si alguien te presiona para aceptar o para quedarte, dilo en «Ayuda confidencial», más abajo.
          </p>
          <p className="mt-3 max-w-[66ch] text-sm text-[var(--ink-faint)]" data-house-disclosure>
            Para que lo sepas: mientras figuras en una casa, AFRODITAS paga a ese Templo una comisión del {TEMPLE_COMMISSION_BPS / 100} % de tu cuota y de los planes de placer que
            vendas. La paga AFRODITAS de su parte: a ti no se te descuenta nada y cobras lo mismo. El Templo ve el total de cada mes, no tus pedidos; si eres la única de la casa,
            por ese total puede deducir cuánto has vendido en planes.
          </p>
        </Fold>
        <Fold open tone="pink" title="Estoy en…" hint={presences.length ? "Dónde has anunciado que estás" : "Aún no has anunciado ninguna presencia"} value={presences.length}>
          {presences.length > 0 && (
            <ul className="mb-5 grid gap-2.5" data-my-presences>
              {presences.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10" data-my-presence={p.templeSlug}>
                  <p className="min-w-0 [overflow-wrap:anywhere]">
                    <strong>{p.templeName}</strong> <span className="text-[var(--ink-faint)]">· {p.city}</span>
                    <span className="block text-sm text-[var(--ink-soft)]">
                      {fmtPresence(p)}
                      {!p.shown && " · Ahora no se ve: el Templo no está en la red"}
                    </span>
                  </p>
                  <RemovePresenceButton presenceId={p.id} templeName={p.templeName} />
                </li>
              ))}
            </ul>
          )}
          {viewer.ageVerified ? (
            temples.length > 0 ? (
              <PresenceForm temples={temples} today={madridToday()} maxDays={MAX_PRESENCE_DAYS} />
            ) : (
              <p className="text-[var(--ink-soft)]">Todavía no hay ningún Templo afiliado.</p>
            )
          ) : (
            <p className="ld-chip" data-wrap data-tone="warn">
              Podrás anunciar dónde estás cuando administración haya verificado tu edad.
            </p>
          )}
          <p className="mt-4 max-w-[66ch] text-xs text-[var(--ink-faint)]">
            Lo ven las demás Amantes, la casa y los Amados con paquete Ultra o superior. Como mucho {MAX_PRESENCE_DAYS} días cada vez. Anunciar que
            estás no te compromete a nada con el Templo: no le debes nada por estar.
          </p>
        </Fold>

        <Fold tone="lilac" title="Reseñar un Templo" hint="Higiene, discreción y trato. Solo de los Templos en los que has estado" value={reviewable.length}>
          {reviewable.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Podrás reseñar un Templo cuando hayas anunciado que estás allí y ese día haya llegado.</p>
          ) : (
            <ul className="grid gap-5">
              {reviewable.map((t) => (
                <li key={t.slug}>
                  <p className="pb-3 font-semibold">
                    {t.name} <span className="font-normal text-[var(--ink-faint)]">· {t.city}</span>
                  </p>
                  <ReviewForm slug={t.slug} mine={t.review} />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 max-w-[66ch] text-xs text-[var(--ink-faint)]">Tu reseña solo la ves tú. La media de un Templo no se enseña hasta que tiene tres: nadie sabe cuál es la tuya.</p>
        </Fold>

        {trust && (
          <Fold tone="lilac" title="Tu puntuación de confianza" hint="Decide el orden en que sales en un Templo" value={trust.score}>
            <TrustBreakdown trust={trust} />
            <div className="mt-5 border-t border-white/10 pt-4">
              <TrustExplain kind="amante" />
            </div>
          </Fold>
        )}

        <Fold tone="lilac" shine="safe" title="Ayuda confidencial" hint="Escribe a moderación. Aquí no queda copia">
          <div className="grid max-w-[66ch] gap-3 text-[var(--ink-soft)]">
            <p>
              Si en un Templo, o fuera de él, alguien te exige dinero por estar, te guarda la documentación, te pone horarios o multas, o no te deja
              irte, dilo aquí. Lo lee solo moderación de AFRODITAS. No se avisa al Templo ni a nadie más, y en esta pantalla no queda rastro de lo que
              escribas.
            </p>
            <p className="ld-chip" data-wrap data-police-line>
              <span>
                Canal de la Policía Nacional contra la trata, también de forma anónima:{" "}
                <a href={`tel:${POLICE_LINE.tel}`} className="font-semibold underline underline-offset-4">
                  {POLICE_LINE.phone}
                </a>{" "}
                ·{" "}
                <a href={`mailto:${POLICE_LINE.email}`} className="font-semibold underline underline-offset-4">
                  {POLICE_LINE.email}
                </a>
                . Si hay peligro ahora mismo, el 112.
              </span>
            </p>
          </div>
          <div className="mt-5">
            <HelpForm temples={temples} />
          </div>
        </Fold>

        <Fold tone="lilac" title="Lo que todo Templo acepta" hint="El código de afiliación, en ocho frases">
          <AffiliationSummary />
        </Fold>
      </div>
    </>
  );
}
