import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";

/**
 * Administración no tiene llamas. La redirección va aquí, por encima de `loading.tsx`, para que siga
 * siendo una redirección HTTP y no un salto después de pintar el esqueleto.
 */
export default async function FlamesLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  if (viewer.role === "admin") redirect("/admin");
  return children;
}
