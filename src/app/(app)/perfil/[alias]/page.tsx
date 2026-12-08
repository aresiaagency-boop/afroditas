import { BadgeCheck, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DiamondAvatar, DiamondCard, Fold, JewelArt, Polaris, ShineTitle, shineClass, toneForRole } from "@/components/diamond";
import { AffinityList, Constellation } from "@/components/experiences/constellation";
import { FlameButton } from "@/components/experiences/flame-button";
import { ProfileActions } from "@/components/social/profile-actions";
import { TempleLogo } from "@/components/temples/temple-logo";
import { requireViewer } from "@/lib/auth/session";
import { q1 } from "@/lib/db";
import { EXPERIENCE_COUNT } from "@/lib/experiences/catalog";
import { affinity, getChoices, vaultVisibleTo } from "@/lib/repos/experiences";
import { offersOf } from "@/lib/repos/finance";
import { formatEuros } from "@/lib/billing/plans";
import { getPostsByAuthor, getProfileByAlias, getServices } from "@/lib/repos/social";
import { housesOnProfile } from "@/lib/repos/house";
import { templeAccess } from "@/lib/repos/temples";
import { formatDuration, formatMoney } from "@/lib/types";

const UNIVERSE_NAME = { venus: "Venus", hathor: "Hathor", ishtar: "Ishtar", aphrodite: "Aphrodite" } as const;

export async function generateMetadata({ params }: { params: Promise<{ alias: string }> }): Promise<Metadata> {
  const { alias } = await params;
  return { title: `@${decodeURIComponent(alias)}` };
}

