"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const TABS = [
  ["/studio", "Panel de control de Diosas"],
  ["/studio/perfil", "Tu perfil"],
  ["/studio/agentes", "Agentes de IA"],
  ["/studio/contenido", "Contenido"],
  ["/studio/reservado", "Reservado"],
  ["/studio/comisiones", "Comisiones"],
  ["/studio/finanzas", "Tus Finanzas"],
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

  // Una pestaña sigue marcada en sus páginas de dentro (la puerta de Tus Finanzas, por ejemplo).
  const here = (href: string) => pathname === href || (href !== "/studio" && pathname.startsWith(`${href}/`));

  return (
    <nav ref={strip} aria-label="Secciones del Panel de control de Diosas" className="ld-strip" data-scroll-strip>
      {TABS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={here(href) ? "page" : undefined} className="ld-chip" data-tone={here(href) ? "live" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
