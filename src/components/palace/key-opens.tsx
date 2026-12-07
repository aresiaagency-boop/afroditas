import { Check } from "lucide-react";
import { Fold } from "@/components/diamond";
import { formatEuros, PLANS, withVat } from "@/lib/billing/plans";
import { KEY_OPENS, NO_PRICE_NOTE } from "@/lib/redside/palace";

/** Lo que abre la llave de El Portal Rojo: tres razones, cada una en su pliegue, y lo que cuesta. */
export function KeyOpens() {
  const plan = PLANS["portal-rojo"];
  return (
    <div className="grid gap-2.5">
      {KEY_OPENS.map((k) => (
        <Fold key={k.title} name="llave" tone="pink" title={k.title} hint={k.line}>
          <ul className="grid max-w-[62ch] gap-2">
            {k.items.map((item) => (
              <li key={item} className="flex gap-2.5">
                <Check className="mt-1 h-4 w-4 flex-none text-[var(--gold)]" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Fold>
      ))}
      <p className="pal-card mt-1 max-w-[66ch] p-4 text-sm text-[var(--ink-soft)]" data-key-price>
        La llave es el paquete {plan.name}: <span className="data text-[var(--ink)]">{formatEuros(plan.monthlyCents)}</span> + IVA al mes (
        <span className="data">{formatEuros(withVat(plan.monthlyCents))}</span> con IVA). {NO_PRICE_NOTE}
      </p>
    </div>
  );
}
