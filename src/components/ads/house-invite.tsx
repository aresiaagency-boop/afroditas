import Link from "next/link";
import { LADDER_PITCH, type Ladder } from "@/lib/billing/ladder";
import { formatEuros, type PlanId } from "@/lib/billing/plans";

const pitch = (id: PlanId) => LADDER_PITCH[id as keyof typeof LADDER_PITCH];

/**
 * La invitación de la casa: siempre El Portal Rojo primero y, debajo, los demás paquetes del más alto al más bajo.
 * `full` para quien está en modo gratis; `line` (una sola línea) para quien ya paga un paquete y puede subir.
 * No es publicidad de terceros: es la casa enseñando su propia escalera.
 */
export function HouseInvite({ ladder, variant }: { ladder: Ladder; variant: "full" | "line" }) {
  const { top, rest } = ladder;
  if (variant === "line") {
    const next = rest.at(-1);
    return (
      <aside className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/[0.04] px-4 py-3 ring-1 ring-white/10" aria-label="Tu siguiente puerta" data-house-invite="line">
        <p className="min-w-0 text-sm text-[var(--ink-soft)]">
          Tu siguiente puerta: <span className="shine shine-fuego font-semibold">{top.name}</span>
          {next && (
            <>
              {" "}
              · o un paso antes, <strong className="text-[var(--ink)]">{next.name}</strong>
            </>
          )}
        </p>
        <Link href={`/membresias#plan-${top.id}`} className="ld-btn" data-size="sm">
          Ver cómo subir
        </Link>
      </aside>
    );
  }
  return (
    <aside className="rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10" aria-labelledby="invite-h" data-house-invite="full">
      <p className="eyebrow">La casa te invita</p>
      <h2 id="invite-h" className="display mt-2 text-3xl leading-tight">
        <span className="shine shine-fuego">{top.name}</span>
      </h2>
      <p className="mt-2 text-[var(--ink-soft)]">{pitch(top.id)}</p>
      <p className="mt-3 text-sm text-[var(--ink-faint)]">
        <span className="data text-[var(--ink)]">{formatEuros(top.monthlyCents)}</span> + IVA al mes. Se paga por la plataforma, nunca por un encuentro.
      </p>
      <p className="mt-4">
        <Link href={`/membresias#plan-${top.id}`} className="ld-btn" data-size="sm">
          Ver {top.name}
        </Link>
      </p>
      {rest.length > 0 && (
        <>
          <p className="eyebrow mt-5">Si hoy no es tu momento</p>
          <ul className="mt-2 grid gap-2" data-ladder-rest>
            {rest.map((p) => (
              <li key={p.id} data-rung={p.id}>
                <Link href={`/membresias#plan-${p.id}`} className="flex min-h-[var(--ctl)] items-center justify-between gap-3 rounded-2xl bg-white/5 px-3.5 py-2.5 ring-1 ring-white/10 hover:bg-white/10">
                  <span className="min-w-0">
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block text-sm text-[var(--ink-soft)]">{pitch(p.id)}</span>
                  </span>
                  <span className="data flex-none whitespace-nowrap text-sm">{formatEuros(p.monthlyCents)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-4 text-sm text-[var(--ink-faint)]">Con cualquiera de ellos desaparece la publicidad.</p>
    </aside>
  );
}
