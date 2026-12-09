import Link from "next/link";
import { DiamondAvatar, DiamondCard, JewelArt, ShineTitle } from "@/components/diamond";
import { AGENT_LIST } from "@/lib/agents/catalog";
import { isSimulation } from "@/lib/env";
import { EXPERIENCE_CARDS, UNIVERSE_META, UNIVERSE_ORDER } from "@/lib/experiences/catalog";
import { SecurityNotice } from "./security-notice";

/** Las cuatro diosas de la portada: mismos textos que la página Las Diosas (`UNIVERSE_META`). */
const UNIVERSES = UNIVERSE_ORDER.map((key) => ({ key, ...UNIVERSE_META[key] }));

const FOR_AMADO = [
  [
    "Tus 33 experiencias",
    "Son 33 planes para dos adultos, del primer café a la escapada. Marcas los que deseas. Cada uno trae un relato para que sepas cómo es, de dónde viene y qué cuidados pide.",
  ],
  [
    "Llamas y match",
    "Llama: es tu «me gustas». En el perfil de cada Amante ves en qué coincidís. Le enciendes tu llama y, si ella corresponde, hay match y podéis escribiros.",
  ],
  [
    "Memoria y Reservado",
    "Memoria de encuentros: tus notas privadas de cada cita. Solo las ves tú. Reservado: fotos y vídeos que ella te abre solo a ti, hasta el día que ella decida.",
  ],
] as const;

const FOR_AMANTE = [
  ["Tus 33 experiencias", "marcas las que ofreces. Cada una trae una guía con los pasos para hacerla bien."],
  ["Reservado", "fotos y vídeos que tú abres a quien quieras y hasta el día que quieras."],
  ["Agenda", "tus citas, apuntadas por ti. Es privada y te avisa si dos se pisan."],
  ["Ganancias", "cuánto entra y de dónde: suscripciones, propinas, contenido y las citas que tú apuntas."],
  ["Solicitudes de contacto", "quién quiere hablar contigo. Tú aceptas o rechazas."],
  ["Estudio de contenido", "pides portadas, imágenes y vídeos para tu perfil."],
] as const;

/**
 * Portada, de la raya del hero hacia abajo: «Para el Amado», Panel de control de Diosas,
 * Las Diosas, aviso de seguridad y pie. Todo en llano. El hero vive en `src/app/page.tsx`.
 */
export function LandingSections() {
  return (
    <>
      <div className="ld-hairline" />

      <section className="grid gap-5 py-16 md:grid-cols-3" aria-labelledby="amados-h">
        <div className="md:col-span-3">
          <ShineTitle as="h2" id="amados-h" tone="amado" className="text-4xl md:text-5xl">
            Para el <span className="display-italic">Amado</span>
          </ShineTitle>
          <p className="mt-4 max-w-2xl text-lg text-[var(--ink-soft)]">
            Amado: quien busca una experiencia. Eliges lo que deseas, ves con qué Amantes coincides y, si hay match, habláis.
          </p>
        </div>
        {FOR_AMADO.map(([t, d]) => (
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
            <ShineTitle as="h2" id="pro-h" tone="diosa" className="mt-3 text-4xl md:text-6xl">
              Panel de control de <span className="display-italic">Diosas</span>
            </ShineTitle>
            <p className="mt-5 text-lg text-[var(--ink-soft)]">
              Amante: quien ofrece la experiencia. El panel es tu pantalla de mando. Entras con tu cuenta de Google y eliges un alias: tu
              nombre real no aparece nunca. De un vistazo ves quién te ha encendido una llama, tus mensajes, tu agenda y tus ganancias.
            </p>
            <ul className="mt-6 grid gap-2.5 text-[var(--ink-soft)]">
              {FOR_AMANTE.map(([t, d]) => (
                <li key={t}>
                  <strong className="font-semibold text-[var(--ink)]">{t}:</strong> {d}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-sm text-[var(--ink-soft)]">
              AFRODITAS no pone precio, no reserva y no negocia tus citas. Eso lo decides y lo hablas tú.
            </p>
          </div>
          <DiamondCard className="p-6" plasma="live">
            <h3 className="eyebrow">Tu equipo de agentes de IA</h3>
            <p className="mt-3 text-[var(--ink-soft)]">
              Son cinco ayudantes de inteligencia artificial. Les pides algo y te dejan una propuesta. Tú decides si la usas.
            </p>
            <ul className="mt-5 grid gap-4">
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
            <p className="mt-5 text-sm text-[var(--ink-soft)]">
              Los agentes proponen y tú apruebas. No escriben a nadie por ti ni cierran citas en tu nombre.
            </p>
          </DiamondCard>
        </div>
      </section>

      <section id="diosas" className="scroll-mt-8 py-16" aria-labelledby="diosas-h">
        <p className="eyebrow">Las Diosas</p>
        <ShineTitle as="h2" id="diosas-h" tone="plasma" className="mt-3 max-w-4xl text-4xl leading-[1.04] md:text-5xl">
          Treinta y tres experiencias traídas de Roma, Egipto, Babilonia y Grecia
        </ShineTitle>
        <p className="mt-4 max-w-2xl text-lg text-[var(--ink-soft)]">
          Cuatro diosas antiguas, cada una con su carácter y su tipo de plan. Así se reparten las 33 experiencias.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {UNIVERSES.map((u) => {
            const cards = EXPERIENCE_CARDS.filter((x) => x.universe === u.key);
            return (
              <DiamondCard key={u.key} className="overflow-hidden" as="article">
                <JewelArt seed={`universe-${u.key}`} className="aspect-[5/4] w-full" />
                <div className="p-5">
                  <p className="eyebrow">{u.origin}</p>
                  <h3 className="display-italic mt-1 text-3xl">{u.name}</h3>
                  <p className="mt-2 text-sm text-[var(--ink-soft)]">{u.tale}</p>
                  <p className="mt-3 text-sm text-[var(--ink-soft)]">
                    <span className="data text-[var(--ink)]">{cards.length}</span> experiencias:{" "}
                    {cards
                      .slice(0, 3)
                      .map((x) => x.name)
                      .join(", ")}
                    …
                  </p>
                </div>
              </DiamondCard>
            );
          })}
        </div>
      </section>

      <SecurityNotice className="mb-14" />

      <div className="ld-hairline" />
      <footer className="grid gap-3 pt-8 text-sm text-[var(--ink-soft)]">
        <p>
          Solo para mayores de 18 años. Tolerancia cero con menores, coacción y contenido sin consentimiento. Si ves algo así, denúncialo
          desde la propia publicación o el perfil.
        </p>
        <p>
          AFRODITAS es una red social y una herramienta de gestión. Cada Amante es independiente: pone sus condiciones y contesta ella misma
          a sus contactos. La plataforma no pone precio, no reserva y no negocia encuentros.
        </p>
        {isSimulation && <p>Entorno de demostración: perfiles, mensajes e importes son ficticios.</p>}
        <p>Dentro, con tu cuenta: el muro de fantasías, donde los Amados cuentan lo que sueñan, firmado con su apodo.</p>
        <p className="ld-actions">
          <Link href="/fantasias" className="ld-btn" data-variant="ghost" data-size="sm">
            El muro de fantasías
          </Link>
          <Link href="/anunciate" className="ld-btn" data-variant="ghost" data-size="sm">
            Para empresas: anúnciate
          </Link>
        </p>
      </footer>
    </>
  );
}
