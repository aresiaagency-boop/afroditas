import type { CSSProperties } from "react";
import { EXPERIENCE_CARDS, UNIVERSE_META } from "@/lib/experiences/catalog";
import type { Universe } from "@/lib/types";

const ORDER: Universe[] = ["venus", "hathor", "ishtar", "aphrodite"];
export type GemState = "shared" | "theirs" | "mine" | "none";

export function gemState(id: string, mine: ReadonlySet<string>, theirs: ReadonlySet<string>): GemState {
  const a = mine.has(id);
  const b = theirs.has(id);
  return a && b ? "shared" : b ? "theirs" : a ? "mine" : "none";
}

/**
 * Las 33 de un vistazo: una gema por experiencia, agrupadas por universo.
 * Las que coinciden laten en rojo Ferrari. Siempre se muestran las 33.
 */
export function Constellation({ mine, theirs, className }: { mine: readonly string[]; theirs: readonly string[]; className?: string }) {
  const a = new Set(mine);
  const b = new Set(theirs);
  const shared = EXPERIENCE_CARDS.filter((x) => a.has(x.id) && b.has(x.id)).length;
  let beat = 0;
  return (
    <span role="img" aria-label={`${shared} coincidencias de 33`} className={`inline-flex flex-wrap items-center gap-x-3 gap-y-2 ${className ?? ""}`}>
      {ORDER.map((u) => (
        <span key={u} className="inline-flex items-center gap-[0.42rem]" title={UNIVERSE_META[u].name}>
          {EXPERIENCE_CARDS.filter((x) => x.universe === u).map((x) => {
            const state = gemState(x.id, a, b);
            return <span key={x.id} className="ld-gem" data-state={state} style={state === "shared" ? ({ "--i": beat++ } as CSSProperties) : undefined} />;
          })}
        </span>
      ))}
    </span>
  );
}

const STATE_LABEL: Record<GemState, string> = { shared: "Coincidís", theirs: "", mine: "", none: "" };

/** Las 33 con nombre, por universo. Lo compartido late; el resto queda a la vista, en calma. */
export function AffinityList({
  mine,
  theirs,
  mineLabel,
  theirsLabel,
}: {
  mine: readonly string[];
  theirs: readonly string[];
  mineLabel: string;
  theirsLabel: string;
}) {
  const a = new Set(mine);
  const b = new Set(theirs);
  return (
    <div className="grid gap-5">
      {ORDER.map((u) => (
        <section key={u} aria-label={`${UNIVERSE_META[u].name}, ${UNIVERSE_META[u].origin}`}>
          <h4 className="eyebrow">
            {UNIVERSE_META[u].name} · {UNIVERSE_META[u].origin}
          </h4>
          <ul className="mt-2.5 flex flex-wrap gap-2">
            {EXPERIENCE_CARDS.filter((x) => x.universe === u).map((x) => {
              const state = gemState(x.id, a, b);
              const note = state === "shared" ? STATE_LABEL.shared : state === "theirs" ? theirsLabel : state === "mine" ? mineLabel : "";
              return (
                <li
                  key={x.id}
                  className={`ld-chip ${state === "shared" ? "ld-ember" : ""} ${state === "none" ? "opacity-55" : ""}`}
                  data-tone={state === "theirs" ? "ok" : undefined}
                  style={state === "mine" ? { boxShadow: "inset 0 0 0 1px #ff1493" } : undefined}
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
      <p className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--ink-soft)]">
        <span className="inline-flex items-center gap-2">
          <span className="ld-gem" data-state="shared" aria-hidden="true" /> Coincidís
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="ld-gem" data-state="theirs" aria-hidden="true" /> {theirsLabel}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="ld-gem" data-state="mine" aria-hidden="true" /> {mineLabel}
        </span>
      </p>
    </div>
  );
}
