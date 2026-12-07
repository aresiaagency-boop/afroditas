import { Fold } from "@/components/diamond";
import { REDSIDE_EXCLUDED } from "@/lib/redside/catalog";

/** Lo que no entra en El Portal Rojo, y por qué. El mismo texto en la puerta y dentro. */
export function Excluded() {
  return (
    <Fold tone="lilac" title="Lo que no entra en El Portal Rojo" hint="Seis cosas que aquí no se proponen, y por qué">
      <ul className="grid max-w-[66ch] gap-2.5">
        {REDSIDE_EXCLUDED.map(([what, why]) => (
          <li key={what}>
            <strong>{what}.</strong> <span className="text-[var(--ink-soft)]">{why}</span>
          </li>
        ))}
      </ul>
    </Fold>
  );
}
