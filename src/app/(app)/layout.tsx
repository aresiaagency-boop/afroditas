import { Bell, Bookmark, Compass, Flame, House, LayoutDashboard, MessageCircle, Settings, ShieldCheck } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/actions";
import { DiamondAvatar, FloatingDock, GlassNotificationProvider, SimBadge, type DockItem } from "@/components/diamond";
import { Wordmark } from "@/components/shell/wordmark";
import { ADULT_COOKIE, requireViewer } from "@/lib/auth/session";
import { isSimulation } from "@/lib/env";
import { countUnread } from "@/lib/repos/social";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  if ((await cookies()).get(ADULT_COOKIE)?.value !== "1") redirect("/");
  if (!viewer.onboarded) redirect("/bienvenida");
  const unread = await countUnread(viewer.id);

  const icon = "h-[1.35rem] w-[1.35rem]";
  const items: DockItem[] = [
    { href: "/feed", label: "Inicio", icon: <House className={icon} aria-hidden="true" /> },
    { href: "/explorar", label: "Explorar", icon: <Compass className={icon} aria-hidden="true" /> },
  ];
  if (viewer.role !== "admin") items.push({ href: "/llamas", label: "Llamas", icon: <Flame className={icon} aria-hidden="true" /> });
  items.push({ href: "/mensajes", label: "Mensajes", icon: <MessageCircle className={icon} aria-hidden="true" />, badge: unread.messages });
  // En el dock cabe un rótulo corto; el nombre completo va en `ariaLabel`.
  if (viewer.role === "professional") items.push({ href: "/studio", label: "Panel", ariaLabel: "Panel de control de Diosas", icon: <LayoutDashboard className={icon} aria-hidden="true" /> });
  if (viewer.role === "member") items.push({ href: "/colecciones", label: "Guardado", icon: <Bookmark className={icon} aria-hidden="true" /> });
  if (viewer.role === "admin") items.push({ href: "/admin", label: "Admin", icon: <ShieldCheck className={icon} aria-hidden="true" /> });
  items.push({ href: "/ajustes", label: "Ajustes", icon: <Settings className={icon} aria-hidden="true" /> });

  return (
    <GlassNotificationProvider>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#100710cc] backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Wordmark href="/feed" />
            {isSimulation && (
              <SimBadge>
                <span className="lg:hidden">Demo</span>
                <span className="hidden lg:inline">Simulación</span>
              </SimBadge>
            )}
          </div>
          <div className="flex items-center gap-1.5">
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
            {viewer.role !== "admin" && (
              <Link href="/redoor" className="ld-btn hidden lg:inline-flex" data-variant="ghost" data-size="sm">
                Redoor
              </Link>
            )}
            <Link href="/notificaciones" className="ld-btn relative" data-variant="ghost" data-size="icon" aria-label={`Notificaciones${unread.notifications ? `, ${unread.notifications} sin leer` : ""}`}>
              <Bell className="h-5 w-5" aria-hidden="true" />
              {unread.notifications > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-[#ff2800] ring-2 ring-[#100710]" aria-hidden="true" />}
            </Link>
            <Link href={viewer.role === "professional" ? `/perfil/${viewer.alias}` : "/ajustes"} aria-label={`Tu cuenta: ${viewer.displayName}`}>
              <DiamondAvatar seed={viewer.alias} name={viewer.displayName} size={36} />
            </Link>
            <form action={logout} className="hidden sm:block">
              <button className="ld-btn" data-variant="ghost" data-size="sm" type="submit">
                Salir
              </button>
            </form>
          </div>
        </div>
      </header>
      <main id="contenido" className="mx-auto max-w-6xl px-4 pb-32 pt-6">
        {children}
      </main>
      <FloatingDock items={items} />
    </GlassNotificationProvider>
  );
}
