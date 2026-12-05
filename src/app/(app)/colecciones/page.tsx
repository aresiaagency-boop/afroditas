import type { Metadata } from "next";
import Link from "next/link";
import { DiamondGallery, JewelArt } from "@/components/diamond";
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
      <h1 className="display text-5xl">
        Tus <span className="display-italic plasma-text">colecciones</span>
      </h1>
      {collections.length === 0 ? (
        <p className="py-16 text-center text-[var(--ink-soft)]">
          Aún no has guardado nada. Pulsa el marcador de cualquier publicación del <Link href="/feed" className="underline">feed</Link> para guardarla en Favoritos.
        </p>
      ) : (
        <>
          <ul className="no-scrollbar -mx-4 mt-6 flex gap-3 overflow-x-auto px-4 py-1">
            {collections.map((col) => (
              <li key={col.id} className="flex-none">
                <Link
                  href={`/colecciones?c=${col.id}`}
                  aria-current={col.id === active?.id ? "page" : undefined}
                  className={`block w-36 overflow-hidden rounded-3xl ring-1 ${col.id === active?.id ? "ring-2 ring-[#ff1493]" : "ring-white/15"}`}
                >
                  <JewelArt seed={col.cover_seed ?? `col:${col.id}`} className="aspect-square w-full" />
                  <span className="block p-3">
                    <span className="block font-semibold">{col.name}</span>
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
