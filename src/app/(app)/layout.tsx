import { Bookmark, Compass, Flame, House, LayoutDashboard, MessageCircle, Settings, ShieldCheck } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { logout } from "@/app/actions";
import { DiamondAvatar, FloatingDock, GlassNotificationProvider, SimBadge, type DockItem } from "@/components/diamond";
import { NotificationsLink, UnreadMessagesBadge, UnreadNotificationsLink } from "@/components/shell/unread";
import { Wordmark } from "@/components/shell/wordmark";
import { ADULT_COOKIE, requireViewer } from "@/lib/auth/session";
import { isSimulation } from "@/lib/env";
import { countUnread } from "@/lib/repos/social";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  if ((await cookies()).get(ADULT_COOKIE)?.value !== "1") redirect("/");
  if (!viewer.onboarded) redirect("/bienvenida");
  // Sin `await`: el recuento se resuelve mientras la página pide sus propios datos (ver `shell/unread.tsx`).
  const unread = countUnread(viewer.id);

  const icon = "h-[1.35rem] w-[1.35rem]";
  const items: DockItem[] = [
    { href: "/feed", label: "Inicio", icon: <House className={icon} aria-hidden="true" /> },
    { href: "/explorar", label: "Explorar", icon: <Compass className={icon} aria-hidden="true" /> },
  ];
  if (viewer.role !== "admin") items.push({ href: "/llamas", label: "Llamas", icon: <Flame className={icon} aria-hidden="true" /> });
  items.push({ href: "/mensajes", label: "Mensajes", icon: <><MessageCircle className={icon} aria-hidden="true" /><Suspense fallback={null}><UnreadMessagesBadge unread={unread} /></Suspense></> });
  // En el dock cabe un rótulo corto; el nombre completo va en `ariaLabel`.
  if (viewer.role === "professional") items.push({ href: "/studio", label: "Panel", ariaLabel: "Panel de control de Diosas", icon: <LayoutDashboard className={icon} aria-hidden="true" /> });
  if (viewer.role === "member") items.push({ href: "/colecciones", label: "Guardado", icon: <Bookmark className={icon} aria-hidden="true" /> });
  if (viewer.role === "admin") items.push({ href: "/admin", label: "Admin", icon: <ShieldCheck className={icon} aria-hidden="true" /> });
  items.push({ href: "/ajustes", label: "Ajustes", icon: <Settings className={icon} aria-hidden="true" /> });

  return (
    <GlassNotificationProvider>
      <header className="ld-topbar sticky top-0 z-40 border-b border-white/10 bg-[#100710cc] backdrop-blur-xl">
        <div className="ld-topbar-in mx-auto max-w-6xl">
          <div className="flex min-w-0 items-center gap-3">
            {/* En móvil no caben la marca y el chip en la misma línea: «Demo» va bajo la marca. */}
            <Wordmark href="/feed" note={isSimulation ? "Demo" : undefined} />
            {isSimulation && (
              <span className="hidden sm:contents">
                <SimBadge>
                  <span className="lg:hidden">Demo</span>
                  <span className="hidden lg:inline">Simulación</span>
                </SimBadge>
              </span>
            )}
          </div>
          <div className="flex flex-none items-center gap-2">
            {viewer.role !== "admin" && (
              <Link href="/afinidades" className="ld-btn hidden sm:inline-flex" data-variant="ghost" data-size="sm" aria-label="Las 33 experiencias">
                {/* Con la letra grande el rótulo completo solo cabe en escritorio. */}
                <span className="lg:hidden" aria-hidden="true">33 experiencias</span>
                <span className="hidden lg:inline" aria-hidden="true">Las 33 experiencias</span>
              </Link>
            )}
            <Link href="/diosas" className="ld-btn hidden md:inline-flex" data-variant="ghost" data-size="sm">
              Las Diosas
            </Link>
            {viewer.role === "member" && (
              <Link href="/cupido" className="ld-btn hidden lg:inline-flex" data-variant="ghost" data-size="sm">
                Cupido
              </Link>
            )}
            <Link href="/templos" className="ld-btn hidden lg:inline-flex" data-variant="ghost" data-size="sm">
              Templos
            </Link>
            {viewer.role !== "admin" && (
              <Link href="/portal-rojo" className="ld-btn hidden lg:inline-flex" data-variant="ghost" data-size="sm">
                <span className="shine shine-fuego">El Portal Rojo</span>
              </Link>
            )}
            <Suspense fallback={<NotificationsLink />}>
              <UnreadNotificationsLink unread={unread} />
            </Suspense>
            <Link href={viewer.role === "professional" ? `/perfil/${viewer.alias}` : "/ajustes"} className="ld-avatar-link" aria-label={`Tu cuenta: ${viewer.displayName}`}>
              <DiamondAvatar seed={viewer.alias} name={viewer.displayName} size={44} />
            </Link>
            <form action={logout} className="hidden sm:block">
              <button className="ld-btn" data-variant="ghost" data-size="sm" type="submit">
                Salir
              </button>
            </form>
          </div>
        </div>
      </header>
      <main id="contenido" className="ld-main mx-auto max-w-6xl">
        {children}
      </main>
      <FloatingDock items={items} />
    </GlassNotificationProvider>
  );
}
