import { Fold } from "@/components/diamond";

/** Qué es la firma SHA-256 y qué validez tiene, contado para cualquiera. Mismo texto en Cupido y en El Portal Rojo. */
export function AgreementExplainer({ open = false }: { open?: boolean }) {
  return (
    <Fold open={open} shine="safe" title="El acuerdo firmado, explicado fácil" hint="Qué es la huella SHA-256 y qué validez legal tiene">
      <dl className="grid max-w-[66ch] gap-4 text-[var(--ink-soft)]">
        <div>
          <dt className="font-semibold text-[var(--ink)]">Por qué hace falta</dt>
          <dd className="mt-1">
            Según la práctica, antes de hacerla los dos tenéis que estar de acuerdo en qué se hace, con qué límites y con qué palabra se para.
            Ese acuerdo se firma dentro de la app, por los dos. Sin las dos firmas, no vale.
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[var(--ink)]">Qué es SHA-256</dt>
          <dd className="mt-1">
            Es una fórmula matemática que convierte cualquier texto en una huella de 64 letras y números. El mismo texto da siempre la misma
            huella. Si alguien cambia una sola coma, la huella sale distinta. Sirve para demostrar que el texto no se ha tocado.
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[var(--ink)]">Cómo se firma aquí</dt>
          <dd className="mt-1">
            Cuando pulsas «Firmo», la app guarda quién firmó (tu cuenta), cuándo y la huella del texto exacto. Cuando están las dos firmas,
            el servidor añade su sello. Cualquiera de los dos puede comprobarlo en la pantalla del acuerdo.
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[var(--ink)]">Qué validez legal tiene</dt>
          <dd className="mt-1">
            En la Unión Europea cuenta como firma electrónica simple (Reglamento eIDAS, artículo 25): un juez no puede rechazarla solo por
            ser electrónica, y la valora junto con el resto de pruebas. No es una firma con certificado ni equivale a firmar ante notario.
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[var(--ink)]">Lo que no hace</dt>
          <dd className="mt-1">
            No compromete a nadie a seguir adelante: cualquiera de los dos puede decir que no en cualquier momento y retirar el acuerdo con un
            botón. No sustituye al consentimiento en el momento, que según la ley española tiene que existir todo el tiempo
            (Ley Orgánica 10/2022). No vuelve legal lo que la ley prohíbe. Y no fija precio ni cita: eso no pasa por AFRODITAS.
          </dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-[var(--ink-faint)]">Esto es una explicación general, no asesoramiento jurídico.</p>
    </Fold>
  );
}
