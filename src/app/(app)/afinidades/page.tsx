import type { Metadata } from "next";
import Link from "next/link";
import { Fold } from "@/components/diamond";
import { Constellation } from "@/components/experiences/constellation";
import { ExperiencePicker } from "@/components/experiences/experience-picker";
import { requireViewer } from "@/lib/auth/session";
import { EXPERIENCE_CARDS, EXPERIENCE_COUNT, UNIVERSE_META } from "@/lib/experiences/catalog";
import { getChoices } from "@/lib/repos/experiences";
import type { Universe } from "@/lib/types";

export const metadata: Metadata = { title: "Las 33" };

const ORDER: Universe[] = ["venus", "hathor", "ishtar", "aphrodite"];

export default async function AffinitiesPage({ searchParams }: { searchParams: Promise<{ bienvenida?: string }> }) {
  const viewer = await requireViewer();
  const { bienvenida } = await searchParams;
  const selected = await getChoices(viewer.id);
  const isAmante = viewer.role === "professional";
  const voice = isAmante ? "guia" : "relato";

  return (
    <div className="mx-auto max-w-3xl">
      <p className="eyebrow">{isAmante ? "Lo que ofreces" : "Lo que deseas"}</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">
        Las <span className="display-italic plasma-text">33</span>
      </h1>
      <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
        {isAmante
          ? "Treinta y tres experiencias traídas de Roma, Egipto, Babilonia y Grecia. Enciende las que ofreces. Cada una trae su guía para ti."
          : "Treinta y tres experiencias traídas de Roma, Egipto, Babilonia y Grecia. Enciende las que deseas. Cada una trae su relato para ti."}
      </p>
      {bienvenida && (
        <p role="status" className="ld-chip mt-5 !whitespace-normal !rounded-2xl !px-4 !py-3" data-tone="ok">
          Cuenta lista. Marca tus experiencias; puedes cambiarlas cuando quieras.
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className={`data rounded-full px-3.5 py-1.5 text-sm ${selected.length ? "ld-ember" : "bg-white/5 ring-1 ring-white/15"}`}>
            {selected.length} de {EXPERIENCE_COUNT}
          </span>
          <Constellation mine={selected} theirs={selected} />
        </div>
        {viewer.role !== "admin" && (
          <Link href="/llamas" className="ld-btn" data-size="sm">
            {isAmante ? "Ver quién coincide" : "Ver con quién coincido"}
          </Link>
        )}
      </div>

      <div className="mt-6 grid gap-3">
        {ORDER.map((u, i) => {
          const cards = EXPERIENCE_CARDS.filter((x) => x.universe === u);
          const chosen = cards.filter((x) => selected.includes(x.id)).length;
          return (
            <Fold
              key={u}
              open={i === 0}
              tone={chosen ? "ferrari" : "pink"}
              title={
                <span className="display text-2xl">
                  {UNIVERSE_META[u].name} <span className="font-sans text-sm font-normal text-[var(--ink-soft)]">· {UNIVERSE_META[u].origin}</span>
                </span>
              }
              hint={UNIVERSE_META[u].mood}
              value={`${chosen}/${cards.length}`}
            >
              <ExperiencePicker cards={cards} selected={selected} voice={voice} />
            </Fold>
          );
        })}
      </div>

      <p className="mt-8 text-sm text-[var(--ink-faint)]">
        Todo ocurre entre adultos, con límites hablados antes y un «para» que siempre se respeta. La raíz histórica de cada experiencia
        distingue lo documentado de la leyenda; lo demás es reinterpretación de la casa.
      </p>
    </div>
  );
}
