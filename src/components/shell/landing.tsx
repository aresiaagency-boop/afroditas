import { LiquidDiamondLink } from "@/components/diamond";
import { AgeGate } from "./age-gate";
import { GoddessHero } from "./goddess-hero";
import { LandingSections } from "./landing-sections";
import { Wordmark } from "./wordmark";

/**
 * La portada. `viewer` dice si quien mira tiene sesión (cambia dos rótulos y su destino).
 *
 * La sirven dos rutas con el mismo contenido: `/` es estática y va a quien llega sin sesión, que es casi
 * todo el mundo; `/portada` es dinámica y recibe, por una reescritura de `next.config.ts`, a quien trae
 * cookie de sesión. La puerta de edad no necesita al servidor en ninguna de las dos (ver `AgeGate`).
 */
export function Landing({ viewer }: { viewer: boolean }) {
  return (
    <>
      <AgeGate />
      <header className="ld-gutter mx-auto flex max-w-6xl items-center justify-between py-5">
        <Wordmark />
        <LiquidDiamondLink href={viewer ? "/feed" : "/entrar"} size="sm">
          {viewer ? "Ir al feed" : "Entrar"}
        </LiquidDiamondLink>
      </header>

      <main id="contenido" className="pb-24">
        {/* Tesis: la estrella de Ishtar se hace diosa. Chispas de plasma la forman, la deshacen y la vuelven a formar. */}
        <GoddessHero>
          <p className="eyebrow leading-relaxed">
            Ishtar · El deseo intenso
            <br />
            Red social · solo adultos
          </p>
          <h1 className="display mt-5 text-[clamp(3.1rem,8.4vw,5.8rem)]">
            El deseo
            <br />
            tiene <span className="display-italic plasma-text">perfil</span>.
          </h1>
          <p className="display-italic mt-5 text-[clamp(1.6rem,3.6vw,2.3rem)] leading-tight">
            <span className="shine shine-diosa">Tus fantasías, en manos de diosas.</span>
          </p>
          <p className="mt-5 text-lg text-[var(--ink-soft)]">
            Las diosas de AFRODITAS dan vida a lo que imaginas. Ellas eligen qué experiencias ofrecen; tú eliges cuáles deseas.
            Donde coincidís, late en rojo y empieza la conversación.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <LiquidDiamondLink href={viewer ? "/feed" : "/entrar"} variant="diamond">
              {viewer ? "Abrir el feed" : "Crear cuenta o entrar"}
            </LiquidDiamondLink>
            <LiquidDiamondLink href="#amantes" variant="rose">
              Soy Amante
            </LiquidDiamondLink>
          </div>
        </GoddessHero>

        {/* De aquí hacia abajo: «Para el Amado», Panel de control de Diosas, Las Diosas, aviso de seguridad y pie. */}
        <div className="ld-gutter mx-auto max-w-6xl pt-12">
          <LandingSections />
        </div>
      </main>
    </>
  );
}
