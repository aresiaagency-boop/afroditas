import type { CSSProperties } from "react";
import { Polaris, shineClass, type ShineTone } from "@/components/diamond";
import { EXPERIENCE_CARDS, EXPERIENCE_COUNT, UNIVERSE_META, UNIVERSE_ORDER } from "@/lib/experiences/catalog";

/**
 * Estados de una gema.
 * Comparación (lo mío frente a lo de otra persona): `shared` · `theirs` · `mine` · `none`.
 * Mis elecciones (sin comparar): `chosen` · `calling`.
 */
export type GemState = "shared" | "theirs" | "mine" | "none" | "chosen" | "calling";

export function gemState(id: string, mine: ReadonlySet<string>, theirs: ReadonlySet<string>): GemState {
  const a = mine.has(id);
  const b = theirs.has(id);
  return a && b ? "shared" : b ? "theirs" : a ? "mine" : "none";
}

/** Tira de mis elecciones: la que ya elegí es `chosen`; la que no, `calling` (me está llamando). */
export function ownGemState(id: string, own: ReadonlySet<string>): GemState {
  return own.has(id) ? "chosen" : "calling";
}

/** Cuántas de las elegidas existen de verdad en el catálogo. */
export function countChosen(own: readonly string[]): number {
  const set = new Set(own);
  return EXPERIENCE_CARDS.filter((x) => set.has(x.id)).length;
}

/** «Has escogido 12 de 33 experiencias». Con 1 también es correcta: «experiencias» concuerda con el total. */
export function chosenTitle(n: number): string {
  return `Has escogido ${n} de ${EXPERIENCE_COUNT} experiencias`;
}

type CompareProps = { mine: readonly string[]; theirs: readonly string[]; className?: string };
type OwnProps = {
  /** Solo mis elecciones, sin comparar con nadie. */
  own: readonly string[];
  /** Tono del título: el del rol de quien mira. */
  tone: ShineTone;
  /** Etiqueta del título. Por defecto, un párrafo. */
  titleAs?: "h2" | "h3" | "p";
  className?: string;
};

/**
 * Las 33 experiencias de un vistazo: una gema por experiencia, agrupadas por diosa. Siempre se muestran todas.
 *
 * - Con `mine` y `theirs` compara: late en rojo Ferrari lo que coincide.
 * - Con `own` enseña solo mis elecciones: rosa que gira, ya es mía; rojo que late, me está llamando.
 */
export function Constellation(props: CompareProps | OwnProps) {
  if ("own" in props) return <OwnStrip {...props} />;
  const { mine, theirs, className } = props;
  const a = new Set(mine);
  const b = new Set(theirs);
  const shared = EXPERIENCE_CARDS.filter((x) => a.has(x.id) && b.has(x.id)).length;
  return (
    <span role="img" aria-label={`${shared} coincidencias de 33`} className={`inline-flex flex-wrap items-center gap-x-3 gap-y-2 ${className ?? ""}`}>
      <Gems state={(id) => gemState(id, a, b)} beats="shared" />
    </span>
  );
}

function Gems({ state, beats }: { state: (id: string) => GemState; beats: GemState }) {
  let beat = 0;
  return UNIVERSE_ORDER.map((u) => (
    <span key={u} className="inline-flex items-center gap-[0.42rem]" title={UNIVERSE_META[u].name}>
      {EXPERIENCE_CARDS.filter((x) => x.universe === u).map((x) => {
        const s = state(x.id);
        // Desfase del latido: las gemas que laten no lo hacen a la vez, se propagan.
        return <span key={x.id} className="ld-gem" data-state={s} style={s === beats ? ({ "--i": beat++ } as CSSProperties) : undefined} />;
      })}
    </span>
  ));
}

