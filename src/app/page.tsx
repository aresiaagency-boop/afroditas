import { Landing } from "@/components/shell/landing";

/**
 * Portada sin sesión: estática, la sirve la red de distribución sin arrancar ninguna función.
 * Quien trae cookie de sesión recibe `/portada` (reescritura en `next.config.ts`), con sus rótulos.
 */
export default function LandingPage() {
  return <Landing viewer={false} />;
}