export default async function ProfilePage({ params }: { params: Promise<{ alias: string }> }) {
  const viewer = await requireViewer();
  const { alias: raw } = await params;
  const alias = decodeURIComponent(raw).toLowerCase();
  if (!/^[a-z0-9_.]{3,24}$/.test(alias)) notFound();
  // Lo que desea quien mira solo depende de quien mira: se pide a la vez que el perfil, y así la tanda de
  // después cabe entera en las cinco conexiones del pool (con seis, la sexta esperaba otra ida y vuelta).
  const minePromise = viewer.role === "member" ? getChoices(viewer.id) : null;
  minePromise?.catch(() => undefined); // si el perfil no existe nadie la espera: que un fallo suyo no quede sin atender
  const profile = await getProfileByAlias(alias, viewer.id);
  if (!profile) notFound();

  const isSelf = profile.userId === viewer.id;
  const isPro = profile.role === "professional";
  // Un perfil privado de miembro solo muestra su tarjeta básica a terceros.
  const hidden = profile.isPrivate && !isSelf && viewer.role !== "admin" && !isPro;

  // Las 33 experiencias: lo que ella ofrece frente a lo que desea quien mira. Los deseos de un Amado solo se muestran a él mismo.
  const amadoLooking = isPro && viewer.role === "member" && !isSelf;
  // Todo lo que cuelga del perfil se pide a la vez: una sola espera en vez de dos seguidas.
  const [posts, services, theirs, mine, flame, reserved] = await Promise.all([
    hidden ? Promise.resolve([]) : getPostsByAuthor(viewer, profile.userId),
    !hidden && isPro ? getServices(profile.userId) : Promise.resolve([]),
    isPro || isSelf ? getChoices(profile.userId) : Promise.resolve([]),
    amadoLooking && minePromise ? minePromise : Promise.resolve([]),
    amadoLooking
      ? q1<{ matched: boolean; conversation_id: string | null }>(
          `SELECT f.matched_at IS NOT NULL AS matched, c.id AS conversation_id FROM flames f
             LEFT JOIN conversations c ON c.pro_id = f.pro_id AND c.member_id = f.member_id
            WHERE f.member_id = $1::uuid AND f.pro_id = $2::uuid`,
          [viewer.id, profile.userId],
        )
      : Promise.resolve(undefined),
    amadoLooking ? vaultVisibleTo(viewer.id, profile.userId) : Promise.resolve([]),
  ]);
  // Planes de placer: contenido y servicios a distancia que ofrece ella. Solo se piden con match, desde /planes.
  const plans = amadoLooking && !hidden ? await offersOf(viewer, profile.alias) : { offers: [], canOrder: false };
  // La casa que ella ha elegido enseñar. La red de Templos solo la ve quien puede verla (Amantes, Dirección y Amados desde Ultra).
  const houses = isPro && !hidden && (await templeAccess(viewer)).open ? await housesOnProfile(profile.userId) : [];
  const shared = affinity(mine, theirs).shared;
  const showAffinity = (isPro || isSelf) && !hidden && (theirs.length > 0 || isSelf);
  const tone = toneForRole(viewer.role);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="ld-plasma ld-glass overflow-hidden" data-quiet="true" style={{ ["--r" as string]: "2rem" }}>
        <JewelArt seed={`cover:${profile.alias}`} className="h-40 w-full sm:h-56" />
        <div className="relative px-4 pb-5 sm:px-8 sm:pb-6">
          {/* Móvil: la foto arriba y las tres cifras debajo, en tres columnas iguales. Desde `sm`, cifras a la derecha de la foto. */}
          <div className="-mt-12 grid gap-4 sm:flex sm:items-end sm:justify-between">
            <DiamondAvatar seed={profile.alias} name={profile.displayName} size={104} />
            <dl className="data grid grid-cols-3 gap-2 text-center text-sm sm:flex sm:gap-5 sm:pb-1">
              {[
                ["Publicaciones", profile.posts],
                ["Seguidores", profile.followers],
                ["Siguiendo", profile.following],
              ].map(([label, n]) => (
                <div key={label as string} className="min-w-0">
                  <dd className="text-xl font-semibold">{n}</dd>
                  <dt className="font-sans text-[0.68rem] text-[var(--ink-soft)] sm:text-xs">{label}</dt>
                </div>
              ))}
            </dl>
          </div>
          <h1 className="display mt-4 flex flex-wrap items-center gap-2 text-3xl max-[22.4rem]:text-[1.7rem] sm:text-5xl">
            <span className={shineClass(tone)}>{profile.displayName}</span>
            {tone === "amado" && <Polaris />}
            {profile.verified && <BadgeCheck className="h-6 w-6 flex-none text-[#c8a2ff]" aria-label="Perfil verificado" />}
          </h1>
          <p className="mt-1 text-[var(--ink-soft)] [overflow-wrap:anywhere]">
            @{profile.alias}
            {profile.city && ` · ${profile.city}`}
            {profile.universe && ` · Diosa: ${UNIVERSE_NAME[profile.universe]}`}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {profile.availableNow && (
              <span className="ld-chip" data-tone="live">
                <span className="ld-pulse" aria-hidden="true" /> Disponible ahora
              </span>
            )}
            {profile.languages.map((l) => (
              <span key={l} className="ld-chip">{l}</span>
            ))}
            {profile.tags.map((t) => (
              <span key={t} className="ld-chip" data-tone="ok">{t}</span>
            ))}
          </div>
          {profile.motto && (
            <p className="display-italic mt-4 max-w-2xl text-2xl leading-snug" data-profile-motto>
              «{profile.motto}»
            </p>
          )}
          {profile.bio && <p className="mt-3 max-w-2xl text-lg">{profile.bio}</p>}
          {!isSelf && (
            <div className="ld-actions mt-6">
              {amadoLooking && (
                <FlameButton alias={profile.alias} name={profile.displayName} state={flame ? (flame.matched ? "match" : "lit") : "none"} conversationId={flame?.conversation_id ?? null} />
              )}
              <ProfileActions
                alias={profile.alias}
                displayName={profile.displayName}
                isFollowing={profile.isFollowing}
                isSubscribed={profile.isSubscribed}
                canContact={isPro && viewer.role === "member"}
                services={services}
              />
            </div>
          )}
        </div>
      </div>

      {hidden ? (
        <p className="flex items-center justify-center gap-2 py-16 text-[var(--ink-soft)]">
          <Lock className="h-5 w-5" aria-hidden="true" /> Esta cuenta es privada.
        </p>
      ) : (
        <>
          <div className="ld-stack mt-8">
            {showAffinity && (
              <Fold
                open={amadoLooking && shared.length > 0}
                tone={shared.length ? "ferrari" : "lilac"}
                title="Las 33 experiencias de AFRODITAS"
                hint={
                  isSelf
                    ? isPro ? "Las que ofreces tú" : "Las que deseas tú"
                    : amadoLooking
                      ? shared.length ? "Están latiendo las que coincidís tú y ella" : "Las que ofrece ella. Aún no coincidís en ninguna"
                      : `Las que ofrece ${profile.displayName}`
                }
                value={
                  amadoLooking ? (
                    <span className={shared.length ? "ld-ember rounded-full px-2.5 py-1" : undefined}>
                      {shared.length}
                      {/* En móvil la cifra va sola para dejar sitio al título; el lector de pantalla la oye entera. */}
                      <span className="max-sm:sr-only"> en común</span>
                    </span>
                  ) : (
                    `${theirs.length}/${EXPERIENCE_COUNT}`
                  )
                }
              >
                {/* Qué es esta sección, en llano, antes de las gemas. */}
                <p className="max-w-[62ch] pb-4 text-[var(--ink-soft)]">
                  {isSelf ? (
                    <>
                      Cada gema es una de las 33 experiencias de AFRODITAS. Estas son las que {isPro ? "ofreces" : "deseas"} tú, tal como las
                      guardaste. Debajo las tienes con su nombre. Puedes cambiarlas cuando quieras.
                    </>
                  ) : amadoLooking ? (
                    <>
                      Cada gema es una de las 33 experiencias de AFRODITAS. <strong className="font-semibold text-[var(--ink)]">Las que laten en rojo</strong>{" "}
                      las deseas tú y las ofrece ella: ahí coincidís. Las lilas solo las ofrece ella. Las de borde rosa solo las deseas tú.
                      Debajo las tienes con su nombre. ¿Y ahora qué? Si te gusta lo que ves, pulsa «Encender llama», arriba. Si ella
                      corresponde, hay match y podéis escribiros.
                    </>
                  ) : (
                    <>
                      Cada gema es una de las 33 experiencias de AFRODITAS. Las lilas son las que ofrece {profile.displayName}. Debajo las
                      tienes con su nombre.
                    </>
                  )}
                </p>
                <div className="pb-5">
                  {isSelf ? (
                    <Constellation own={theirs} tone={tone} />
                  ) : (
                    // Comparación: solo un Amado tiene deseos que comparar. Para cualquier otra persona nada late.
                    <Constellation mine={amadoLooking ? mine : []} theirs={theirs} />
                  )}
                </div>
                <AffinityList
                  mine={amadoLooking ? mine : []}
                  theirs={theirs}
                  mineLabel="Solo tú"
                  theirsLabel={isSelf ? "Elegidas" : "Ella ofrece"}
                  view={isSelf ? "own" : amadoLooking ? "compare" : "theirs"}
                />
                {isSelf && (
                  <a href="/afinidades" className="ld-btn mt-5" data-size="sm">
                    Cambiar mis 33 experiencias
                  </a>
                )}
              </Fold>
            )}

            {reserved.length > 0 && (
              <Fold tone="ferrari" title="Reservado para ti" hint={`Fotos y vídeos que ${profile.displayName} te ha abierto solo a ti`} value={reserved.length}>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {reserved.map((r) => (
                    <li key={r.id} className="overflow-hidden rounded-2xl ring-1 ring-white/15">
                      <JewelArt seed={r.mediaSeed} className="aspect-[4/5] w-full" label={`${r.kind === "video" ? "Vídeo" : "Foto"} reservada: ${r.title}`} />
                      <div className="p-3">
                        <p className="text-sm font-semibold">{r.title}</p>
                        <p className="text-xs text-[var(--ink-soft)]">
                          {r.kind === "video" ? "Vídeo" : "Foto"} ·{" "}
                          {r.expiresAt ? `hasta el ${new Date(r.expiresAt).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}` : "sin fecha de fin"}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </Fold>
            )}

            {plans.offers.length > 0 && (
              <Fold tone="pink" title="Planes de placer" hint="Contenido y juegos a distancia, al precio que pone ella" value={plans.offers.length}>
                <ul className="grid gap-2.5" data-profile-plans>
                  {plans.offers.map((o) => (
                    <li key={o.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10">
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="font-semibold">{o.title}</span> <span className="text-sm text-[var(--ink-faint)]">· {o.kind.name}</span>
                      </span>
                      <span className="text-sm">
                        <span className="data font-semibold">{formatEuros(o.priceCents)}</span> <span className="text-[var(--ink-soft)]">+ IVA</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 max-w-[62ch] text-sm text-[var(--ink-faint)]">
                  {plans.canOrder ? "Se piden desde Planes de placer. Ninguno es una cita: verse no pasa por AFRODITAS." : "Para pedir uno hace falta match con ella. Ninguno es una cita: verse no pasa por AFRODITAS."}
                </p>
                {plans.canOrder && (
                  <p className="ld-actions mt-3">
                    <Link href="/planes" className="ld-btn" data-size="sm">
                      Ir a Planes de placer
                    </Link>
                  </p>
                )}
              </Fold>
            )}

            {services.length > 0 && (
              <Fold tone="pink" title="Carta de servicios" hint="Sus servicios, con el precio que pone ella. Los detalles los habláis vosotros" value={services.length}>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {services.map((s) => (
                    <DiamondCard key={s.id} as="li" className="p-4 sm:p-5" plasma="none">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="min-w-0 text-lg font-semibold">{s.name}</h3>
                        <p className="data flex-none text-lg font-semibold">{formatMoney(s.priceCents, s.currency)}</p>
                      </div>
                      <p className="eyebrow mt-1">{formatDuration(s.durationMin)}</p>
                      <p className="mt-2 text-sm text-[var(--ink-soft)]">{s.description}</p>
                    </DiamondCard>
                  ))}
                </ul>
              </Fold>
            )}

            {isPro && !hidden && profile.story && (
              <Fold tone="pink" title="Su historia" hint={`Contada por ${profile.displayName}`}>
                <div className="grid max-w-[66ch] gap-3 text-[var(--ink-soft)]" data-profile-story>
                  {profile.story.split(/\n{2,}/).map((para) => (
                    <p key={para.slice(0, 40)}>{para}</p>
                  ))}
                </div>
                {isSelf && (
                  <p className="mt-4">
                    <Link href="/studio/perfil" className="ld-btn" data-size="sm">
                      Editar mi perfil
                    </Link>
                  </p>
                )}
              </Fold>
            )}

            {houses.map((h) => (
              <Fold key={h.slug} tone="lilac" title={`Su casa: ${h.name}`} hint={`${h.city}${h.zone ? ` · ${h.zone}` : ""} · un Templo de la red`}>
                <div className="flex flex-wrap items-start gap-4" data-profile-house={h.slug}>
                  <TempleLogo slug={h.slug} name={h.name} hasLogo={h.hasLogo} size={64} />
                  <dl className="grid min-w-0 flex-1 basis-56 gap-2 text-sm">
                    {[
                      ["Dirección", h.address],
                      ["Teléfono", h.phone],
                      ["Web", h.website],
                      ["Horario", h.hours],
                    ]
                      .filter(([, value]) => value)
                      .map(([label, value]) => (
                        <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                          <dt className="text-[var(--ink-faint)]">{label}</dt>
                          <dd className="min-w-0 [overflow-wrap:anywhere]">{value}</dd>
                        </div>
                      ))}
                  </dl>
                </div>
                <p className="mt-4">
                  <Link href={`/templos/${h.slug}`} className="ld-btn" data-size="sm">
                    Ver el Templo
                  </Link>
                </p>
                <p className="mt-3 max-w-[66ch] text-xs text-[var(--ink-faint)]">
                  {profile.displayName} ha elegido enseñar aquí su casa. Los datos son del Templo, que responde de su local. Para hablar con ella, escríbele a ella.
                </p>
              </Fold>
            ))}
          </div>

          <section className="mt-10" aria-labelledby="galeria-h">
            <ShineTitle as="h2" id="galeria-h" tone={tone} className="text-3xl">
              Galería
            </ShineTitle>
            {posts.length > 0 && (
              <p className="mt-3 flex flex-wrap gap-2" data-collections>
                <span className="ld-chip" data-collection-count="abierto">
                  Abierta · {posts.filter((p) => p.rating === "abierto").length}
                </span>
                {(["sexual", "explicito"] as const).map((r) => {
                  const n = posts.filter((p) => p.rating === r).length;
                  return n > 0 ? (
                    <span key={r} className="ld-chip" data-tone="warn" data-collection-count={r}>
                      {r === "sexual" ? "Sexual" : "Explícita"} · {n} · suscriptores
                    </span>
                  ) : null;
                })}
              </p>
            )}
            {posts.length === 0 ? (
              <p className="py-10 text-center text-[var(--ink-soft)]">Aquí aparecen las fotos y publicaciones de este perfil. Todavía no hay ninguna.</p>
            ) : (
              <ul className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
                {posts.map((p) => (
                  <li key={p.id} className="relative aspect-[4/5] overflow-hidden rounded-2xl ring-1 ring-white/15">
                    {p.mediaUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- imagen de ejemplo servida desde /demo
                      <img src={p.mediaUrl} alt={p.caption.slice(0, 80) || "Publicación"} width={1080} height={1350} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    ) : (
                      <JewelArt
                        seed={p.mediaSeed}
                        className={`h-full w-full ${p.unlocked ? "" : "scale-110 blur-xl saturate-50"}`}
                        label={p.unlocked ? p.caption.slice(0, 80) || "Publicación" : "Publicación restringida"}
                      />
                    )}
                    {!p.unlocked && (
                      <span className="absolute inset-0 grid place-items-center bg-[#100710]/40" data-overlay>
                        {/* Candado arriba y rótulo debajo: en una miniatura de 76 px un chip en línea no cabe. */}
                        <span className="grid justify-items-center gap-1 text-[0.68rem] font-semibold sm:text-xs">
                          <Lock className="h-4 w-4" aria-hidden="true" />
                          {p.rating === "explicito" ? "Explícita" : p.rating === "sexual" ? "Sexual" : p.visibility === "followers" ? "Seguidores" : "Suscriptores"}
                        </span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
