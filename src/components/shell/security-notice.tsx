import { ShieldCheck } from "lucide-react";
import { shineClass } from "@/components/diamond";
import { demoLoginEnabled } from "@/lib/env";

/**
 * Aviso importante de seguridad. Dice solo lo que el código hace: la única puerta real es
 * Google OIDC (`src/lib/auth/google.ts`) y AFRODITAS no guarda ninguna contraseña.
 * No promete que la plataforma sea invulnerable: eso no se puede afirmar.
 *
 * Componente de servidor. `compact` lo encoge para pantallas con formulario (bienvenida).
 */
export function SecurityNotice({
  compact = false,
  id = "aviso-seguridad",
  titleAs: Title = "h2",
  className,
}: {
  compact?: boolean;
  /** Prefijo de los id internos, por si la página ya usa el de por defecto. */
  id?: string;
  titleAs?: "h2" | "h3";
  className?: string;
}) {
  return (
    <section className={`ld-safe ${className ?? ""}`} data-compact={compact ? "true" : undefined} aria-labelledby={`${id}-h`}>
      <p className="eyebrow ld-safe-eyebrow">
        <ShieldCheck className="h-4 w-4 flex-none" aria-hidden="true" />
        Aviso importante de seguridad
      </p>
      <Title id={`${id}-h`} className="display ld-safe-title">
        <span className={shineClass("safe")}>Tu cuenta solo la abres tú.</span>
      </Title>
      <ol className="ld-safe-list">
        <li>
          <strong>Entras con tu propia cuenta de Google.</strong> No hay otra puerta. Es el mismo botón «Continuar con Google» que ya usas
          en otras apps.
        </li>
        <li>
          <strong>Es personal e intransferible.</strong> No se presta, no se comparte y no se vende.
        </li>
        <li>
          <strong>AFRODITAS nunca ve ni guarda tu contraseña.</strong> No existe una «contraseña de AFRODITAS» que alguien pueda robar,
          adivinar o filtrar.
        </li>
        <li>
          <strong>La seguridad de la entrada la pone Google, no nosotros.</strong> Su verificación en dos pasos y sus avisos de acceso te
          protegen también aquí.
        </li>
      </ol>
      {demoLoginEnabled && (
        <p className="ld-safe-note">En esta demostración se entra con perfiles de ejemplo; en la plataforma real, solo con Google.</p>
      )}
    </section>
  );
}