function OwnStrip({ own, tone, titleAs: Title = "p", className }: OwnProps) {
  const set = new Set(own);
  const title = chosenTitle(countChosen(own));
  return (
    <div className={className}>
      <Title className="display text-2xl leading-tight sm:text-3xl">
        <span className={shineClass(tone)}>{title}</span>
        {tone === "amado" && <Polaris />}
      </Title>
      <span role="img" aria-label={title} className="mt-4 inline-flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <Gems state={(id) => ownGemState(id, set)} beats="calling" />
      </span>
      <ul className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-[var(--ink-soft)]">
        <li className="inline-flex items-center gap-2.5">
          <span className="ld-gem" data-state="chosen" aria-hidden="true" /> Rosa que gira: ya son tuyas
        </li>
        <li className="inline-flex items-center gap-2.5">
          <span className="ld-gem" data-state="calling" aria-hidden="true" /> Rojo que late: te están llamando
        </li>
      </ul>
    </div>
  );
}

const STATE_LABEL: Record<GemState, string> = { shared: "Coincidís", theirs: "", mine: "", none: "", chosen: "Ya es tuya", calling: "Te está llamando" };

/**
 * Las 33 experiencias con nombre, por diosa.
 * - `compare`: un Amado mira a una Amante. Lo compartido late; el resto queda a la vista, en calma.
 * - `theirs`: alguien que no compara (otra Amante, administración) ve solo lo que ella ofrece.
 * - `own`: mis elecciones (se leen de `theirs`), con la misma gema que en la tira de arriba.
 */
export function AffinityList({
  mine,
  theirs,
  mineLabel,
  theirsLabel,
  view = "compare",
}: {
  mine: readonly string[];
  theirs: readonly string[];
  mineLabel: string;
  theirsLabel: string;
  view?: "compare" | "theirs" | "own";
}) {
  const own = view === "own";
  const a = new Set(view === "compare" ? mine : []);
  const b = new Set(theirs);
  return (
    <div className="grid gap-5">
      {UNIVERSE_ORDER.map((u) => (
        <section key={u} aria-label={`${UNIVERSE_META[u].name}, ${UNIVERSE_META[u].origin}`}>
          <h4 className="eyebrow">
            {UNIVERSE_META[u].name} · {UNIVERSE_META[u].origin}
          </h4>
          <ul className="mt-2.5 flex flex-wrap gap-2">
            {EXPERIENCE_CARDS.filter((x) => x.universe === u).map((x) => {
              const state = own ? ownGemState(x.id, b) : gemState(x.id, a, b);
              const note = state === "theirs" ? theirsLabel : state === "mine" ? mineLabel : STATE_LABEL[state];
              return (
                <li
                  key={x.id}
                  className={`ld-chip ${state === "shared" ? "ld-ember" : ""} ${state === "none" ? "opacity-55" : ""}`}
                  data-tone={state === "theirs" ? "ok" : undefined}
                  style={state === "mine" || state === "chosen" ? { boxShadow: "inset 0 0 0 1px #ff1493" } : undefined}
                >
                  <span className="ld-gem" data-state={state} aria-hidden="true" />
                  {x.name}
                  {note && <span className="sr-only"> · {note}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {!own && (
        <ul className="grid gap-2 text-sm text-[var(--ink-soft)]">
          {view === "compare" && (
            <li className="flex items-start gap-2.5">
              <span className="ld-gem mt-1.5" data-state="shared" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-[var(--ink)]">Coincidís.</strong> Late en rojo: la deseas tú y la ofrece ella.
              </span>
            </li>
          )}
          <li className="flex items-start gap-2.5">
            <span className="ld-gem mt-1.5" data-state="theirs" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-[var(--ink)]">{theirsLabel}.</strong>{" "}
              {view === "compare" ? "Lila: está en su lista y todavía no en la tuya." : "Lila: está en su lista."}
            </span>
          </li>
          {view === "compare" && (
            <li className="flex items-start gap-2.5">
              <span className="ld-gem mt-1.5" data-state="mine" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-[var(--ink)]">{mineLabel}.</strong> Borde rosa: la deseas tú y ella no la ofrece.
              </span>
            </li>
          )}
          <li className="flex items-start gap-2.5">
            <span className="ld-gem mt-1.5" data-state="none" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-[var(--ink)]">Apagada.</strong>{" "}
              {view === "compare" ? "Ninguno de los dos la ha elegido." : "No está en su lista."}
            </span>
          </li>
        </ul>
      )}
    </div>
  );
}
