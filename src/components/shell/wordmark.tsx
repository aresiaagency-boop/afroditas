import Link from "next/link";
import { IshtarStar } from "./ishtar-star";

/**
 * `note`: rótulo corto bajo la marca en pantallas estrechas (por ejemplo «Demo»), donde un chip al lado no cabe.
 * A partir de `sm` no se pinta: ahí el chip va en la cabecera.
 */
export function Wordmark({ href = "/", size = "md", tagline = false, note }: { href?: string; size?: "md" | "lg"; tagline?: boolean; note?: string }) {
  return (
    <Link href={href} className="ld-wordmark inline-flex min-h-[var(--ctl)] min-w-0 flex-none items-center gap-2.5" aria-label="AFRODITAS, inicio">
      <IshtarStar size={size === "lg" ? 52 : 34} className="flex-none" />
      <span className="grid min-w-0">
        {/* Por debajo de 360 px la marca se recoge un punto: deja sitio a la campana y a la cuenta sin montarse en ellas. */}
        <span className={`display tracking-[0.14em] sm:tracking-[0.2em] ${size === "lg" ? "text-2xl" : "text-lg max-[22.4rem]:text-base max-[22.4rem]:tracking-[0.08em]"} leading-none`}>AFRODITAS</span>
        {tagline && <span className="eyebrow mt-1.5 !text-[0.6rem]">Ishtar · El deseo intenso</span>}
        {note && (
          <span className="ld-wordmark-note sm:hidden" title="Dato de demostración: no procede de un servicio real">
            {note}
          </span>
        )}
      </span>
    </Link>
  );
}
