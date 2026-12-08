import Link from "next/link";
import { adReasonText } from "@/lib/ads/catalog";
import type { ServedAd } from "@/lib/repos/ads";

/**
 * Un anuncio en el modo gratis. Siempre dice «Publicidad», quién lo paga y por qué lo ves, y cómo dejar de verla.
 * No lleva latido ni rojo: no es una coincidencia ni una llamada de la casa.
 */
export function AdCard({ ad }: { ad: ServedAd }) {
  return (
    <aside className="rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10" aria-label={`Publicidad de ${ad.advertiser}`} data-ad={ad.id} data-ad-reason={ad.reason}>
      <p className="eyebrow">
        Publicidad · <span className="normal-case tracking-normal">{ad.advertiser}</span>
      </p>
      <p className="display mt-2 text-2xl leading-tight [overflow-wrap:anywhere]">{ad.headline}</p>
      <p className="mt-2 text-[var(--ink-soft)] [overflow-wrap:anywhere]">{ad.body}</p>
      <p className="mt-4">
        <a href={`/api/ads/${ad.id}/go`} className="ld-btn" data-size="sm" target="_blank" rel="sponsored nofollow noopener noreferrer" referrerPolicy="no-referrer">
          {ad.cta}
        </a>
      </p>
      <details className="mt-4 text-sm text-[var(--ink-soft)]" data-ad-why>
        <summary className="flex min-h-[var(--ctl)] cursor-pointer items-center text-[var(--ink-faint)]">Por qué ves esto</summary>
        <div className="grid gap-2 pb-1">
          <p>{adReasonText(ad.reason, ad.category, ad.placement)}</p>
          <p>Para elegir anuncios nunca se usan tus 33 experiencias, tus llamas, tus mensajes ni a quién sigues. La empresa no recibe ningún dato tuyo.</p>
          <p>Con cualquier paquete desaparece la publicidad.</p>
          <p className="ld-actions">
            <Link href="/membresias" className="ld-btn" data-size="sm">
              Quitar la publicidad
            </Link>
            <Link href="/ajustes#publicidad" className="ld-btn" data-variant="ghost" data-size="sm">
              Mis intereses
            </Link>
          </p>
        </div>
      </details>
    </aside>
  );
}
