import { cookies } from "next/headers";
import { DiamondAvatar, DiamondCard, JewelArt, LiquidDiamondLink } from "@/components/diamond";
import { AgeGate } from "@/components/shell/age-gate";
import { IshtarStar } from "@/components/shell/ishtar-star";
import { Wordmark } from "@/components/shell/wordmark";
import { AGENT_LIST } from "@/lib/agents/catalog";
import { EXPERIENCE_CARDS } from "@/lib/experiences/catalog";
import { ADULT_COOKIE, getViewer } from "@/lib/auth/session";
import { isSimulation } from "@/lib/env";

const UNIVERSES = [
  { key: "venus", name: "Venus", origin: "Roma", line: "Elegancia, cenas largas, compañía de salón." },
  { key: "hathor", name: "Hathor", origin: "Egipto", line: "Rituales de masaje, música y espejo." },
  { key: "ishtar", name: "Ishtar", origin: "Babilonia", line: "Fantasía, juego de rol y poder." },
  { key: "aphrodite", name: "Aphrodite", origin: "Grecia", line: "Deseo abierto, belleza sin prisa." },
];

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

      <main id="contenido" className="mx-auto max-w-6xl px-5 pb-24">
        {/* Tesis: el producto es una persona con su perfil, no una cifra. */}
        <section className="grid items-center gap-10 pb-16 pt-6 lg:grid-cols-[1.15fr_0.85fr] lg:pt-14">
          <div>
            <div className="flex items-center gap-5">
              <IshtarStar size={120} title="Estrella de Ishtar, emblema de AFRODITAS" />
              <p className="eyebrow leading-relaxed">
                Ishtar · El deseo intenso
                <br />
                Red social · solo adultos
              </p>
            </div>
            <h1 className="display mt-6 text-[clamp(3.1rem,9vw,7rem)]">
              El deseo
              <br />
              tiene <span className="display-italic plasma-text">perfil</span>.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-[var(--ink-soft)]">
              Las Amantes eligen qué experiencias ofrecen. Los Amados, cuáles desean. Son treinta y tres, de un café a un fin de
              semana sin salir de la habitación. Donde las dos elecciones coinciden, late en rojo.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LiquidDiamondLink href={viewer ? "/feed" : "/entrar"} variant="primary">
                {viewer ? "Abrir el feed" : "Crear cuenta o entrar"}
              </LiquidDiamondLink>
              <LiquidDiamondLink href="#amantes">Soy Amante</LiquidDiamondLink>
            </div>
          </div>

          {/* Firma: un perfil tallado en cristal con borde de plasma vivo. */}
          <div className="ld-plasma ld-glass mx-auto w-full max-w-sm p-3" style={{ ["--r" as string]: "2.4rem", ["--plasma-w" as string]: "2px", ["--plasma-glow" as string]: "22px" }}>
            <span className="ld-facet" aria-hidden="true" />
            <div className="relative overflow-hidden rounded-[1.9rem]">
              <JewelArt seed="landing-hero" className="aspect-[4/5] w-full" label="Portada abstracta de seda y destellos" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#100710] via-[#100710cc] to-transparent p-5 pt-16">
                <div className="flex items-center gap-3">
                  <DiamondAvatar seed="valeria.noir" name="Valeria Noir" size={52} />
                  <div>
                    <p className="display text-2xl leading-none">Valeria Noir</p>
                    <p className="mt-1 text-sm text-[var(--ink-soft)]">@valeria.noir · Madrid</p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="ld-chip" data-tone="live">
                    <span className="ld-pulse" aria-hidden="true" /> Disponible ahora
                  </span>
                  <span className="ld-chip" data-tone="ok">Verificada</span>
                  <span className="ld-chip">Perfil de ejemplo</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="ld-hairline" />

        <section className="grid gap-5 py-16 md:grid-cols-3" aria-labelledby="amados-h">
          <h2 id="amados-h" className="display text-4xl md:col-span-3 md:text-5xl">
            Para el <span className="display-italic">Amado</span>
          </h2>
          {[
            ["Tus 33", "Marca las experiencias que deseas. Cada una se abre con un relato escrito para ti, su raíz histórica y sus cuidados."],
            ["Llamas y match", "Ves las 33 de cada Amante y laten las que compartís. Enciendes tu llama; si ella corresponde, os escribís."],
            ["Memoria y reservado", "Lo que vivís queda en vuestra memoria de encuentros. Y ella puede abrirte fotos y vídeos solo para ti, por un tiempo."],
          ].map(([t, d]) => (
            <DiamondCard key={t} className="p-6">
              <h3 className="display text-2xl">{t}</h3>
              <p className="mt-3 text-[var(--ink-soft)]">{d}</p>
            </DiamondCard>
          ))}
        </section>

        <section id="amantes" className="scroll-mt-8 py-10" aria-labelledby="pro-h">
          <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="eyebrow">Para la Amante</p>
              <h2 id="pro-h" className="display mt-3 text-4xl md:text-6xl">
                Mission <span className="display-italic plasma-text">Control</span>
              </h2>
              <p className="mt-5 text-lg text-[var(--ink-soft)]">
                Entras con tu cuenta de Google y eliges tu alias; tu nombre legal nunca aparece. Un panel en tiempo real, plegado y
                sobrio, con tus llamas, mensajes, agenda y ganancias.
              </p>
              <ul className="mt-6 grid gap-2.5 text-[var(--ink-soft)]">
                <li>· Tus 33: enciendes lo que ofreces y cada experiencia trae una guía para hacerla bien.</li>
                <li>· Reservado: fotos y vídeos que enseñas a quien tú digas, hasta cuando tú digas.</li>
                <li>· Agenda privada con aviso de solapes.</li>
                <li>· Ganancias por fuente: suscripciones, propinas, contenido y citas que tú registras.</li>
                <li>· Solicitudes de contacto que aceptas o rechazas tú.</li>
                <li>· Estudio de contenido y publicación en tus redes conectadas.</li>
              </ul>
            </div>
            <DiamondCard className="p-6" plasma="live">
              <h3 className="eyebrow">Tu equipo de agentes de IA</h3>
              <ul className="mt-4 grid gap-4">
                {AGENT_LIST.map((a) => (
                  <li key={a.id} className="flex items-start gap-4">
                    <DiamondAvatar seed={`agent-${a.id}`} name={a.name} size={44} ring="none" />
                    <div>
                      <p className="font-semibold">
                        {a.name} <span className="font-normal text-[var(--ink-soft)]">· {a.role}</span>
                      </p>
                      <p className="text-sm text-[var(--ink-soft)]">{a.does}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-sm text-[var(--ink-faint)]">
                Los agentes proponen; tú apruebas. No hablan por ti ni cierran citas en tu nombre.
              </p>
            </DiamondCard>
          </div>
        </section>

        <section className="py-16" aria-labelledby="heritage-h">
          <p className="eyebrow">Heritage</p>
          <h2 id="heritage-h" className="display mt-3 text-4xl md:text-5xl">
            Cuatro diosas, treinta y tres <span className="display-italic">experiencias</span>
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {UNIVERSES.map((u) => (
              <DiamondCard key={u.key} className="overflow-hidden" as="article">
                <JewelArt seed={`universe-${u.key}`} className="aspect-[5/4] w-full" />
                <div className="p-5">
                  <p className="eyebrow">{u.origin}</p>
                  <h3 className="display-italic mt-1 text-3xl">{u.name}</h3>
                  <p className="mt-2 text-sm text-[var(--ink-soft)]">{u.line}</p>
                  <p className="mt-3 text-xs text-[var(--ink-faint)]">
                    {EXPERIENCE_CARDS.filter((x) => x.universe === u.key).length} experiencias ·{" "}
                    {EXPERIENCE_CARDS.filter((x) => x.universe === u.key).slice(0, 3).map((x) => x.name).join(", ")}…
                  </p>
                </div>
              </DiamondCard>
            ))}
          </div>
        </section>

        <div className="ld-hairline" />
        <footer className="grid gap-3 pt-8 text-sm text-[var(--ink-soft)]">
          <p>
            Solo mayores de 18 años. Tolerancia cero con menores, coacción y contenido sin consentimiento: se denuncia desde
            cualquier publicación o perfil.
          </p>
          <p>
            AFRODITAS es una red social y una herramienta de gestión. Cada Amante es independiente, fija sus condiciones y
            responde ella misma a sus contactos.
          </p>
          {isSimulation && <p className="text-[var(--ink-faint)]">Entorno de demostración: perfiles, mensajes e importes son ficticios.</p>}
        </footer>
      </main>
    </>
  );
}
