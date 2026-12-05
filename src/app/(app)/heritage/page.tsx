import type { Metadata } from "next";
import Link from "next/link";
import { DiamondCard, JewelArt } from "@/components/diamond";
import { IshtarStar } from "@/components/shell/ishtar-star";

export const metadata: Metadata = { title: "Heritage" };

/**
 * Heritage Engine. Cada universo separa lo que cuentan las fuentes históricas
 * de la reinterpretación contemporánea que hace AFRODITAS.
 */
const UNIVERSES = [
  {
    key: "ishtar",
    name: "Ishtar",
    place: "Babilonia",
    motto: "El deseo intenso",
    history:
      "Diosa mesopotámica del amor y de la guerra, heredera de la Inanna sumeria y asociada al planeta Venus. Su emblema es la estrella de ocho puntas. La Puerta de Ishtar de Babilonia se levantó bajo Nabucodonosor II hacia el 575 a. C.",
    today: "En AFRODITAS es el universo de la fantasía, el juego de rol y el poder, siempre con límites pactados. Su estrella es el emblema de la casa.",
  },
  {
    key: "aphrodite",
    name: "Aphrodite",
    place: "Grecia",
    motto: "El deseo abierto",
    history:
      "Diosa griega del amor y la belleza. Hesíodo, en la Teogonía, la hace nacer de la espuma del mar; su gran santuario estuvo en Pafos, Chipre. La Afrodita de Cnido de Praxíteles (siglo IV a. C.) fue un hito del desnudo femenino en la escultura griega.",
    today: "Aquí reúne la experiencia de pareja: salir, conversar, bailar y quedarse hasta tarde.",
  },
  {
    key: "venus",
    name: "Venus",
    place: "Roma",
    motto: "La elegancia",
    history:
      "Diosa romana del amor, la belleza y la fecundidad. Como Venus Genetrix se la consideró antepasada del pueblo romano a través de Eneas; Julio César le dedicó un templo en su foro en el 46 a. C.",
    today: "Es el universo de la compañía de salón: cenas, eventos y viajes.",
  },
  {
    key: "hathor",
    name: "Hathor",
    place: "Egipto",
    motto: "El ritual",
    history:
      "Diosa egipcia del amor, la música, la danza y la alegría, representada con cuernos de vaca y disco solar. Sus objetos rituales fueron el sistro y el espejo; su templo mejor conservado está en Dendera.",
    today: "Inspira los rituales de masaje, aceite, música y espejo.",
  },
] as const;

export default function HeritagePage() {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-6">
        <IshtarStar size={132} title="Estrella de Ishtar" />
        <div>
          <p className="eyebrow">Heritage</p>
          <h1 className="display mt-2 text-5xl sm:text-7xl">
            Cuatro <span className="display-italic plasma-text">diosas</span>
          </h1>
        </div>
      </div>
      <p className="mt-5 max-w-2xl text-lg text-[var(--ink-soft)]">
        Cada perfil elige un universo. En cada uno distinguimos lo que dicen las fuentes antiguas de lo que AFRODITAS hace hoy con ese nombre.
      </p>

      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {UNIVERSES.map((u) => (
          <DiamondCard key={u.key} as="article" className="overflow-hidden" plasma={u.key === "ishtar" ? "live" : "quiet"}>
            <JewelArt seed={`universe-${u.key}`} className="h-44 w-full" />
            <div className="p-6">
              <p className="eyebrow">
                {u.place} · {u.motto}
              </p>
              <h2 className="display-italic mt-1 text-5xl">{u.name}</h2>
              <h3 className="eyebrow mt-5">Lo que cuenta la historia</h3>
              <p className="mt-1.5 text-[var(--ink-soft)]">{u.history}</p>
              <h3 className="eyebrow mt-5">Reinterpretación de AFRODITAS</h3>
              <p className="mt-1.5">{u.today}</p>
              <Link href={`/explorar?u=${u.key}`} className="ld-btn ld-plasma mt-5" data-size="sm" data-quiet="true">
                <span className="relative">Ver perfiles de {u.name}</span>
              </Link>
            </div>
          </DiamondCard>
        ))}
      </div>
    </div>
  );
}
