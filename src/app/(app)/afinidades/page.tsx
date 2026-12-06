import type { Metadata } from "next";
import Link from "next/link";
import { Fold, shineClass, toneForRole } from "@/components/diamond";
import { Constellation } from "@/components/experiences/constellation";
import { ExperiencePicker } from "@/components/experiences/experience-picker";
import { requireViewer } from "@/lib/auth/session";
import { EXPERIENCE_CARDS, UNIVERSE_META, UNIVERSE_ORDER } from "@/lib/experiences/catalog";
import { getChoices } from "@/lib/repos/experiences";

export const metadata: Metadata = { title: "Las 33 experiencias" };

export default async function AffinitiesPage({ searchParams }: { searchParams: Promise<{ bienvenida?: string }> }) {
  const viewer = await requireViewer();
  const { bienvenida } = await searchParams;
  const selected = await getChoices(viewer.id);
  const isAmante = viewer.role === "professional";
  const voice = isAmante ? "guia" : "relato";

  return (
    <div className="mx-auto max-w-3xl">
      <p className="eyebrow">Las 33 experiencias · {isAmante ? "lo que ofreces" : "lo que deseas"}</p>
      <h1 className="display mt-3 text-4xl leading-[1.04] sm:text-5xl">
        <span className={shineClass("plasma")}>Treinta y tres experiencias traídas de Roma, Egipto, Babilonia y Grecia</span>
      </h1>
      <p className="mt-4 max-w-xl text-[var(--ink-soft)]">
        {isAmante
          ? "Son 33 planes para dos adultos, del primer café a la escapada. Toca la llama de los que ofreces: así te encuentran los Amados que desean lo mismo. En «Guía» tienes los pasos para hacer bien cada uno."
          : "Son 33 planes para dos adultos, del primer café a la escapada. Toca la llama de los que deseas: así verás con qué Amantes coincides. En «Relato» lees cómo es cada uno."}
      </p>
      {!isAmante && (
        <p className="mt-2 max-w-xl text-sm text-[var(--ink-faint)]">
          Lo que marcas es privado. Solo lo ve la Amante a la que tú le enciendas una llama, y solo lo que coincide con lo que ella ofrece.
        </p>
      )}
      {bienvenida && (
        <p role="status" className="ld-chip mt-5" data-wrap data-tone="ok">
          Tu cuenta ya está lista. Ahora marca tus experiencias. Puedes cambiarlas cuando quieras.
        </p>
      )}

      {/* Tira de mis elecciones: aquí no se compara con nadie. Rosa que gira, ya es mía; rojo que late, me llama. */}
      <div className="mt-8 flex flex-wrap items-end justify-between gap-5">
        <Constellation own={selected} tone={toneForRole(viewer.role)} titleAs="h2" />
        {viewer.role !== "admin" && (
          <Link href="/llamas" className="ld-btn" data-size="sm">
            {isAmante ? "Ver quién coincide conmigo" : "Ver con quién coincido"}
          </Link>
        )}
      </div>

      <div className="mt-8 grid gap-3">
        {UNIVERSE_ORDER.map((u, i) => {
          const cards = EXPERIENCE_CARDS.filter((x) => x.universe === u);
          const chosen = cards.filter((x) => selected.includes(x.id)).length;
          const meta = UNIVERSE_META[u];
          return (
            <Fold
              key={u}
              open={i === 0}
              tone={chosen ? "ferrari" : "pink"}
              title={
                <span className="display text-2xl">
                  {meta.name} <span className="font-sans text-sm font-normal text-[var(--ink-soft)]">· {meta.origin}</span>
                </span>
              }
              hint={meta.mood}
              value={`${chosen}/${cards.length}`}
            >
              <p className="max-w-[62ch] pb-4 text-[var(--ink-soft)]">
                {meta.tale} <span className="text-[var(--ink)]">{meta.hook}</span>
              </p>
              <ExperiencePicker cards={cards} selected={selected} voice={voice} />
            </Fold>
          );
        })}
      </div>

      {viewer.role !== "admin" && (
        <p className="mt-8 flex flex-wrap gap-2.5">
          {!isAmante && (
            <Link href="/cupido" className="ld-btn" data-size="sm">
              ¿Tienes una idea? Pregunta a Cupido
            </Link>
          )}
          <Link href="/portal-rojo" className="ld-btn" data-variant="ghost" data-size="sm">
            <span className="shine shine-fuego">El Portal Rojo</span> · Las 33 Redside
          </Link>
        </p>
      )}

      <p className="mt-8 text-sm text-[var(--ink-faint)]">
        Todo ocurre entre adultos. Los límites se hablan antes y, si alguien dice «para», se para. En cada experiencia, «Raíz histórica» te
        dice qué está documentado y qué es leyenda. <Link href="/diosas" className="underline underline-offset-4">Conoce a Las Diosas</Link>.
      </p>
    </div>
  );
}
