import type { Metadata } from "next";
import Link from "next/link";
import { DiamondAvatar, ShineTitle, toneForRole } from "@/components/diamond";
import { requireViewer } from "@/lib/auth/session";
import { listConversations } from "@/lib/repos/messaging";
import { timeAgo } from "@/lib/types";
import { requestNow } from "@/lib/now";

export const metadata: Metadata = { title: "Mensajes" };

export default async function MessagesPage() {
  const viewer = await requireViewer();
  const conversations = await listConversations(viewer.id);
  const now = requestNow();

  return (
    <div className="mx-auto max-w-2xl">
      <ShineTitle tone={toneForRole(viewer.role)} className="text-5xl">
        Mensajes
      </ShineTitle>
      <p className="mt-3 text-[var(--ink-soft)]">Aquí están tus chats. Cada uno es privado: solo lo leéis tú y la otra persona.</p>
      {conversations.length === 0 ? (
        <p className="py-14 text-center text-[var(--ink-soft)]">
          {viewer.role === "member" ? (
            <>
              Todavía no tienes ningún chat. Se abre uno cuando una Amante corresponde a tu llama, o cuando entras en su perfil desde{" "}
              <Link href="/explorar" className="underline">Explorar</Link> y pulsas «Enviar mensaje».
            </>
          ) : viewer.role === "professional" ? (
            "Todavía no tienes ningún chat. Se abre uno cuando correspondes a una llama o cuando un Amado te escribe."
          ) : (
            "Todavía no tienes ningún chat. Aparecerán aquí cuando alguien te escriba."
          )}
        </p>
      ) : (
        <ul className="ld-stack mt-6">
          {conversations.map((c) => (
            <li key={c.id}>
              <Link href={`/mensajes/${c.id}`} className="flex items-center gap-3 rounded-3xl p-3 ring-1 ring-white/10 transition-colors hover:bg-white/5 sm:gap-4">
                <DiamondAvatar seed={c.otherAlias} name={c.otherName} size={54} ring={c.unread ? "plasma" : "none"} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className={`min-w-0 [overflow-wrap:anywhere] ${c.unread ? "font-bold" : "font-semibold"}`}>{c.otherName}</span>
                    <time dateTime={c.lastAt} className="flex-none text-xs text-[var(--ink-faint)]">{timeAgo(c.lastAt, now)}</time>
                  </span>
                  <span className={`block truncate text-sm ${c.unread ? "text-[var(--ink)]" : "text-[var(--ink-soft)]"}`} data-excerpt>{c.lastBody || "Conversación abierta"}</span>
                </span>
                {c.unread > 0 && (
                  <span className="data grid h-6 min-w-6 place-items-center rounded-full bg-[#ff2800] px-1.5 text-xs font-bold text-white">
                    <span className="sr-only">Sin leer: </span>
                    {c.unread}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
