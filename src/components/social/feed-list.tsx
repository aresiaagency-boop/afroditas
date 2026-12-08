"use client";

import { Fragment, useState, useTransition, type ReactNode } from "react";
import { LiquidDiamondButton } from "@/components/diamond";
import type { FeedPage, FeedPost } from "@/lib/types";
import { PostCard } from "./post-card";

/** Algo que la página intercala entre publicaciones (la invitación de la casa, un anuncio): va detrás de la publicación número `after`. */
export type FeedInsert = { key: string; after: number; node: ReactNode };

export function FeedList({ initial, now, inserts = [] }: { initial: FeedPage; now: number; inserts?: FeedInsert[] }) {
  const [posts, setPosts] = useState<FeedPost[]>(initial.posts);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const more = () =>
    start(async () => {
      setError(null);
      try {
        const res = await fetch(`/api/feed?cursor=${encodeURIComponent(cursor ?? "")}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const page = (await res.json()) as FeedPage;
        setPosts((p) => [...p, ...page.posts.filter((n) => !p.some((o) => o.id === n.id))]);
        setCursor(page.nextCursor);
      } catch {
        setError("No se pudieron cargar más publicaciones. Comprueba tu conexión y vuelve a intentarlo.");
      }
    });

  if (posts.length === 0) {
    return (
      <div className="grid gap-6">
        <p className="py-10 text-center text-[var(--ink-soft)]">Tu feed está vacío. Ve a Explorar y sigue a alguien para empezar.</p>
        {inserts.map((x) => (
          <Fragment key={x.key}>{x.node}</Fragment>
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      {posts.map((p, i) => (
        <Fragment key={p.id}>
          <PostCard post={p} now={now} />
          {inserts
            .filter((x) => Math.min(x.after, posts.length - 1) === i)
            .map((x) => (
              <Fragment key={x.key}>{x.node}</Fragment>
            ))}
        </Fragment>
      ))}
      {error && <p role="alert" className="text-center text-sm text-[#ff9ad1]">{error}</p>}
      {cursor ? (
        <LiquidDiamondButton onClick={more} disabled={pending} className="mx-auto">
          {pending ? "Cargando…" : "Cargar más"}
        </LiquidDiamondButton>
      ) : (
        <p className="py-4 text-center text-sm text-[var(--ink-faint)]">Has llegado al final.</p>
      )}
    </div>
  );
}
