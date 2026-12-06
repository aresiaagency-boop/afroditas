import { Bell } from "lucide-react";
import Link from "next/link";

export type Unread = { notifications: number; messages: number };

/**
 * Avisos sin leer de la cabecera y de la barra inferior. Reciben la consulta ya en marcha (una promesa) y
 * se pintan dentro de un `<Suspense>`: así el recuento no retrasa a la página, que pide sus datos a la vez.
 */
export async function UnreadMessagesBadge({ unread }: { unread: Promise<Unread> }) {
  const { messages } = await unread;
  if (!messages) return null;
  return (
    <span className="data absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#ff2800] px-1 text-[0.6rem] font-bold text-white">
      <span className="sr-only">Sin leer: </span>
      {messages > 9 ? "9+" : messages}
    </span>
  );
}

/** La campana. `count` a cero es también lo que se ve mientras llega el recuento. */
export function NotificationsLink({ count = 0 }: { count?: number }) {
  return (
    <Link href="/notificaciones" className="ld-btn relative" data-variant="ghost" data-size="icon" aria-label={`Notificaciones${count ? `, ${count} sin leer` : ""}`}>
      <Bell className="h-5 w-5" aria-hidden="true" />
      {count > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-[#ff2800] ring-2 ring-[#100710]" aria-hidden="true" />}
    </Link>
  );
}

export async function UnreadNotificationsLink({ unread }: { unread: Promise<Unread> }) {
  return <NotificationsLink count={(await unread).notifications} />;
}
