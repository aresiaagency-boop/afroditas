import type { Metadata } from "next";
import Link from "next/link";
import { DiamondGallery, JewelArt, ShineTitle } from "@/components/diamond";
import { requireViewer } from "@/lib/auth/session";
import { getCollections, getSavedPosts } from "@/lib/repos/social";

export const metadata: Metadata = { title: "Guardado" };

export default async function CollectionsPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const viewer = await requireViewer();
  const { c } = await searchParams;
  const collections = await getCollections(viewer.id);
  const active = collections.find((x) => x.id === c) ?? collections[0];
  const posts = active ? await getSavedPosts(viewer, active.id) : [];

  return (
    <div>
      <ShineTitle tone="amado" className="text-5xl">
        Tus <span className="display-italic">colecciones</span>
      </ShineTitle>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">Lo que guardas para volver a verlo. Solo lo ves tú.</p>
      {collections.length === 0 ? (
        <p className="py-16 text-center text-[var(--ink-soft)]">
          Aún no has guardado nada. En <Link href="/feed" className="underline">Inicio</Link>, pulsa el marcador de una publicación y se guardará aquí, en Favoritos.
        </p>
      ) : (
        <>
          <ul className="ld-strip mt-6 !gap-3" data-scroll-strip>
            {/* Dos colecciones caben justas entre los márgenes; a partir de la tercera, la tira se desliza. */}
            {collections.map((col) => (
              <li key={col.id} className="w-[calc((100%-0.75rem)/2)] flex-none sm:w-36">
                <Link
                  href={`/colecciones?c=${col.id}`}
                  aria-current={col.id === active?.id ? "page" : undefined}
                  className={`block overflow-hidden rounded-3xl ring-1 ${col.id === active?.id ? "ring-2 ring-[#ff1493]" : "ring-white/15"}`}
                >
                  <JewelArt seed={col.cover_seed ?? `col:${col.id}`} className="aspect-square w-full" />
                  <span className="block p-3">
                    <span className="block font-semibold [overflow-wrap:anywhere]">{col.name}</span>
                    <span className="data block text-xs text-[var(--ink-soft)]">{col.items} guardadas</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-8">
            <DiamondGallery
              items={posts.map((p) => ({
                id: p.id,
                seed: p.mediaSeed,
                label: `Publicación de ${p.author.displayName}`,
                href: `/perfil/${p.author.alias}`,
                badge: p.author.displayName,
              }))}
            />
          </div>
        </>
      )}
    </div>
  );
}
