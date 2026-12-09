import type { Metadata } from "next";
import Link from "next/link";
import { AdCard } from "@/components/ads/ad-card";
import { HouseInvite } from "@/components/ads/house-invite";
import { DiamondAvatar } from "@/components/diamond";
import { Composer } from "@/components/social/composer";
import { FeedList, type FeedInsert } from "@/components/social/feed-list";
import { can } from "@/lib/auth/rbac";
import { requireViewer } from "@/lib/auth/session";
import { ladderFor } from "@/lib/billing/ladder";
import { serveAd } from "@/lib/repos/ads";
import { getMembership } from "@/lib/repos/billing";
import { getFeed, getStories, searchProfessionals } from "@/lib/repos/social";
import { requestNow } from "@/lib/now";

export const metadata: Metadata = { title: "Inicio" };

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ denegado?: string }> }) {
  const viewer = await requireViewer();
  const { denegado } = await searchParams;
  const [page, stories, available] = await Promise.all([
    getFeed(viewer),
    getStories(viewer.id),
    searchProfessionals(viewer.id, { availableNow: true }),
  ]);

  // Lo que la casa intercala para un Amado: su escalera (El Portal Rojo primero) y, solo en modo gratis, un anuncio.
  const inserts: FeedInsert[] = [];
  if (viewer.role === "member") {
    const membership = await getMembership(viewer.id);
    const plan = membership?.active ? membership.plan : null;
    const ladder = ladderFor(plan);
    if (ladder) inserts.push({ key: "escalera", after: plan ? 2 : 0, node: <HouseInvite ladder={ladder} variant={plan ? "line" : "full"} /> });
    const ad = plan ? null : await serveAd(viewer, "feed");
    if (ad) inserts.push({ key: `anuncio-${ad.id}`, after: 3, node: <AdCard ad={ad} /> });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,34rem)_1fr] lg:justify-center">
      <div className="grid min-w-0 gap-6">
        <h1 className="sr-only">Inicio</h1>
        {denegado && (
          <p role="alert" className="ld-chip" data-wrap data-tone="warn">
            Tu cuenta no tiene acceso a esa sección.
          </p>
        )}

        {stories.length > 0 && (
          <section aria-label="Historias">
            <ul className="ld-strip !gap-4" data-scroll-strip>
              {stories.map((s) => (
                <li key={s.id} className="flex-none text-center">
                  <Link href={`/perfil/${s.alias}`} className="grid justify-items-center gap-1.5">
                    <DiamondAvatar seed={s.alias} name={s.display_name} size={68} />
                    <span className="max-w-[4.5rem] truncate text-xs text-[var(--ink-soft)]">{s.display_name.split(" ")[0]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {can(viewer.role, "post.create") && <Composer ageVerified={viewer.ageVerified} />}
        {/* La clave fuerza el remontaje cuando llega una publicación nueva tras revalidar. */}
        <FeedList key={page.posts[0]?.id ?? "vacio"} initial={page} now={requestNow()} inserts={inserts} />
      </div>

      <aside className="hidden lg:block" aria-labelledby="disp-h">
        <div className="sticky top-20">
          <h2 id="disp-h" className="eyebrow flex items-center gap-2">
            <span className="ld-pulse" aria-hidden="true" /> Disponibles ahora
          </h2>
          <ul className="mt-4 grid gap-3">
            {available.slice(0, 6).map((p) => (
              <li key={p.alias}>
                <Link href={`/perfil/${p.alias}`} className="flex items-center gap-3 rounded-2xl p-2 hover:bg-white/5">
                  <DiamondAvatar seed={p.alias} name={p.displayName} size={44} ring="none" />
                  <span>
                    <span className="block font-semibold leading-tight">{p.displayName}</span>
                    <span className="block text-sm text-[var(--ink-soft)]">{p.city}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/explorar?ahora=1" className="ld-btn mt-4" data-variant="ghost" data-size="sm">
            Ver todas
          </Link>
          <Link href="/fantasias" className="ld-btn mt-2" data-variant="ghost" data-size="sm">
            El muro de fantasías
          </Link>
        </div>
      </aside>
    </div>
  );
}
