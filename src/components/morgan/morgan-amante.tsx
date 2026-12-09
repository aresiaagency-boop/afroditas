import Link from "next/link";
import { Fold } from "@/components/diamond";
import { formatEuros } from "@/lib/billing/plans";
import { amanteBrief, opportunities, weeklyGoal } from "@/lib/finance/morgan";
import { morganFacts } from "@/lib/repos/morgan-facts";
import { AskMorgan } from "./morgan-forms";

/** Morgan en «Tus Finanzas»: el parte de la semana de una Amante, lo que aún puede ofrecer y cómo cobra. Solo lo ve ella. */
export async function MorganForAmante({ proId, name }: { proId: string; name: string }) {
  const facts = await morganFacts(proId, name);
  const brief = amanteBrief(facts);
  const options = opportunities(facts.offeredKinds);
  const week = weeklyGoal(facts.goalCents);
  return (
    <Fold open tone="pink" shine="diosa" title="Morgan, tu financiero" hint="Tu parte de la semana y lo que aún puedes ganar" value={formatEuros(facts.weekCents)}>
      <div className="grid gap-4" data-morgan="amante">
        <div className="grid max-w-[66ch] gap-2">
          <p className="font-semibold">{brief.headline}</p>
          <ul className="grid list-disc gap-2 pl-5 text-[var(--ink-soft)]" data-morgan-brief>
            {brief.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-[var(--ink-faint)]">Esta semana</dt>
            <dd className="data text-lg">{formatEuros(facts.weekCents)}</dd>
          </div>
          <div>
            <dt className="text-[var(--ink-faint)]">Objetivo semanal</dt>
            <dd className="data text-lg">{week ? formatEuros(week) : "Sin fijar"}</dd>
          </div>
          <div>
            <dt className="text-[var(--ink-faint)]">Tu parte, pendiente</dt>
            <dd className="data text-lg" data-morgan-share>{formatEuros(facts.sharePendingCents)}</dd>
          </div>
          <div>
            <dt className="text-[var(--ink-faint)]">Tu parte, cobrada</dt>
            <dd className="data text-lg">{formatEuros(facts.sharePaidCents)}</dd>
          </div>
        </dl>
        {options.length > 0 && (
          <div>
            <p className="eyebrow">Lo que aún puedes ofrecer</p>
            <ul className="mt-2 grid gap-2" data-morgan-options>
              {options.map((o) => (
                <li key={o.kind.id} className="flex flex-col gap-1 rounded-2xl bg-white/5 px-3.5 py-2.5 ring-1 ring-white/10 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <span className="min-w-0">
                    <span className="block font-semibold [overflow-wrap:anywhere]">{o.kind.name}</span>
                    <span className="block text-sm text-[var(--ink-soft)]">{o.kind.what}</span>
                  </span>
                  <span className="text-sm sm:flex-none sm:text-right">
                    <span className="data block">{formatEuros(o.herCents)}</span>
                    <span className="block text-[var(--ink-faint)]">para ti, a {formatEuros(o.priceCents)}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-[var(--ink-faint)]">Cifras por pedido, con el precio medio sugerido y sin IVA. El precio lo pones tú. Todo es a distancia.</p>
          </div>
        )}
        <p>
          <Link href="/fantasias" className="ld-btn" data-variant="ghost" data-size="sm">
            Ver el muro de fantasías
          </Link>
        </p>
        <AskMorgan />
        <p className="max-w-[66ch] text-sm text-[var(--ink-faint)]">
          Morgan trabaja con tus cifras y con nada más. No cuenta encuentros, no te pide que ofrezcas nada que no quieras y sus objetivos son
          orientativos: los fijas o los quitas tú en «Objetivo del mes».
        </p>
      </div>
    </Fold>
  );
}

/** Cómo cobra una Amante: lo que ya hace la app y lo que hay que cerrar con una gestoría. */
export function PayoutGuideAmante() {
  return (
    <Fold tone="lilac" title="Cómo cobras, paso a paso" hint="Lo que hace la app y lo que toca cerrar con tu gestoría">
      <ol className="grid max-w-[66ch] list-decimal gap-2 pl-5 text-[var(--ink-soft)]" data-payout-guide="amante">
        <li>Publicas un plan de placer a tu precio. El Amado lo pide y paga a la casa; tú entregas a distancia.</li>
        <li>Cuando él confirma (o pasan los días de plazo), nace tu liquidación: tu parte sin IVA, con su huella.</li>
        <li>Pasado el plazo de espera, la casa te paga por transferencia y lo ves en «Movimientos».</li>
        <li>Si la casa reparte parte de lo que ingresa por tu gestión, lo ves arriba como «Tu parte». Sale de la casa: no se te descuenta.</li>
        <li>Para cobrar necesitas estar dada de alta como autónoma y facturar a la sociedad, o que la sociedad te emita la factura en tu nombre con tu acuerdo por escrito.</li>
        <li>La casa está obligada a informar a Hacienda de lo que pagan las plataformas a quienes venden en ellas (DAC7). Tus cobros constarán.</li>
      </ol>
      <p className="mt-3 max-w-[66ch] text-sm text-[var(--ink-faint)]">
        Los pasos 5 y 6 dependen de tu situación (alta, IVA, retenciones): confírmalos con una gestoría antes de tu primer cobro. Esto no es asesoramiento fiscal.
      </p>
    </Fold>
  );
}
