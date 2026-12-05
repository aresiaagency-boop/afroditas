import Link from "next/link";
import { IshtarStar } from "./ishtar-star";

export function Wordmark({ href = "/", size = "md", tagline = false }: { href?: string; size?: "md" | "lg"; tagline?: boolean }) {
  return (
    <Link href={href} className="inline-flex flex-none items-center gap-2.5" aria-label="AFRODITAS, inicio">
      <IshtarStar size={size === "lg" ? 52 : 34} />
      <span className="grid">
        <span className={`display tracking-[0.14em] sm:tracking-[0.2em] ${size === "lg" ? "text-2xl" : "text-lg"} leading-none`}>AFRODITAS</span>
        {tagline && <span className="eyebrow mt-1.5 !text-[0.6rem]">Ishtar · El deseo intenso</span>}
      </span>
    </Link>
  );
}
