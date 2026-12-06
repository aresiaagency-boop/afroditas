"use client";

import { Flame, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { runAgentAction, sendMessageAction } from "@/app/actions";
import { suggestSparks } from "@/app/experience-actions";
import { LiquidDiamondButton, useNotify } from "@/components/diamond";

type Msg = { id: string; mine: boolean; body: string; aiDrafted: boolean; createdAt: string };

export function Chat({ conversationId, messages, otherName, canDraft }: { conversationId: string; messages: Msg[]; otherName: string; canDraft: boolean }) {
  const router = useRouter();
  const notify = useNotify();
  const [text, setText] = useState("");
  const [fromAi, setFromAi] = useState(false);
  const [sparks, setSparks] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  // Tiempo casi real: se vuelve a pedir la conversación al servidor cada 5 s.
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 5000);
    return () => clearInterval(t);
  }, [router]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    if (body.includes("[ella decide")) return notify({ title: "Completa el borrador", body: "Sustituye los huecos [ella decide…] por tu respuesta antes de enviar." });
    start(async () => {
      const res = await sendMessageAction(conversationId, body, fromAi);
      if (!res.ok) return notify({ title: "Mensaje no enviado", body: res.error });
      setText("");
      setFromAi(false);
      router.refresh();
    });
  };

  // Chispas: Hermes propone frases a partir de lo que ambos eligieron. Nada se envía solo.
  const spark = () => {
    if (sparks.length) return setSparks([]);
    start(async () => {
      const res = await suggestSparks(conversationId);
      if (!res.ok) return notify({ title: "Sin chispas ahora", body: res.error });
      setSparks(res.sparks);
    });
  };

  const draft = () => {
    const last = [...messages].reverse().find((m) => !m.mine);
    if (!last) return notify({ title: "Nada que responder", body: `${otherName} aún no te ha escrito.` });
    start(async () => {
      const res = await runAgentAction("hermes", `Redacta un borrador de respuesta a este mensaje de ${otherName}: «${last.body}»`);
      if (!res.ok) return notify({ title: "Hermes no pudo redactar", body: res.error });
      setText(res.output.replace(/^Borrador \(IA\)[^\n]*\n/, "").trim());
      setFromAi(true);
    });
  };

  return (
    <div className="flex min-h-[60dvh] flex-col">
      <ol className="ld-stack flex-1 content-start py-4" aria-label={`Conversación con ${otherName}`}>
        {messages.length === 0 && <li className="py-10 text-center text-[var(--ink-soft)]">Escribe el primer mensaje.</li>}
        {messages.map((m) => (
          <li key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[82%] rounded-3xl px-4 py-2.5 ${m.mine ? "rounded-br-lg text-white" : "rounded-bl-lg bg-white/10 ring-1 ring-white/15"}`}
              style={m.mine ? { background: "linear-gradient(120deg,#a8001b,#a8006e 55%,#6a35bd)" } : undefined}
            >
              <p className="whitespace-pre-line [overflow-wrap:anywhere]">{m.body}</p>
              <p className={`mt-1 flex items-center gap-1.5 text-[0.68rem] ${m.mine ? "text-white/80" : "text-[var(--ink-faint)]"}`}>
                <time dateTime={m.createdAt}>{new Date(m.createdAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</time>
                {m.aiDrafted && (
                  <span className="inline-flex items-center gap-1">
                    · <Sparkles className="h-3 w-3" aria-hidden="true" /> Redactado con IA, revisado por ella
                  </span>
                )}
              </p>
            </div>
          </li>
        ))}
        <div ref={endRef} />
      </ol>

      {/* El campo va en su propia barra, pegada sobre la barra inferior: los mensajes pasan por detrás de un fondo, no entre los botones. */}
      <form
        className="ld-above-dock ld-composer grid gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {sparks.length > 0 && (
          <div className="ld-fold p-3" role="group" aria-label="Chispas sugeridas por Hermes">
            <p className="eyebrow flex items-start gap-2">
              <span className="ld-beat mt-[0.4em]" style={{ ["--beat" as string]: "#ff2800" }} aria-hidden="true" />
              <span>Chispas de Hermes (IA) · frases para empezar. Elige una, cámbiala y envíala tú</span>
            </p>
            <ul className="mt-2 grid gap-2">
              {sparks.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    className="min-h-[var(--ctl)] w-full rounded-2xl bg-white/5 px-3.5 py-2.5 text-left text-sm ring-1 ring-white/10 transition hover:bg-white/10"
                    onClick={() => {
                      setText(s);
                      setSparks([]);
                      document.getElementById("chat-input")?.focus();
                    }}
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {fromAi && (
          <p className="ld-chip justify-self-start" data-wrap data-tone="ok">
            <Sparkles className="mt-[0.2em] h-3.5 w-3.5 flex-none" aria-hidden="true" /> Borrador de Hermes: revísalo antes de enviar
          </p>
        )}
        {/* Móvil: el campo ocupa todo el ancho y los botones van debajo, las ayudas a la izquierda y «Enviar» a la derecha. Desde `sm`, todo en una fila. */}
        <div className="flex flex-wrap items-end gap-2">
          <label htmlFor="chat-input" className="sr-only">
            Mensaje para {otherName}
          </label>
          <span className="ld-field ld-plasma min-w-0 basis-full !bg-[#1a0b22] sm:flex-1 sm:basis-0">
            <textarea
              id="chat-input"
              rows={fromAi ? 4 : 1}
              value={text}
              maxLength={2000}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder="Escribe tu mensaje"
            />
          </span>
          <LiquidDiamondButton type="button" size="icon" onClick={spark} disabled={pending} aria-expanded={sparks.length > 0} aria-label="Pedir una chispa a Hermes">
            <Flame className="h-5 w-5" aria-hidden="true" />
          </LiquidDiamondButton>
          {canDraft && (
            <LiquidDiamondButton type="button" size="icon" onClick={draft} disabled={pending} aria-label="Pedir un borrador a Hermes (IA)">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </LiquidDiamondButton>
          )}
          <LiquidDiamondButton type="submit" variant="primary" className="ml-auto" disabled={pending || !text.trim()}>
            Enviar
          </LiquidDiamondButton>
        </div>
      </form>
    </div>
  );
}
