import { TRUST_EXPLAIN, trustBand, type Trust, type TrustKind } from "@/lib/temples/trust";

/** La cifra nunca va sola: lleva su tramo en palabras y una etiqueta para lectores de pantalla. */
export function TrustChip({ trust, what = "Confianza" }: { trust: Trust; what?: string }) {
  const band = trustBand(trust.score);
  return (
    <span className="ld-chip" role="img" aria-label={`${what}: ${trust.score} de 100, ${band.toLowerCase()}`} data-trust={trust.score}>
      <span aria-hidden="true">
        {what} <span className="data">{trust.score}</span> · {band}
      </span>
    </span>
  );
}

/** Desglose: cada apartado con sus puntos, lo que vale y por qué. Las barras miden; el texto dice lo mismo. */
export function TrustBreakdown({ trust }: { trust: Trust }) {
  return (
    <div>
      <ul className="grid gap-3">
        {trust.parts.map((p) => (
          <li key={p.key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{p.label}</span>
              <span className="data flex-none text-sm text-[var(--ink-soft)]">
                {p.points.toLocaleString("es-ES")} de {p.max}
              </span>
            </div>
            <div className="dv-track mt-1.5" aria-hidden="true">
              <span className="dv-fill" style={{ width: `${Math.round((p.points / p.max) * 100)}%` }} />
            </div>
            <p className="mt-1.5 text-sm text-[var(--ink-soft)]">{p.note}</p>
          </li>
        ))}
      </ul>
      {trust.penalty > 0 && <p className="mt-3 text-sm text-[var(--ink-soft)]">Resta {trust.penalty} puntos por lo que moderación ha dado por cierto.</p>}
      <p className="mt-3 font-semibold">
        Total: <span className="data">{trust.score}</span> de 100 · {trustBand(trust.score)}
      </p>
    </div>
  );
}

/** «Cómo se calcula», con las mismas frases para todo el mundo. */
export function TrustExplain({ kind }: { kind: TrustKind }) {
  const e = TRUST_EXPLAIN[kind];
  return (
    <div className="grid max-w-[66ch] gap-3 text-[var(--ink-soft)]">
      <p>{e.intro}</p>
      <ul className="grid gap-2">
        {e.rows.map(([label, max, text]) => (
          <li key={label}>
            <strong className="text-[var(--ink)]">
              {label} · {max} puntos.
            </strong>{" "}
            {text}
          </li>
        ))}
      </ul>
      <p>{e.minus}</p>
      <p>
        <strong className="text-[var(--ink)]">{e.never}</strong>
      </p>
    </div>
  );
}
