import Link from "next/link";
import type { PortalPath } from "@/lib/redside/path";

/**
 * «Tu camino en El Portal Rojo»: los ocho pasos de una Amante, cuántos lleva, qué gana con cada uno y cuál es el
 * siguiente. Se enseña solo a ella. No ordena ningún escaparate ni cuenta encuentros.
 */
export function PortalPathView({ path, compact = false }: { path: PortalPath; compact?: boolean }) {
  const pct = Math.round((path.done / path.total) * 100);
  return (
    <div data-portal-path={path.level.id} data-path-done={path.done}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="min-w-0">
          <span className="eyebrow">Tu nivel</span>
          <span className="display mt-1 block text-3xl leading-tight" data-path-level>
            {path.level.name}
          </span>
        </p>
        <p className="data text-lg" aria-label={`${path.done} pasos de ${path.total}`}>
          {path.done} de {path.total}
        </p>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={path.total} aria-valuenow={path.done} aria-label="Pasos dados en El Portal Rojo">
        <div className="h-full rounded-full bg-[linear-gradient(90deg,#b3122a,#ff3d5a)]" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-3 max-w-[62ch] text-[var(--ink-soft)]">{path.level.text}</p>

      {path.next && (
        <div className="mt-4 rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/15" data-path-next={path.next.id}>
          <p className="eyebrow">Tu siguiente paso</p>
          <p className="mt-1 font-semibold">{path.next.title}</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{path.next.how}</p>
          <p className="mt-2 text-sm">
            <span className="text-[var(--ink-faint)]">Qué ganas: </span>
            {path.next.why}
          </p>
          {path.next.id !== "verified" && (
            <p className="mt-3">
              <Link href={path.next.href} className="ld-btn ld-plasma" data-variant="primary" data-size="sm">
                <span className="relative">Dar este paso</span>
              </Link>
            </p>
          )}
        </div>
      )}

      {!compact && (
        <ol className="mt-4 grid gap-2">
          {path.steps.map((s, i) => (
            <li key={s.id} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-path-step={s.id} data-done={s.done ? "si" : "no"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                  {i + 1}. {s.title}
                </p>
                <span className="ld-chip !whitespace-normal" data-tone={s.done ? "ok" : "warn"}>
                  {s.done ? "Hecho" : (s.progress ?? "Pendiente")}
                </span>
              </div>
              <p className="mt-1 text-sm text-[var(--ink-soft)]">{s.why}</p>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 max-w-[66ch] text-xs text-[var(--ink-faint)]">
        Este camino es tuyo y solo lo ves tú. No cuenta encuentros ni cambia el orden en que apareces: la casa no cobra, no cuenta y no premia encuentros.
      </p>
    </div>
  );
}
