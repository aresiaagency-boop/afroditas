import { BadgeCheck, Lock } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DiamondAvatar, DiamondCard, JewelArt } from "@/components/diamond";
import { ProfileActions } from "@/components/social/profile-actions";
import { requireViewer } from "@/lib/auth/session";
import { getPostsByAuthor, getProfileByAlias, getServices } from "@/lib/repos/social";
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
  const profile = await getProfileByAlias(alias, viewer.id);
  if (!profile) notFound();

  const isSelf = profile.userId === viewer.id;
  const isPro = profile.role === "professional";
  // Un perfil privado de miembro solo muestra su tarjeta básica a terceros.
  const hidden = profile.isPrivate && !isSelf && viewer.role !== "admin" && !isPro;
  const [posts, services] = hidden ? [[], []] : await Promise.all([getPostsByAuthor(viewer, profile.userId), isPro ? getServices(profile.userId) : Promise.resolve([])]);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="ld-plasma ld-glass overflow-hidden" data-quiet="true" style={{ ["--r" as string]: "2rem" }}>
        <JewelArt seed={`cover:${profile.alias}`} className="h-40 w-full sm:h-56" />
        <div className="relative px-5 pb-6 sm:px-8">
          <div className="-mt-12 flex items-end justify-between gap-4">
            <DiamondAvatar seed={profile.alias} name={profile.displayName} size={104} />
            <dl className="data flex gap-5 pb-1 text-center text-sm">
              {[
                ["Publicaciones", profile.posts],
                ["Seguidores", profile.followers],
                ["Siguiendo", profile.following],
              ].map(([label, n]) => (
                <div key={label as string}>
                  <dd className="text-xl font-semibold">{n}</dd>
                  <dt className="font-sans text-xs text-[var(--ink-soft)]">{label}</dt>
                </div>
              ))}
            </dl>
          </div>
          <h1 className="display mt-4 flex items-center gap-2 text-4xl sm:text-5xl">
            {profile.displayName}
            {profile.verified && <BadgeCheck className="h-6 w-6 text-[#c8a2ff]" aria-label="Perfil verificado" />}
          </h1>
          <p className="mt-1 text-[var(--ink-soft)]">
            @{profile.alias}
            {profile.city && ` · ${profile.city}`}
            {profile.universe && ` · Universo ${UNIVERSE_NAME[profile.universe]}`}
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
          {profile.bio && <p className="mt-4 max-w-2xl text-lg">{profile.bio}</p>}
          {!isSelf && (
            <div className="mt-6">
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
          {services.length > 0 && (
            <section className="mt-10" aria-labelledby="carta-h">
              <h2 id="carta-h" className="display text-3xl">
                Carta de <span className="display-italic">servicios</span>
              </h2>
              <p className="mt-1 text-sm text-[var(--ink-soft)]">Publicada por {profile.displayName}. Las condiciones se acuerdan directamente con ella.</p>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {services.map((s) => (
                  <DiamondCard key={s.id} as="li" className="p-5">
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-lg font-semibold">{s.name}</h3>
                      <p className="data text-lg font-semibold">{formatMoney(s.priceCents, s.currency)}</p>
                    </div>
                    <p className="eyebrow mt-1">{formatDuration(s.durationMin)}</p>
                    <p className="mt-2 text-sm text-[var(--ink-soft)]">{s.description}</p>
                  </DiamondCard>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-10" aria-labelledby="galeria-h">
            <h2 id="galeria-h" className="display text-3xl">
              Galería
            </h2>
            {posts.length === 0 ? (
              <p className="py-10 text-center text-[var(--ink-soft)]">Aún no hay publicaciones en esta galería.</p>
            ) : (
              <ul className="mt-5 grid grid-cols-3 gap-1.5 sm:gap-2.5">
                {posts.map((p) => (
                  <li key={p.id} className="relative aspect-[4/5] overflow-hidden rounded-2xl ring-1 ring-white/15">
                    <JewelArt
                      seed={p.mediaSeed}
                      className={`h-full w-full ${p.unlocked ? "" : "scale-110 blur-xl saturate-50"}`}
                      label={p.unlocked ? p.caption.slice(0, 80) || "Publicación" : "Publicación restringida"}
                    />
                    {!p.unlocked && (
                      <span className="absolute inset-0 grid place-items-center bg-[#100710]/40">
                        <span className="ld-chip">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          {p.visibility === "followers" ? "Seguidores" : "Suscriptores"}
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
