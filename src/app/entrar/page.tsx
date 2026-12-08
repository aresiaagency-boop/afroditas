import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DiamondCard, LiquidDiamondButton, SimBadge } from "@/components/diamond";
import { SecurityNotice } from "@/components/shell/security-notice";
import { Wordmark } from "@/components/shell/wordmark";
import { googleConfigured } from "@/lib/auth/google";
import { getViewer } from "@/lib/auth/session";
import { demoLoginEnabled, isSimulation } from "@/lib/env";

export const metadata: Metadata = { title: "Entrar" };

const ERRORS: Record<string, string> = {
  google_no_configurado: "El acceso con Google aún no está configurado en este entorno.",
  demasiados_intentos: "Demasiados intentos. Espera unos minutos y vuelve a probar.",
};

const DEMO_ROLES = [
  { role: "member", title: "Amado", who: "Adrián", text: "Sus 33 experiencias, llamas, match, mensajes, colecciones y la red de Templos." },
  { role: "professional", title: "Amante", who: "Valeria Noir", text: "Panel de control de Diosas, sus 33 experiencias, llamas, reservado y agentes de IA." },
  { role: "admin", title: "Administración", who: "AFRODITAS", text: "Moderación, usuarios, auditoría, Templos y panel de dirección." },
  { role: "member-oro", title: "Amado con Oro", who: "Mateo", text: "Lo que ve quien tiene el paquete Oro: la red de Templos, cerrada." },
  { role: "member-free", title: "Amado en modo gratis", who: "Iván", text: "Sin paquete: la invitación a El Portal Rojo, la escalera de paquetes y la publicidad de marcas." },
  { role: "temple", title: "Templo (club)", who: "Templo de Venus", text: "La cuenta de un club: su ficha, su logotipo y las Amantes que han aceptado figurar en su casa." },
] as const;

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getViewer()) redirect("/feed");
  const { error } = await searchParams;
  const google = googleConfigured();

  return (
    <main id="contenido" className="ld-gutter mx-auto flex min-h-dvh max-w-xl flex-col justify-center py-10">
      <Wordmark size="lg" tagline />
      <h1 className="display mt-8 text-5xl sm:text-6xl">
        Entra a tu <span className="display-italic plasma-text">cuenta</span>
      </h1>
      <p className="mt-3 text-[var(--ink-soft)]">
        Se entra con tu cuenta de Google, sin contraseñas nuevas. Nadie ve tu nombre real ni tu correo: en tu perfil solo aparece el alias
        que tú elijas.
      </p>

      {error && (
        <p role="alert" className="ld-chip mt-5" data-wrap data-tone="warn">
          {ERRORS[error] ?? error}
        </p>
      )}

      <DiamondCard className="mt-7 p-5 sm:p-6" plasma="live">
        {google ? (
          <a href="/api/auth/google" className="ld-btn ld-plasma w-full" data-variant="primary">
            <span className="ld-facet" aria-hidden="true" />
            <span className="relative">Continuar con Google</span>
          </a>
        ) : (
          <>
            <button className="ld-btn w-full" disabled aria-describedby="google-off">
              Continuar con Google
            </button>
            <p id="google-off" className="mt-3 text-sm text-[var(--ink-soft)]">
              {isSimulation
                ? "En la demostración el botón de Google está apagado a propósito: aquí no entra la cuenta de nadie real. Se enciende cuando la plataforma tenga su base de datos (DATABASE_URL) y el cliente OAuth de Google en Vercel."
                : "El botón de Google todavía no está activado aquí. Para quien administra el sitio: falta configurar el cliente OAuth de Google (GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET) en Vercel."}
            </p>
          </>
        )}
        <p className="mt-4 text-xs text-[var(--ink-faint)]">
          Google nos dice que la cuenta es tuya, pero no tu edad. Por eso el perfil de una Amante no lo ve nadie hasta que moderación
          comprueba su edad con un documento.
        </p>
      </DiamondCard>

      <SecurityNotice className="mt-6" />

      {demoLoginEnabled && (
        <section className="mt-8" aria-labelledby="demo-h">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="demo-h" className="eyebrow">
              Recorrido de demostración
            </h2>
            <SimBadge />
          </div>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">
            Entra con un perfil de ejemplo para ver la app por dentro. Las cuentas y los datos son ficticios: nada de lo que hagas aquí llega
            a personas reales.
          </p>
          <div className="mt-4 grid gap-3">
            {DEMO_ROLES.map((d) => (
              <form key={d.role} action="/api/auth/demo" method="post">
                <input type="hidden" name="role" value={d.role} />
                <LiquidDiamondButton type="submit" className="!h-auto w-full !justify-start !whitespace-normal !rounded-3xl !px-5 !py-4 text-left">
                  <span className="block">
                    <span className="block text-base">
                      {d.title} <span className="font-normal text-[var(--ink-soft)]">· {d.who}</span>
                    </span>
                    <span className="block text-sm font-normal text-[var(--ink-soft)]">{d.text}</span>
                  </span>
                </LiquidDiamondButton>
              </form>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
