import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { logout } from "@/app/actions";
import { GlassNotificationProvider, SimBadge } from "@/components/diamond";
import { Wordmark } from "@/components/shell/wordmark";
import { ADULT_COOKIE, requireTemple } from "@/lib/auth/session";
import { isSimulation } from "@/lib/env";

/**
 * La cuenta de un club tiene su propia casa: ni la cabecera ni la barra del resto de la app, porque no es una
 * persona de la red. Desde aquí no se llega al feed, a los perfiles ni a los mensajes de nadie.
 */
export default async function TempleAccountLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireTemple();
  if ((await cookies()).get(ADULT_COOKIE)?.value !== "1") redirect("/");
  return (
    <GlassNotificationProvider>
      <header className="ld-topbar sticky top-0 z-40 border-b border-white/10 bg-[#100710cc] backdrop-blur-xl">
        <div className="ld-topbar-in mx-auto max-w-4xl">
          <div className="flex min-w-0 items-center gap-3">
            <Wordmark href="/templo" note={isSimulation ? "Demo" : undefined} />
            {isSimulation && (
              <span className="hidden sm:contents">
                <SimBadge />
              </span>
            )}
          </div>
          <form action={logout} className="flex min-w-0 items-center gap-3">
            <span className="hidden min-w-0 truncate text-sm text-[var(--ink-soft)] sm:inline">@{viewer.alias}</span>
            <button className="ld-btn" data-variant="ghost" data-size="sm" type="submit">
              Salir
            </button>
          </form>
        </div>
      </header>
      <main id="contenido" className="ld-main mx-auto max-w-4xl scroll-mt-[calc(var(--header-h)+0.75rem)]">
        {children}
      </main>
    </GlassNotificationProvider>
  );
}
