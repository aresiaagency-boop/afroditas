"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const TABS = [
  ["/studio", "Panel de control de Diosas"],
  ["/studio/agentes", "Agentes de IA"],
  ["/studio/contenido", "Contenido"],
  ["/studio/reservado", "Reservado"],
  ["/studio/comisiones", "Comisiones"],
  ["/studio/templos", "Templos"],
  ["/studio/conexiones", "Redes conectadas"],
] as const;

export function StudioTabs() {
  const pathname = usePathname();
  const strip = useRef<HTMLElement>(null);

  // En móvil la tira se desliza: la pestaña activa se centra sola para que nunca quede fuera de la pantalla.
  useEffect(() => {
    const nav = strip.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !current) return;
    const delta = current.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - current.offsetWidth) / 2;
    nav.scrollLeft += delta;
  }, [pathname]);

  return (
    <nav ref={strip} aria-label="Secciones del Panel de control de Diosas" className="ld-strip" data-scroll-strip>
      {TABS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className="ld-chip" data-tone={pathname === href ? "live" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
