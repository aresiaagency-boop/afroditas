import type { Metadata } from "next";
import { AgentConsole } from "@/components/studio/agent-console";
import { AGENT_LIST } from "@/lib/agents/catalog";
import { requireRole } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { getAgentTasks, getAiUsageThisMonth } from "@/lib/repos/studio";
import { requestNow } from "@/lib/now";

export const metadata: Metadata = { title: "Agentes de IA" };

export default async function AgentsPage() {
  const viewer = await requireRole("professional");
  const [tasks, usage] = await Promise.all([getAgentTasks(viewer.id), getAiUsageThisMonth(viewer.id)]);
  const live = !!env.openaiApiKey && !!env.openaiFastModel && !!env.openaiReasoningModel;

  return (
    <>
      <h1 className="display text-5xl sm:text-6xl">
        Tus <span className="display-italic plasma-text">agentes</span>
      </h1>
      <p className="mt-2 max-w-2xl text-[var(--ink-soft)]">
        Cinco asistentes de IA trabajan para tu cuenta: redactan, planifican, ordenan tu bandeja, vigilan tu seguridad y leen tus números.
      </p>
      <p className="data mt-3 text-sm text-[var(--ink-soft)]">
        Este mes: {usage?.calls ?? 0} peticiones · {(usage?.input_tokens ?? 0) + (usage?.output_tokens ?? 0)} tokens
        {!live && " · modelo no conectado: las respuestas son plantillas de simulación"}
      </p>
      <div className="mt-6">
        <AgentConsole
          agents={AGENT_LIST.map((a) => ({ id: a.id, name: a.name, role: a.role, does: a.does, placeholder: a.placeholder }))}
          tasks={tasks.map((t) => ({ id: t.id, agent: t.agent, title: t.title, output: t.output, status: t.status, provider: t.provider, createdAt: new Date(t.created_at).toISOString() }))}
          now={requestNow()}
        />
      </div>
    </>
  );
}
