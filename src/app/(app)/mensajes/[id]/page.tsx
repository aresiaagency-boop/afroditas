import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DiamondAvatar, Fold } from "@/components/diamond";
import { Memory } from "@/components/experiences/memory";
import { Chat } from "@/components/social/chat";
import { requireViewer } from "@/lib/auth/session";
import { EXPERIENCES, getExperience } from "@/lib/experiences/catalog";
import { requestNow } from "@/lib/now";
import { listEncounters, sharedInConversation } from "@/lib/repos/experiences";
import { getConversation } from "@/lib/repos/messaging";

export const metadata: Metadata = { title: "Conversación" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const conv = await getConversation(id, viewer.id);
  if (!conv) notFound();
  const [ctx, encounters] = await Promise.all([sharedInConversation(conv.id, viewer.id), listEncounters(conv.id, viewer.id)]);
  const shared = ctx?.shared ?? [];
  const isAmante = conv.proId === viewer.id;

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
      <div className="mt-4 grid gap-2.5">
        <Fold tone={shared.length ? "ferrari" : "lilac"} title="Lo que os une" hint={shared.length ? "Experiencias que elegisteis los dos" : "Aún no coincidís en ninguna de las 33"} value={shared.length} name="conv">
          {shared.length === 0 ? (
            <p className="text-[var(--ink-soft)]">
              Cuando los dos marquéis la misma experiencia en <Link href="/afinidades" className="underline underline-offset-4">Las 33</Link>, aparecerá aquí.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {shared.map((id) => (
                <li key={id} className="ld-chip ld-ember">
                  {getExperience(id)?.name}
                </li>
              ))}
            </ul>
          )}
        </Fold>
        <Fold tone="pink" title="Memoria de encuentros" hint={encounters[0] ? `Último: ${encounters[0].title}` : "Lo ya vivido, para no perderlo"} value={encounters.length} name="conv">
          <Memory
            conversationId={conv.id}
            canCreate={isAmante}
            today={new Date(requestNow()).toISOString().slice(0, 10)}
            options={EXPERIENCES.map((x) => ({ id: x.id, name: x.name }))}
            entries={encounters.map((e) => ({ id: e.id, title: e.title, happenedOn: e.happenedOn, myNote: e.myNote, experienceName: e.experienceId ? (getExperience(e.experienceId)?.name ?? null) : null }))}
          />
        </Fold>
      </div>
      <div className="ld-hairline mt-4" />
      <Chat conversationId={conv.id} messages={conv.messages} otherName={conv.other.displayName} canDraft={viewer.role === "professional" && conv.proId === viewer.id} />
    </div>
  );
}
