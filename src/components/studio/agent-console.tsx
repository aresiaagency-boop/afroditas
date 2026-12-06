"use client";

import { useState, useTransition } from "react";
import { runAgentAction, setAgentTaskStatus } from "@/app/actions";
import { DiamondAvatar, DiamondCard, LiquidDiamondButton, ShineTitle, useNotify } from "@/components/diamond";
import { timeAgo } from "@/lib/types";

type Agent = { id: string; name: string; role: string; does: string; placeholder: string };
type Task = { id: string; agent: string; title: string; output: string; status: string; provider: string; createdAt: string };

const STATUS: Record<string, { label: string; tone?: string }> = {
  proposed: { label: "Por revisar", tone: "warn" },
  approved: { label: "Aprobada", tone: "ok" },
  dismissed: { label: "Descartada" },
};

export function AgentConsole({ agents, tasks, now }: { agents: Agent[]; tasks: Task[]; now: number }) {
  const notify = useNotify();
  const [selected, setSelected] = useState(agents[0]!.id);
  const [input, setInput] = useState("");
  const [pending, start] = useTransition();
  const agent = agents.find((a) => a.id === selected)!;
  const name = (id: string) => agents.find((a) => a.id === id)?.name ?? id;

  const run = () =>
    start(async () => {
      const res = await runAgentAction(selected, input);
      if (!res.ok) return notify({ title: `${agent.name} no pudo responder`, body: res.error });
      setInput("");
      notify({ title: `${agent.name} dejó una propuesta`, body: "Revísala abajo antes de usarla." });
    });

  const setStatus = (id: string, status: "approved" | "dismissed") =>
    start(async () => {
      const res = await setAgentTaskStatus(id, status);
      if (!res.ok) notify({ title: "No se pudo actualizar", body: res.error });
    });

  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
      <div>
        <ul className="grid gap-2" role="radiogroup" aria-label="Elige un agente">
          {agents.map((a) => (
            <li key={a.id}>
              <button
                role="radio"
                aria-checked={a.id === selected}
                onClick={() => setSelected(a.id)}
                className={`flex w-full items-center gap-3 rounded-3xl p-3 text-left ring-1 transition-colors ${a.id === selected ? "bg-white/10 ring-2 ring-[#ff1493]" : "ring-white/10 hover:bg-white/5"}`}
              >
                <DiamondAvatar seed={`agent-${a.id}`} name={a.name} size={46} ring={a.id === selected ? "plasma" : "none"} />
                <span className="min-w-0">
                  <span className="block font-semibold">
                    {a.name} <span className="font-normal text-[var(--ink-soft)]">· {a.role}</span>
                  </span>
                  <span className="block text-sm text-[var(--ink-soft)]">{a.does}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid content-start gap-6">
        <DiamondCard className="p-5" plasma="live">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run();
            }}
            className="grid gap-3"
          >
            <label htmlFor="agent-input" className="display text-2xl">
              Pídeselo a {agent.name}
            </label>
            <span className="ld-field ld-plasma">
              <textarea id="agent-input" rows={4} maxLength={2000} value={input} onChange={(e) => setInput(e.target.value)} placeholder={agent.placeholder} required />
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <LiquidDiamondButton type="submit" variant="primary" disabled={pending || input.trim().length < 4}>
                {pending ? `${agent.name} está trabajando…` : `Enviar a ${agent.name}`}
              </LiquidDiamondButton>
              <p className="text-xs text-[var(--ink-faint)]">Es una IA: propone, tú decides. No escribe a tus contactos ni publica por ti.</p>
            </div>
          </form>
        </DiamondCard>

        <section aria-labelledby="tasks-h">
          <ShineTitle as="h2" id="tasks-h" tone="diosa" className="text-3xl">
            Propuestas de tus agentes
          </ShineTitle>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">Lo que te han preparado. Nada se usa hasta que tú pulses «Aprobar».</p>
          {tasks.length === 0 ? (
            <p className="py-8 text-[var(--ink-soft)]">Todavía no hay propuestas. Elige un agente, escribe qué necesitas y pulsa «Enviar».</p>
          ) : (
            <ul className="mt-4 grid gap-3">
              {tasks.map((t) => (
                <li key={t.id} className="rounded-3xl p-4 ring-1 ring-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      {name(t.agent)} <span className="font-normal text-[var(--ink-faint)]">· {timeAgo(t.createdAt, now)}</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {t.provider === "simulation" && <span className="ld-chip" data-tone="warn">Texto de ejemplo</span>}
                      <span className="ld-chip" data-tone={STATUS[t.status]?.tone}>{STATUS[t.status]?.label ?? t.status}</span>
                    </div>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">{t.title}</p>
                  <p className="mt-3 whitespace-pre-line">{t.output}</p>
                  {t.status === "proposed" && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <LiquidDiamondButton size="sm" disabled={pending} onClick={() => setStatus(t.id, "approved")}>Aprobar</LiquidDiamondButton>
                      <LiquidDiamondButton size="sm" variant="ghost" disabled={pending} onClick={() => setStatus(t.id, "dismissed")}>Descartar</LiquidDiamondButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
