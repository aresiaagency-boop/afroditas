"use client";

import { useState, useTransition } from "react";
import { LiquidDiamondButton } from "@/components/diamond";
import type { FeedPage, FeedPost } from "@/lib/types";
import { PostCard } from "./post-card";

export function FeedList({ initial, now }: { initial: FeedPage; now: number }) {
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
    return <p className="py-16 text-center text-[var(--ink-soft)]">Tu feed está vacío. Ve a Explorar y sigue a alguien para empezar.</p>;
  }

  return (
    <div className="grid gap-6">
      {posts.map((p) => (
        <PostCard key={p.id} post={p} now={now} />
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
