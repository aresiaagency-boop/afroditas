import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DiamondAvatar, Fold, Polaris, shineClass, toneForRole } from "@/components/diamond";
import { Memory } from "@/components/experiences/memory";
import { Chat } from "@/components/social/chat";
import { requireViewer } from "@/lib/auth/session";
import { EXPERIENCES, getExperience } from "@/lib/experiences/catalog";
import { requestNow } from "@/lib/now";
import { listEncounters, sharedInConversation } from "@/lib/repos/experiences";
import { getConversation } from "@/lib/repos/messaging";
import { conformitiesGiven } from "@/lib/repos/trust";

export const metadata: Metadata = { title: "Conversación" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  // Las cuatro lecturas comprueban por su cuenta que quien mira participa en la conversación: van a la vez.
  const [conv, ctx, encounters, given] = await Promise.all([getConversation(id, viewer.id), sharedInConversation(id, viewer.id), listEncounters(id, viewer.id), conformitiesGiven(id, viewer.id)]);
  if (!conv) notFound();
  const confirmed = new Set(given);
  const shared = ctx?.shared ?? [];
  const isAmante = conv.proId === viewer.id;
  const tone = toneForRole(viewer.role);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center gap-3">
        <Link href="/mensajes" className="ld-btn" data-variant="ghost" data-size="icon" aria-label="Volver a mensajes">
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        {/* Foto, nombre y alias son un solo enlace al perfil: un objetivo grande en vez de un alias de 19 px de alto. */}
        <Link href={`/perfil/${conv.other.alias}`} className="group flex min-w-0 flex-1 items-center gap-3">
          <DiamondAvatar seed={conv.other.alias} name={conv.other.displayName} size={44} />
          <div className="min-w-0">
            <h1 className="display text-2xl leading-tight">
              <span className={shineClass(tone)}>{conv.other.displayName}</span>
              {tone === "amado" && <Polaris />}
            </h1>
            <span className="block text-sm text-[var(--ink-soft)] underline-offset-4 [overflow-wrap:anywhere] group-hover:underline">@{conv.other.alias}</span>
          </div>
        </Link>
      </div>
      <div className="ld-stack mt-4">
        {/* Los dos pliegues del chat llevan el título grande y en verde: son lo que hace vuestra esta conversación. */}
        <Fold
          shine="safe"
          tone={shared.length ? "ferrari" : "lilac"}
          title="Lo que os une"
          hint={shared.length ? "Las experiencias que elegisteis los dos" : "Aún no coincidís en ninguna de las 33 experiencias"}
          value={shared.length}
          name="conv"
        >
          {shared.length === 0 ? (
            <p className="text-[var(--ink-soft)]">
              Aquí salen las experiencias que habéis marcado los dos. Cuando coincidáis en alguna de{" "}
              <Link href="/afinidades" className="underline underline-offset-4">Las 33 experiencias</Link>, aparecerá aquí.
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
        <Fold
          shine="safe"
          tone="pink"
          title="Memoria de encuentros"
          hint={encounters[0] ? `Último: ${encounters[0].title}` : "Tus notas privadas de cada cita. Solo las ves tú"}
          value={encounters.length}
          name="conv"
        >
          <p className="pb-4 text-sm text-[var(--ink-soft)]">
            Memoria de encuentros: un apunte por cada vez que os veis. {isAmante ? "Lo guardas tú después de la cita." : "Lo guarda ella después de la cita."}{" "}
            Cada uno escribe su propia nota y la otra persona no la ve. Después, cada uno confirma en privado cómo fue: eso cuenta en la puntuación de
            confianza del otro, y no cuenta cuántas veces os habéis visto.
          </p>
          <Memory
            conversationId={conv.id}
            canCreate={isAmante}
            today={new Date(requestNow()).toISOString().slice(0, 10)}
            options={EXPERIENCES.map((x) => ({ id: x.id, name: x.name }))}
            entries={encounters.map((e) => ({ id: e.id, title: e.title, happenedOn: e.happenedOn, myNote: e.myNote, confirmed: confirmed.has(e.id), experienceName: e.experienceId ? (getExperience(e.experienceId)?.name ?? null) : null }))}
          />
        </Fold>
      </div>
      <div className="ld-hairline mt-4" />
      <Chat conversationId={conv.id} messages={conv.messages} otherName={conv.other.displayName} canDraft={viewer.role === "professional" && conv.proId === viewer.id} />
    </div>
  );
}
