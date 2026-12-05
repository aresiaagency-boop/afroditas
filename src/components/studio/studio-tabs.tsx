"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/studio", "Panel de control de Diosas"],
  ["/studio/agentes", "Agentes de IA"],
  ["/studio/contenido", "Contenido"],
  ["/studio/reservado", "Reservado"],
  ["/studio/conexiones", "Redes conectadas"],
] as const;

export function StudioTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Secciones del Panel de control de Diosas" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1">
      {TABS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className="ld-chip !px-4 !py-2 !text-sm" data-tone={pathname === href ? "live" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
