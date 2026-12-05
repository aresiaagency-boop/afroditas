import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DiamondCard, LiquidDiamondButton, SimBadge } from "@/components/diamond";
import { Wordmark } from "@/components/shell/wordmark";
import { googleConfigured } from "@/lib/auth/google";
import { getViewer } from "@/lib/auth/session";
import { demoLoginEnabled } from "@/lib/env";

export const metadata: Metadata = { title: "Entrar" };

const ERRORS: Record<string, string> = {
  google_no_configurado: "El acceso con Google aún no está configurado en este entorno.",
  demasiados_intentos: "Demasiados intentos. Espera unos minutos y vuelve a probar.",
};

const DEMO_ROLES = [
  { role: "member", title: "Amado", who: "Adrián", text: "Sus 33, llamas, match, mensajes y colecciones." },
  { role: "professional", title: "Amante", who: "Valeria Noir", text: "Mission Control, sus 33, llamas, reservado y agentes de IA." },
  { role: "admin", title: "Administración", who: "AFRODITAS", text: "Moderación, usuarios, auditoría e integraciones." },
] as const;

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getViewer()) redirect("/feed");
  const { error } = await searchParams;
  const google = googleConfigured();

  return (
    <main id="contenido" className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-5 py-10">
      <Wordmark size="lg" tagline />
      <h1 className="display mt-8 text-5xl sm:text-6xl">
        Entra a tu <span className="display-italic plasma-text">cuenta</span>
      </h1>
      <p className="mt-3 text-[var(--ink-soft)]">Tu identidad de acceso es privada: en tu perfil solo se ve el alias que elijas.</p>

      {error && (
        <p role="alert" className="ld-chip mt-5 !whitespace-normal !rounded-2xl !px-4 !py-3" data-tone="warn">
          {ERRORS[error] ?? error}
        </p>
      )}

      <DiamondCard className="mt-7 p-6" plasma="live">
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
              Falta configurar el cliente OAuth de Google (GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET) en Vercel.
            </p>
          </>
        )}
        <p className="mt-4 text-xs text-[var(--ink-faint)]">
          Entrar con Google identifica tu cuenta, pero no acredita tu edad. Las Amantes pasan además una verificación
          independiente antes de publicar.
        </p>
      </DiamondCard>

      {demoLoginEnabled && (
        <section className="mt-8" aria-labelledby="demo-h">
          <div className="flex items-center gap-3">
            <h2 id="demo-h" className="eyebrow">
              Recorrido de demostración
            </h2>
            <SimBadge />
          </div>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">Cuentas y datos ficticios. Nada de lo que hagas aquí llega a personas reales.</p>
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
