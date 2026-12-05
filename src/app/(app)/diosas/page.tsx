import type { Metadata } from "next";
import Link from "next/link";
import { DiamondCard, Fold, JewelArt, ShineTitle, shineClass } from "@/components/diamond";
import { IshtarStar } from "@/components/shell/ishtar-star";
import { EXPERIENCE_CARDS, UNIVERSE_META, UNIVERSE_ORDER } from "@/lib/experiences/catalog";

export const metadata: Metadata = { title: "Las Diosas" };

/**
 * Las Diosas: las cuatro que agrupan las 33 experiencias (textos en `UNIVERSE_META`).
 * Cada espacio cuenta la historia en llano y separa lo documentado de la leyenda.
 */
export default function GoddessesPage() {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-6">
        <IshtarStar size={132} title="Estrella de Ishtar" />
        <div className="min-w-0">
          <p className="eyebrow">Las Diosas</p>
          <ShineTitle tone="diosa" className="mt-2 text-5xl sm:text-7xl">
            Las <span className="display-italic">Diosas</span>
          </ShineTitle>
        </div>
      </div>
      <p className="mt-5 max-w-2xl text-lg text-[var(--ink-soft)]">
        Las 33 experiencias de AFRODITAS se reparten entre cuatro diosas antiguas. Cada una tiene su carácter y su tipo de plan. Te contamos
        quién fue cada una, y separamos lo que está documentado de lo que es leyenda.
      </p>

      <div className="mt-10 grid items-start gap-5 md:grid-cols-2">
        {UNIVERSE_ORDER.map((key) => {
          const u = UNIVERSE_META[key];
          const cards = EXPERIENCE_CARDS.filter((x) => x.universe === key);
          return (
            <DiamondCard key={key} as="article" className="overflow-hidden" plasma={key === "ishtar" ? "live" : "quiet"} aria-labelledby={`diosa-${key}`}>
              <JewelArt seed={`universe-${key}`} className="h-44 w-full" />
              <div className="p-5 sm:p-6">
                <p className="eyebrow">
                  {u.origin} · {u.epithet}
                </p>
                <h2 id={`diosa-${key}`} className="display-italic mt-1 text-5xl">
                  <span className={shineClass("diosa")}>{u.name}</span>
                </h2>
                <p className="mt-4 text-[1.05rem] leading-relaxed">{u.tale}</p>
                <p className="display-italic mt-3 text-xl text-[var(--ink-soft)]">{u.hook}</p>

                <div className="mt-5 grid gap-2.5">
                  <Fold name={`diosa-${key}`} tone="lilac" title="Lo que está documentado" hint="Lo que cuentan las fuentes antiguas">
                    <p className="text-[var(--ink-soft)]">{u.documented}</p>
                  </Fold>
                  <Fold name={`diosa-${key}`} tone="pink" title="Lo que dice la leyenda" hint="Mito: se cuenta, no está probado">
                    <p className="text-[var(--ink-soft)]">{u.legend}</p>
                  </Fold>
                  <Fold name={`diosa-${key}`} tone="pink" title="Sus experiencias" hint={u.mood} value={cards.length}>
                    <ul className="flex flex-wrap gap-2">
                      {cards.map((x) => (
                        <li key={x.id} className="ld-chip">
                          {x.name}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-sm text-[var(--ink-soft)]">
                      Para elegirlas, ve a <Link href="/afinidades" className="underline underline-offset-4">Las 33 experiencias</Link>.
                    </p>
                  </Fold>
                </div>

                <Link href={`/explorar?u=${key}`} className="ld-btn ld-plasma mt-5" data-size="sm" data-quiet="true">
                  <span className="relative">Ver Amantes de {u.name}</span>
                </Link>
              </div>
            </DiamondCard>
          );
        })}
      </div>
    </div>
  );
}
