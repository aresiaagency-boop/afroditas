import { cookies } from "next/headers";
import { LiquidDiamondLink } from "@/components/diamond";
import { AgeGate } from "@/components/shell/age-gate";
import { GoddessHero } from "@/components/shell/goddess-hero";
import { LandingSections } from "@/components/shell/landing-sections";
import { Wordmark } from "@/components/shell/wordmark";
import { ADULT_COOKIE, getViewer } from "@/lib/auth/session";

export default async function Landing() {
  const jar = await cookies();
  const adult = jar.get(ADULT_COOKIE)?.value === "1";
  const viewer = await getViewer();

  return (
    <>
      <AgeGate open={!adult} />
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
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
          <h1 className="display mt-5 text-[clamp(3.1rem,8.4vw,6.6rem)]">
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
        <div className="mx-auto max-w-6xl px-5 pt-12">
          <LandingSections />
        </div>
      </main>
    </>
  );
}
