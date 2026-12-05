"use client";

import { Flame, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { answerFlameAction, lightFlameAction, quenchFlameAction } from "@/app/experience-actions";
import { LiquidDiamondButton, useNotify } from "@/components/diamond";

type State = "none" | "lit" | "match";

/** El Amado enciende (o apaga) su llama hacia una Amante. Con match, lleva a la conversación. */
export function FlameButton({ alias, name, state, conversationId, size }: { alias: string; name: string; state: State; conversationId: string | null; size?: "sm" }) {
  const notify = useNotify();
  const router = useRouter();
  const [now, setNow] = useState<State>(state);
  const [pending, start] = useTransition();

  if (now === "match") {
    return (
      <Link href={conversationId ? `/mensajes/${conversationId}` : "/mensajes"} className="ld-btn ld-ember" data-size={size}>
        <MessageCircle className="h-4 w-4" aria-hidden="true" /> Match · Escribirle
      </Link>
    );
  }
  const lit = now === "lit";
  const act = () =>
    start(async () => {
      const res = lit ? await quenchFlameAction(alias) : await lightFlameAction(alias);
      if (!res.ok) return notify({ title: lit ? "No se apagó" : "No se encendió", body: res.error });
      setNow(lit ? "none" : "lit");
      notify(lit ? { title: "Llama apagada" } : { title: "Llama encendida", body: `${name} verá en qué coincidís. Si corresponde, hay match.` });
      router.refresh();
    });
  return (
    <LiquidDiamondButton type="button" variant={lit ? "glass" : "primary"} size={size} onClick={act} disabled={pending} aria-pressed={lit}>
      <Flame className="h-4 w-4" aria-hidden="true" /> {lit ? "Llama encendida · Apagar" : "Encender llama"}
    </LiquidDiamondButton>
  );
}

/** La Amante corresponde a una llama: hay match y se abre la conversación. */
export function AnswerFlameButton({ memberId, name }: { memberId: string; name: string }) {
  const notify = useNotify();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <LiquidDiamondButton
      type="button"
      variant="primary"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await answerFlameAction(memberId);
          if (!res.ok) return notify({ title: "No se pudo corresponder", body: res.error });
          notify({ title: `Match con ${name}`, body: "Conversación abierta." });
          router.push(`/mensajes/${res.conversationId}`);
        })
      }
    >
      <Flame className="h-4 w-4" aria-hidden="true" /> Corresponder
    </LiquidDiamondButton>
  );
}
