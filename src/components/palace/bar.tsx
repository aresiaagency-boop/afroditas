import Link from "next/link";
import { leavePalace } from "@/app/palace-actions";
import { SimBadge } from "@/components/diamond";
import { IshtarStar } from "@/components/shell/ishtar-star";
import { isSimulation } from "@/lib/env";

/** Cabecera del palacio: la marca de la sección y la salida. Nada más. */
export function PalaceBar() {
  return (
    <header className="pal-bar">
      <div className="ld-topbar-in mx-auto max-w-3xl">
        <Link href="/portal-rojo" className="inline-flex min-h-[var(--ctl)] min-w-0 items-center gap-2.5" aria-label="El Portal Rojo, inicio del palacio">
          <IshtarStar size={30} className="flex-none" />
          <span className="display text-lg leading-none">
            <span className="shine shine-fuego">El Portal Rojo</span>
          </span>
        </Link>
        <div className="flex flex-none items-center gap-2">
          {isSimulation && (
            <span className="hidden sm:contents">
              <SimBadge>Demo</SimBadge>
            </span>
          )}
          <form action={leavePalace}>
            <button type="submit" className="ld-btn" data-variant="ghost" data-size="sm">
              <span className="sm:hidden">Salir</span>
              <span className="hidden sm:inline">Salir del palacio</span>
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
