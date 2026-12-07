import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { GlassNotificationProvider } from "@/components/diamond";
import { ADULT_COOKIE, requireViewer } from "@/lib/auth/session";

/**
 * El palacio de El Portal Rojo tiene su propia casa: ni la cabecera ni la barra del resto de la app.
 * Aquí solo se comprueba lo común (sesión, mayoría de edad, bienvenida hecha, y que no sea administración);
 * el pase del palacio lo pide cada página con `requirePalace()`, salvo la puerta, que es donde se obtiene.
 */
export default async function PalaceLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  if ((await cookies()).get(ADULT_COOKIE)?.value !== "1") redirect("/");
  if (!viewer.onboarded) redirect("/bienvenida");
  if (viewer.role === "admin") redirect("/feed?denegado=1");
  return (
    <GlassNotificationProvider>
      <div className="palacio">{children}</div>
    </GlassNotificationProvider>
  );
}
