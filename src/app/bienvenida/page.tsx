import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GlassNotificationProvider } from "@/components/diamond";
import { WelcomeForm } from "@/components/experiences/welcome-form";
import { Wordmark } from "@/components/shell/wordmark";
import { requireViewer } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Bienvenida" };

export default async function WelcomePage() {
  const viewer = await requireViewer();
  if (viewer.onboarded) redirect("/afinidades");
  return (
    <GlassNotificationProvider>
      <main id="contenido" className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center px-5 py-10">
        <Wordmark size="lg" tagline />
        <h1 className="display mt-8 text-5xl sm:text-6xl">
          ¿Amante o <span className="display-italic plasma-text">Amado</span>?
        </h1>
        <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
          En AFRODITAS quien ofrece la experiencia es la Amante y quien la busca es el Amado. Elige una vez; después marcarás tus 33.
        </p>
        <div className="ld-fold mt-8 p-6">
          <WelcomeForm />
        </div>
      </main>
    </GlassNotificationProvider>
  );
}
