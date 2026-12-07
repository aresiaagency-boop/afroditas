import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Fold, ShineTitle, toneForRole } from "@/components/diamond";
import { AffiliationSummary, EventList, NO_PRICE, PresenceList } from "@/components/temples/network";
import { ReviewForm, StampForm } from "@/components/temples/temple-forms";
import { TrustBreakdown, TrustChip, TrustExplain } from "@/components/temples/trust";
import { TempleLogo } from "@/components/temples/temple-logo";
import { requireViewer } from "@/lib/auth/session";
import { houseFaces, templeContact } from "@/lib/repos/house";
import { getTemple, templeAccess } from "@/lib/repos/temples";
import { fmtLong } from "@/lib/temples/format";
import { MIN_REVIEWS } from "@/lib/temples/trust";

export const metadata: Metadata = { title: "Templo" };

const stars = (n: number) => n.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default async function TemplePage({ params }: { params: Promise<{ slug: string }> }) {
  const viewer = await requireViewer();
  const { slug } = await params;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 48) notFound();
  // Quien no ve la red va a la puerta cerrada: desde aquí no se confirma ni que el Templo exista.
  if (!(await templeAccess(viewer)).open) redirect("/templos");
  const t = await getTemple(viewer, slug);
  if (!t) notFound();
  const [contact, faces] = await Promise.all([templeContact(t.id), houseFaces(t.id, viewer.id)]);
  const tone = toneForRole(viewer.role);
  const isAmado = viewer.role === "member";
  const here = t.presence.filter((p) => p.here).length;

  return (
    <div className="mx-auto max-w-3xl" data-temple={t.slug}>
      <p className="eyebrow">
        <Link href="/templos" className="underline-offset-4 hover:underline">
          Templos
        </Link>{" "}
        · {t.city}
        {t.zone && ` · ${t.zone}`}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        {contact?.hasLogo && <TempleLogo slug={t.slug} name={t.name} hasLogo size={72} />}
        <ShineTitle tone={tone} className="min-w-0 text-4xl leading-[1.04] [overflow-wrap:anywhere] sm:text-5xl">
          {t.name}
        </ShineTitle>
      </div>
      {t.description && <p className="mt-4 max-w-xl text-[var(--ink-soft)]">{t.description}</p>}
      <p className="mt-5 flex flex-wrap gap-2">
        <TrustChip trust={t.trust} what="Puntuación" />
        <span className="ld-chip" data-wrap>
          {t.hours || "Horario sin publicar"}
        </span>
      </p>
      <p className="mt-4 max-w-xl text-sm text-[var(--ink-faint)]">{NO_PRICE}</p>

      <div className="ld-stack mt-7">
        {contact && (contact.address || contact.phone || contact.website || faces.length > 0) && (
          <Fold tone="pink" title="La casa" hint={faces.length ? "Sus datos y las Amantes que figuran en ella" : "Sus datos de contacto"} value={faces.length || undefined}>
            <dl className="grid gap-2 text-sm" data-temple-contact>
              {[
                ["Dirección", contact.address],
                ["Teléfono", contact.phone],
                ["Web", contact.website],
              ]
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <dt className="text-[var(--ink-faint)]">{label}</dt>
                    <dd className="min-w-0 [overflow-wrap:anywhere]">{value}</dd>
                  </div>
                ))}
            </dl>
            {faces.length > 0 && (
              <>
                <h3 className="eyebrow mt-5 pb-3">Amantes de la casa</h3>
                <ul className="flex flex-wrap gap-2" data-house-faces>
                  {faces.map((f) => (
                    <li key={f.alias} className="min-w-0 max-w-full">
                      <Link href={`/perfil/${f.alias}`} className="ld-btn max-w-full !whitespace-normal [overflow-wrap:anywhere]" data-size="sm">
                        {f.displayName}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="mt-4 max-w-[66ch] text-xs text-[var(--ink-faint)]">
              Estos datos los publica el Templo, que responde de su local. Cada Amante figura aquí porque ella lo ha aceptado, y se quita cuando quiere. AFRODITAS solo presta
              la red social: no gestiona el local, y hablar con una Amante se hace con ella, en su perfil.
            </p>
          </Fold>
        )}
        <Fold open tone="pink" title="Quién ha anunciado que está" hint="Lo anuncia cada Amante y lo quita cuando quiere" value={here === t.presence.length ? here : `${here} + ${t.presence.length - here}`}>
          <PresenceList presence={t.presence} />
          <p className="mt-3 max-w-[66ch] text-xs text-[var(--ink-faint)]">
            Primero quien ya está y después quien llegará; entre ellas, por puntuación de confianza. El Templo no añade ni quita a nadie de esta lista.
          </p>
        </Fold>
        <Fold tone="pink" title="Próximos eventos" hint="Anuncios de la casa. Aquí no se reserva ni se paga nada" value={t.events.length}>
          <EventList events={t.events} />
        </Fold>
        <Fold tone="lilac" title="Espacios y normas de la casa" hint={t.spaces.slice(0, 3).join(" · ") || "Sin publicar"}>
          {t.spaces.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {t.spaces.map((s) => (
                <li key={s} className="ld-chip">
                  {s}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 max-w-[66ch] text-[var(--ink-soft)]">{t.houseRules || "La casa todavía no ha publicado sus normas."}</p>
        </Fold>
        {isAmado && (
          <Fold tone="lilac" title="Sellar mi pasaporte" hint={t.mine.stampedToday ? "Ya tienes el sello de hoy" : "Con el código que te dicen en la recepción"} value={`${t.mine.stamps} ${t.mine.stamps === 1 ? "sello" : "sellos"}`}>
            {t.mine.stampedToday ? (
              <p className="text-[var(--ink-soft)]" data-stamped-today>
                Ya has sellado hoy en este Templo. Mañana podrás sellar otra vez.
              </p>
            ) : (
              <StampForm slug={t.slug} />
            )}
            <p className="mt-3 max-w-[66ch] text-xs text-[var(--ink-faint)]">Un sello por Templo y día. El sello dice que has estado en la casa; no apunta con quién ni para qué.</p>
          </Fold>
        )}
        <Fold tone="lilac" title="Reseñas" hint="Higiene, discreción y trato, de quien ha estado" value={t.reviews ? stars((t.reviews.hygiene + t.reviews.discretion + t.reviews.treatment) / 3) : "—"}>
          {t.reviews ? (
            <dl className="grid gap-3 sm:grid-cols-3" data-review-averages>
              {[
                ["Higiene", t.reviews.hygiene],
                ["Discreción", t.reviews.discretion],
                ["Trato", t.reviews.treatment],
              ].map(([label, avg]) => (
                <div key={label as string} className="ld-xp p-4">
                  <dt className="eyebrow">{label}</dt>
                  <dd className="mt-2 text-2xl font-semibold">
                    {stars(avg as number)} <span className="text-sm font-normal text-[var(--ink-soft)]">de 5</span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-[var(--ink-soft)]">Las medias se enseñan cuando hay {MIN_REVIEWS} reseñas o más: así ninguna reseña señala a quien la escribió.</p>
          )}
          {t.mine.canReview ? (
            <div className="mt-5 border-t border-white/10 pt-4">
              <p className="pb-3 text-sm text-[var(--ink-soft)]">Tu reseña. Solo la ves tú: cuenta en la media, junto con las demás.</p>
              <ReviewForm slug={t.slug} mine={t.mine.review} />
            </div>
          ) : (
            viewer.role !== "admin" && (
              <p className="mt-4 text-sm text-[var(--ink-faint)]">
                {isAmado ? "Podrás reseñarlo cuando tengas un sello de este Templo." : "Podrás reseñarlo cuando hayas anunciado que estás aquí y ese día haya llegado."}
              </p>
            )
          )}
        </Fold>
        <Fold tone="lilac" shine="safe" title="Código de afiliación" hint={`Aceptado el ${fmtLong(t.affiliation.acceptedAt)}`}>
          <AffiliationSummary />
          <p className="mt-4 flex flex-wrap items-center gap-2 text-sm text-[var(--ink-soft)]">
            <span className="ld-chip" data-tone={t.affiliation.intact ? "ok" : "live"} data-affiliation-check>
              {t.affiliation.intact ? "Huella comprobada" : "La huella no coincide con el texto de hoy"}
            </span>
            <span>Versión {t.affiliation.version}</span>
          </p>
          <p className="data mt-2 break-all text-xs text-[var(--ink-faint)]" data-affiliation-hash>
            {t.affiliation.sha256}
          </p>
          <p className="mt-3 max-w-[66ch] text-xs text-[var(--ink-faint)]">
            La huella es el SHA-256 del texto que aceptó el responsable del Templo, con su nombre y la fecha. Deja constancia de qué aceptó;
            no demuestra por sí sola que lo cumpla. Si ves que no se cumple, dilo: moderación puede suspender la afiliación.
          </p>
        </Fold>
        <Fold tone="lilac" title="Cómo se calcula su puntuación" hint="Reseñas y antigüedad. La posición no se vende" value={t.trust.score}>
          <TrustBreakdown trust={t.trust} />
          <div className="mt-5 border-t border-white/10 pt-4">
            <TrustExplain kind="templo" />
          </div>
        </Fold>
      </div>

      {viewer.role === "professional" && (
        <p className="ld-actions mt-7">
          <Link href="/studio/templos" className="ld-btn" data-size="sm">
            Estoy en… · anunciar dónde estoy
          </Link>
        </p>
      )}
    </div>
  );
}
