import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADULT_COOKIE, requireViewer } from "@/lib/auth/session";

/** Documentos para leer e imprimir (facturas y contrato): una hoja en blanco, sin la cabecera ni la barra de la app. */
export default async function DocumentLayout({ children }: { children: React.ReactNode }) {
  await requireViewer();
  if ((await cookies()).get(ADULT_COOKIE)?.value !== "1") redirect("/");
  return <>{children}</>;
}
