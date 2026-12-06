import type { Metadata } from "next";
import Link from "next/link";
import { markNotificationsRead } from "@/app/actions";
import { LiquidDiamondButton, ShineTitle, toneForRole } from "@/components/diamond";
import { requireViewer } from "@/lib/auth/session";
import { getNotifications } from "@/lib/repos/social";
import { timeAgo } from "@/lib/types";
import { requestNow } from "@/lib/now";

export const metadata: Metadata = { title: "Notificaciones" };

export default async function NotificationsPage() {
  const viewer = await requireViewer();
  const items = await getNotifications(viewer.id);
  const unread = items.filter((n) => !n.read_at).length;
  const now = requestNow();

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <ShineTitle tone={toneForRole(viewer.role)} className="text-4xl sm:text-5xl">
          Notificaciones
        </ShineTitle>
        {unread > 0 && (
          <form action={markNotificationsRead}>
            <LiquidDiamondButton type="submit" size="sm">
              Marcar todo como leído
            </LiquidDiamondButton>
          </form>
        )}
      </div>
      {items.length === 0 ? (
        <p className="py-16 text-center text-[var(--ink-soft)]">No hay nada nuevo. Aquí te avisamos de llamas, mensajes, seguidores y cambios en tu cuenta.</p>
      ) : (
        <ul className="ld-stack mt-6">
          {items.map((n) => {
            const iso = new Date(n.created_at).toISOString();
            const body = (
              <>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="flex min-w-0 items-baseline gap-2 font-semibold">
                    {!n.read_at && <span className="h-2 w-2 flex-none -translate-y-px rounded-full bg-[#ff2800]" aria-label="Sin leer" />}
                    <span className="min-w-0">{n.title}</span>
                  </span>
                  <time dateTime={iso} className="flex-none text-xs text-[var(--ink-faint)]">{timeAgo(iso, now)}</time>
                </span>
                {n.body && <span className="mt-0.5 block text-sm text-[var(--ink-soft)]">{n.body}</span>}
              </>
            );
            return (
              <li key={n.id}>
                {n.href ? (
                  <Link href={n.href} className="block rounded-3xl p-4 ring-1 ring-white/10 hover:bg-white/5">{body}</Link>
                ) : (
                  <div className="rounded-3xl p-4 ring-1 ring-white/10">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
