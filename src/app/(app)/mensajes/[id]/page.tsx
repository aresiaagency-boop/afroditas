import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DiamondAvatar } from "@/components/diamond";
import { Chat } from "@/components/social/chat";
import { requireViewer } from "@/lib/auth/session";
import { getConversation } from "@/lib/repos/messaging";

export const metadata: Metadata = { title: "Conversación" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const conv = await getConversation(id, viewer.id);
  if (!conv) notFound();

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center gap-3">
        <Link href="/mensajes" className="ld-btn" data-variant="ghost" data-size="icon" aria-label="Volver a mensajes">
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <DiamondAvatar seed={conv.other.alias} name={conv.other.displayName} size={44} />
        <div>
          <h1 className="display text-2xl leading-tight">{conv.other.displayName}</h1>
          <Link href={`/perfil/${conv.other.alias}`} className="text-sm text-[var(--ink-soft)] underline-offset-4 hover:underline">
            @{conv.other.alias}
          </Link>
        </div>
      </div>
      <div className="ld-hairline mt-4" />
      <Chat conversationId={conv.id} messages={conv.messages} otherName={conv.other.displayName} canDraft={viewer.role === "professional" && conv.proId === viewer.id} />
    </div>
  );
}
