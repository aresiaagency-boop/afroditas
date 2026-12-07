import type { Metadata } from "next";
import Link from "next/link";
import { Fold, ShineTitle, toneForRole } from "@/components/diamond";
import { AffiliationSummary, EventList, NO_PRICE, PresenceList, TemplesClosed } from "@/components/temples/network";
import { TrustBreakdown, TrustChip, TrustExplain } from "@/components/temples/trust";
import { requireViewer } from "@/lib/auth/session";
import { getPassport, listTemples, templeAccess, type TempleCard } from "@/lib/repos/temples";
import { ownTrust } from "@/lib/repos/trust";
import { fmtDay } from "@/lib/temples/format";
import { TEMPLE_PERKS } from "@/lib/temples/network";

export const metadata: Metadata = { title: "Templos de Placer" };

function TempleFold({ t, open }: { t: TempleCard; open: boolean }) {
  const here = t.presence.filter((p) => p.here).length;
  return (
    <Fold
      open={open}
      tone="pink"
      title={<span className="display text-2xl">{t.name}</span>}
      hint={[t.zone, t.hours || "Horario sin publicar"].filter(Boolean).join(" · ")}
      value={<span aria-label={`Puntuación ${t.trust.score} de 100`}>{t.trust.score}</span>}
    >
      <div className="grid gap-5" data-temple={t.slug}>
        {t.description && <p className="max-w-[66ch] text-[var(--ink-soft)]">{t.description}</p>}
        <p className="flex flex-wrap gap-2">
          <TrustChip trust={t.trust} what="Puntuación" />
          <span className="ld-chip" data-wrap>
            {t.hours || "Horario sin publicar"}
          </span>
        </p>
        {t.spaces.length > 0 && (
          <div>
            <h3 className="eyebrow">Espacios</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {t.spaces.map((s) => (
                <li key={s} className="ld-chip">
                  {s}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <h3 className="eyebrow">
            Quién ha anunciado que está · {here} ahora{t.presence.length > here ? `, ${t.presence.length - here} más adelante` : ""}
          </h3>
          <div className="mt-2">
            <PresenceList presence={t.presence} />
          </div>
        </div>
        <div>
          <h3 className="eyebrow">Próximos eventos</h3>
          <div className="mt-2">
            <EventList events={t.events} />
          </div>
        </div>
        <p>
          <Link href={`/templos/${t.slug}`} className="ld-btn" data-size="sm">
            Ver la ficha de {t.name}
          </Link>
        </p>
      </div>
    </Fold>
  );
}

export default async function TemplesPage() {
  const viewer = await requireViewer();
  const tone = toneForRole(viewer.role);
  const access = await templeAccess(viewer);
  // Puerta cerrada: Oro o sin paquete. No se pide la red ni se enseña ningún Templo.
  if (!access.open) return <TemplesClosed tone={tone} planName={access.plan?.name ?? null} />;

  const isAmado = viewer.role === "member";
  const [temples, passport, trust] = await Promise.all([listTemples(viewer), isAmado ? getPassport(viewer.id) : null, isAmado ? ownTrust(viewer) : null]);
  // La lista ya viene por puntuación: las ciudades salen en el orden de su Templo mejor puntuado.
  const cities = [...new Set(temples.map((t) => t.city))];
  const first = temples[0]?.slug;
  const perks = access.plan ? TEMPLE_PERKS[access.plan.id] : [];

  return (
    <div className="mx-auto max-w-3xl" data-temples="open">
      <p className="eyebrow">Red de espacios afiliados</p>
      <ShineTitle tone={tone} className="mt-3 text-4xl leading-[1.04] sm:text-5xl">
        Templos de Placer
      </ShineTitle>
      <p className="mt-4 max-w-xl text-[var(--ink-soft)]">
        Un Templo es un espacio afiliado: un local comprobado que pone el sitio, la hostelería y la seguridad. Cada Amante es independiente
        y decide si está, cuándo y con quién. {viewer.role === "professional" ? "Tú anuncias dónde estás y lo quitas cuando quieres." : "Aquí ves cada casa, quién ha anunciado que está y qué eventos tiene."}
      </p>
      <p className="ld-chip mt-5" data-wrap role="note">
        {NO_PRICE}
      </p>
      <div className="ld-actions mt-5">
        {viewer.role === "professional" && (
          <Link href="/studio/templos" className="ld-btn ld-plasma" data-variant="primary" data-size="sm">
            <span className="relative">Estoy en… · anunciar dónde estoy</span>
          </Link>
        )}
        {isAmado && (
          <Link href="/membresias" className="ld-btn" data-variant="ghost" data-size="sm">
            {access.plan?.name} · ver membresías
          </Link>
        )}
        {viewer.role === "admin" && (
          <>
            <Link href="/admin/templos" className="ld-btn" data-size="sm">
              Gestionar Templos
            </Link>
            <Link href="/admin/direccion" className="ld-btn" data-variant="ghost" data-size="sm">
              Dirección
            </Link>
          </>
        )}
      </div>

      {passport && (
        <div className="ld-stack mt-7">
          <Fold tone="lilac" title="Tu pasaporte de Templos" hint={`Nivel: ${passport.level.name}${passport.level.next ? ` · te falta ${passport.level.next === 1 ? "un Templo" : `${passport.level.next} Templos`} para el siguiente` : ""}`} value={`${passport.total} ${passport.total === 1 ? "sello" : "sellos"}`}>
            <dl className="grid gap-3 sm:grid-cols-3" data-passport>
              {[
                ["Sellos", String(passport.total)],
                ["Templos distintos", String(passport.temples)],
                ["Nivel", passport.level.name],
              ].map(([label, value]) => (
                <div key={label} className="ld-xp p-4">
                  <dt className="eyebrow">{label}</dt>
                  <dd className="mt-2 text-2xl font-semibold" data-passport-value={label}>
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 max-w-[66ch] text-sm text-[var(--ink-soft)]">
              Un sello por Templo y día. Lo pones tú en la ficha del Templo, con el código que te dicen en su recepción. El nivel sube con los
              Templos distintos que visitas.
            </p>
            {passport.stamps.length > 0 && (
              <ul className="mt-4 grid gap-2">
                {passport.stamps.slice(0, 12).map((s, i) => (
                  <li key={`${s.templeSlug}-${s.on}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-4 rounded-2xl bg-white/5 px-3.5 py-2.5 ring-1 ring-white/10">
                    <span className="[overflow-wrap:anywhere]">
                      {s.templeName} <span className="text-[var(--ink-faint)]">· {s.city}</span>
                    </span>
                    <span className="data text-sm text-[var(--ink-soft)]">{fmtDay(s.on)}</span>
                  </li>
                ))}
              </ul>
            )}
            <h3 className="eyebrow mt-6">Cortesías de {access.plan?.name}</h3>
            <ul className="mt-2 flex flex-wrap gap-2" data-perks>
              {perks.map((perk) => (
                <li key={perk} className="ld-chip">
                  {perk}
                </li>
              ))}
            </ul>
            <p className="mt-3 max-w-[66ch] text-xs text-[var(--ink-faint)]">
              Son cortesías de hostelería de la casa, en su recepción. Nunca un servicio de una persona: eso no lo da ni lo vende ningún paquete.
            </p>
          </Fold>
          {trust && (
            <Fold tone="lilac" title="Tu puntuación de confianza" hint="La ve la Amante a la que enciendes una llama" value={trust.score}>
              <TrustBreakdown trust={trust} />
              <div className="mt-5 border-t border-white/10 pt-4">
                <TrustExplain kind="amado" />
              </div>
            </Fold>
          )}
        </div>
      )}

      {temples.length === 0 && <p className="mt-9 text-[var(--ink-soft)]">Todavía no hay ningún Templo afiliado.</p>}
      {cities.map((city) => (
        <section key={city} aria-labelledby={`city-${city}`} data-city={city}>
          <h2 id={`city-${city}`} className="eyebrow mt-9">
            {city}
          </h2>
          <div className="ld-stack mt-3">
            {temples.filter((t) => t.city === city).map((t) => (
              <TempleFold key={t.id} t={t} open={t.slug === first} />
            ))}
          </div>
        </section>
      ))}

      <h2 className="eyebrow mt-9">Cómo funciona la red</h2>
      <div className="ld-stack mt-3">
        <Fold tone="lilac" title="Cómo se calcula la puntuación" hint="Reseñas y antigüedad. La posición no se vende">
          <TrustExplain kind="templo" />
          <p className="mt-4 max-w-[66ch] text-[var(--ink-soft)]">
            En cada Templo, quién ha anunciado que está sale por este orden: primero quien ya está y después quien llegará; entre ellas, por
            su puntuación de confianza. Nunca por cuántos encuentros tiene nadie.
          </p>
        </Fold>
        <Fold tone="lilac" shine="safe" title="Lo que todo Templo acepta" hint="El código de afiliación, en ocho frases">
          <AffiliationSummary />
        </Fold>
      </div>
    </div>
  );
}
