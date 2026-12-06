import { Landing } from "@/components/shell/landing";
import { getViewer } from "@/lib/auth/session";

/**
 * La misma portada para quien trae cookie de sesión: `next.config.ts` reescribe `/` hacia aquí.
 * Es dinámica porque comprueba la sesión en servidor; si la cookie no vale, sale la portada de siempre.
 */
export default async function SignedInLandingPage() {
  return <Landing viewer={!!(await getViewer())} />;
}
