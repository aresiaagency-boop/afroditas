import type { Metadata } from "next";
import Link from "next/link";
import { DiamondAvatar } from "@/components/diamond";
import { Composer } from "@/components/social/composer";
import { FeedList } from "@/components/social/feed-list";
import { can } from "@/lib/auth/rbac";
import { requireViewer } from "@/lib/auth/session";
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

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,34rem)_1fr] lg:justify-center">
      <div className="grid min-w-0 gap-6">
        <h1 className="sr-only">Inicio</h1>
        {denegado && (
          <p role="alert" className="ld-chip !whitespace-normal !rounded-2xl !px-4 !py-3" data-tone="warn">
            Tu cuenta no tiene acceso a esa sección.
          </p>
        )}

        {stories.length > 0 && (
          <section aria-label="Historias">
            <ul className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 py-1">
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
        <FeedList key={page.posts[0]?.id ?? "vacio"} initial={page} now={requestNow()} />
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
        </div>
      </aside>
    </div>
  );
}
