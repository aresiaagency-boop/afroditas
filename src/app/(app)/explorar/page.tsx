import { BadgeCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdCard } from "@/components/ads/ad-card";
import { DiamondAvatar, JewelArt, LiquidSearch, ShineTitle } from "@/components/diamond";
import { requireViewer } from "@/lib/auth/session";
import { serveAd } from "@/lib/repos/ads";
import { searchProfessionals } from "@/lib/repos/social";
import { formatMoney } from "@/lib/types";

export const metadata: Metadata = { title: "Explorar" };

const UNIVERSES = [
  ["venus", "Venus"],
  ["hathor", "Hathor"],
  ["ishtar", "Ishtar"],
  ["aphrodite", "Aphrodite"],
] as const;

export default async function ExplorePage({ searchParams }: { searchParams: Promise<{ q?: string; u?: string; ahora?: string }> }) {
  const viewer = await requireViewer();
  const sp = await searchParams;
  const universe = UNIVERSES.some(([k]) => k === sp.u) ? sp.u : undefined;
  const now = sp.ahora === "1";
  const results = await searchProfessionals(viewer.id, { q: sp.q, universe, availableNow: now });
  // Solo en modo gratis: un anuncio bajo los resultados. `serveAd` devuelve `null` para cualquier otra cuenta.
  const ad = await serveAd(viewer, "explorar");

  const build = (u: string | undefined, ahora: boolean) => {
    const p = new URLSearchParams();
    if (sp.q) p.set("q", sp.q);
    if (u) p.set("u", u);
    if (ahora) p.set("ahora", "1");
    const s = p.toString();
    return s ? `/explorar?${s}` : "/explorar";
  };

  return (
    <div>
      <ShineTitle tone="amado" className="text-5xl sm:text-6xl">
        Explorar <span className="display-italic">perfiles</span>
      </ShineTitle>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">
        Aquí están las Amantes. Busca por alias, ciudad o etiqueta, o filtra por diosa. Entra en un perfil para ver qué ofrece.
      </p>
      <div className="mt-6 max-w-2xl">
        <LiquidSearch action="/explorar" defaultValue={sp.q} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2 max-sm:*:grow" role="group" aria-label="Filtros">
        <Link href={build(universe, !now)} className="ld-chip" data-tone={now ? "live" : undefined} aria-current={now ? "true" : undefined}>
          <span className="ld-pulse" aria-hidden="true" /> Disponible ahora
        </Link>
        {UNIVERSES.map(([k, label]) => (
          <Link key={k} href={build(universe === k ? undefined : k, now)} className="ld-chip" data-tone={universe === k ? "ok" : undefined} aria-current={universe === k ? "true" : undefined}>
            {label}
          </Link>
        ))}
      </div>

      <p className="mt-6 text-sm text-[var(--ink-soft)]" aria-live="polite">
        {results.length === 1 ? "1 perfil" : `${results.length} perfiles`}
        {sp.q ? ` para «${sp.q}»` : ""}
      </p>

      {results.length === 0 ? (
        <p className="py-16 text-center text-[var(--ink-soft)]">No hay ningún perfil con esa búsqueda. Prueba con otra ciudad o quita algún filtro.</p>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {results.map((p) => (
            <li key={p.alias}>
              <Link href={`/perfil/${p.alias}`} className="ld-card ld-glass ld-plasma group block h-full overflow-hidden" data-quiet="true">
                <span className="relative block">
                  <JewelArt seed={`cover:${p.alias}`} className="aspect-[4/5] w-full transition-transform duration-700 ease-[var(--ease-liquid)] group-hover:scale-105" />
                  {p.availableNow && (
                    <span className="ld-chip absolute left-3 top-3" data-tone="live" data-overlay>
                      <span className="ld-pulse" aria-hidden="true" /> Ahora
                    </span>
                  )}
                  <span className="absolute inset-x-0 bottom-0 flex items-end gap-3 bg-gradient-to-t from-[#100710] to-transparent p-4 pt-12" data-overlay>
                    <DiamondAvatar seed={p.alias} name={p.displayName} size={46} />
                    <span className="min-w-0">
                      <span className="display flex items-center gap-1.5 text-xl leading-tight">
                        <span className="min-w-0">{p.displayName}</span>
                        {p.verified && <BadgeCheck className="h-4 w-4 flex-none text-[#c8a2ff]" aria-label="Verificada" />}
                      </span>
                      <span className="block text-sm text-[var(--ink-soft)]">{p.city}</span>
                    </span>
                  </span>
                </span>
                <span className="relative block p-4">
                  <span className="flex flex-wrap gap-1.5">
                    {p.tags.slice(0, 3).map((t) => (
                      <span key={t} className="ld-chip">{t}</span>
                    ))}
                  </span>
                  {p.fromCents !== null && (
                    <span className="mt-3 block text-sm text-[var(--ink-soft)]">
                      Desde <span className="data font-semibold text-[var(--ink)]">{formatMoney(p.fromCents)}</span>
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {ad && (
        <div className="mt-8 max-w-xl">
          <AdCard ad={ad} />
        </div>
      )}
    </div>
  );
}
