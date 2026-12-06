import { REDSIDE_LEVEL_NAME, type RedsideLevel } from "@/lib/redside/catalog";

/** Medidor de intensidad: cinco tramos, del suave al extremo. El color no late: aquí el rojo solo mide. */
export function IntensityMeter({ level, showName = true }: { level: number; showName?: boolean }) {
  const value = Math.min(5, Math.max(1, Math.round(level))) as RedsideLevel;
  return (
    <span className="inline-flex items-center gap-1.5" role="img" aria-label={`Intensidad ${value} de 5: ${REDSIDE_LEVEL_NAME[value]}`}>
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className="h-2 w-3.5 rounded-sm" style={{ background: i <= value ? `hsl(${350 - i * 4} 92% ${62 - i * 5}%)` : "rgb(255 244 252 / 0.16)" }} />
        ))}
      </span>
      {showName && <span aria-hidden="true">{REDSIDE_LEVEL_NAME[value]}</span>}
    </span>
  );
}
