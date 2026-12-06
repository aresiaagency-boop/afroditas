import type { Metadata, Viewport } from "next";
import { PauseOffscreen } from "@/components/shell/pause-offscreen";
import { VISITOR_STATE_SCRIPT } from "@/lib/auth/cookies";
import { displayLatin, monoLatin, sansLatin } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "AFRODITAS · Red social para adultos", template: "%s · AFRODITAS" },
  description: "Red social privada para adultos: Amantes independientes, 33 experiencias eróticas y de compañía, y Amados que coinciden con ellas.",
  robots: { index: false, follow: false },
  other: { rating: "RTA-5042-1996-1400-1577-RTA" },
  appleWebApp: { capable: true, title: "AFRODITAS", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#100710",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // El guion del <head> añade `data-adult` antes de hidratar: React no debe tomarlo por un desajuste.
    <html lang="es" className={`${sansLatin.variable} ${displayLatin.variable} ${monoLatin.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: VISITOR_STATE_SCRIPT }} />
      </head>
      <body>
        <a href="#contenido" className="sr-only-focusable ld-chip fixed left-3 top-3 z-[100]">
          Saltar al contenido
        </a>
        <div className="pave" aria-hidden="true" />
        <div className="relative z-[1]">{children}</div>
        <PauseOffscreen />
      </body>
    </html>
  );
}
