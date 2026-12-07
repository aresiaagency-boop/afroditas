import "server-only";
import { q, q1 } from "@/lib/db";
import { env, paidProvidersEnabled } from "@/lib/env";
import { screenText, SAFETY_MESSAGES } from "@/lib/security/safety";
import { AGENTS, type AgentId } from "./catalog";

export type AgentResult =
  | { ok: true; taskId: string; output: string; provider: "openai" | "simulation"; model: string }
  | { ok: false; error: string; code: "blocked" | "budget" | "provider" };

const TIMEOUT_MS = 25_000;

/** Respuestas de SIMULACIÓN: plantillas fijas, sin modelo detrás. */
export function simulateAgent(agent: AgentId, input: string): string {
  const topic = input.trim().replace(/\s+/g, " ").slice(0, 140);
  switch (agent) {
    case "musa":
      return `Propuesta (IA, simulación) para «${topic}»:\n1) «Luz baja y ninguna prisa.»\n2) «Lo mejor de la noche no cabe en la foto.»\n3) «Seda, silencio y tu nombre en mi agenda.»\nElige una y ajústala a tu voz.`;
    case "caliope":
      return `Plan (IA, simulación) para «${topic}»:\n· Lun y jue: foto pública a las 22:15.\n· Mié: reel vertical de 10–15 s.\n· Sáb: publicación solo para suscriptores + historia de aviso.\nSon hipótesis: aún no hay métricas reales conectadas.`;
    case "hermes":
      return `Borrador (IA) — revisar antes de enviar:\nHola, gracias por escribirme. Me encantará leerte con calma: ¿qué fechas tienes en mente? [ella decide disponibilidad y condiciones]`;
    case "argos":
      return `Revisión (IA, simulación) de «${topic}»:\n· Hechos: no hay datos verificados en este entorno.\n· Recomendación: conversación previa por mensaje, punto de encuentro público la primera vez y avisar a tu contacto de confianza.`;
    case "midas":
      return `Resumen (IA, simulación) de «${topic}»:\nNo tengo cifras reales en este entorno. Con datos conectados compararía suscripciones, propinas, contenido y citas semana a semana.`;
  }
}

async function overBudget(userId: string): Promise<boolean> {
  const row = await q1<{ cost: number }>(
    `SELECT coalesce(sum(cost_microusd), 0)::int AS cost FROM ai_usage WHERE user_id = $1::uuid AND created_at > date_trunc('month', now())`,
    [userId],
  );
  return (row?.cost ?? 0) >= env.aiMonthlyBudgetMicroUsd;
}

function costMicroUsd(inputTokens: number, outputTokens: number): number {
  const inPrice = Number(process.env.OPENAI_INPUT_MICROUSD_PER_1K_TOKENS ?? 0);
  const outPrice = Number(process.env.OPENAI_OUTPUT_MICROUSD_PER_1K_TOKENS ?? 0);
  return Math.round((inputTokens / 1000) * inPrice + (outputTokens / 1000) * outPrice);
}

export async function runAgent(agentId: AgentId, proId: string, input: string): Promise<AgentResult> {
  const agent = AGENTS[agentId];
  const verdict = screenText(input);
  if (!verdict.allowed) return { ok: false, code: "blocked", error: SAFETY_MESSAGES[verdict.reason] };

  const model = agent.tier === "reasoning" ? env.openaiReasoningModel : env.openaiFastModel;
  let output: string;
  let provider: "openai" | "simulation" = "simulation";
  let usedModel = "simulation";
  let inputTokens = 0;
  let outputTokens = 0;

  if (paidProvidersEnabled && env.openaiApiKey && model) {
    if (await overBudget(proId)) {
      return { ok: false, code: "budget", error: "Has alcanzado el presupuesto mensual de IA de tu cuenta." };
    }
    try {
      const { default: OpenAI } = await import("openai");
      const client = new OpenAI({ apiKey: env.openaiApiKey, timeout: TIMEOUT_MS, maxRetries: 1 });
      const res = await client.responses.create({
        model,
        instructions: agent.instructions,
        input: input.slice(0, 4000),
        max_output_tokens: 900,
      });
      output = res.output_text?.trim() ?? "";
      inputTokens = res.usage?.input_tokens ?? 0;
      outputTokens = res.usage?.output_tokens ?? 0;
      provider = "openai";
      usedModel = model;
      if (!output) return { ok: false, code: "provider", error: "El modelo no devolvió texto. Inténtalo de nuevo." };
      // La salida del modelo pasa por el mismo filtro que la entrada.
      const outVerdict = screenText(output);
      if (!outVerdict.allowed) return { ok: false, code: "blocked", error: SAFETY_MESSAGES[outVerdict.reason] };
    } catch {
      return { ok: false, code: "provider", error: "El servicio de IA no respondió a tiempo. Inténtalo de nuevo." };
    }
  } else {
    output = simulateAgent(agentId, input);
  }

  const task = await q1<{ id: string }>(
    `INSERT INTO agent_tasks (pro_id, agent, title, output, provider) VALUES ($1::uuid, $2, $3, $4, $5) RETURNING id`,
    [proId, agentId, input.trim().slice(0, 120), output, provider],
  );
  await q(
    `INSERT INTO ai_usage (user_id, agent, model, prompt_version, input_tokens, output_tokens, cost_microusd) VALUES ($1::uuid,$2,$3,$4,$5,$6,$7)`,
    [proId, agentId, usedModel, agent.promptVersion, inputTokens, outputTokens, costMicroUsd(inputTokens, outputTokens)],
  );
  return { ok: true, taskId: task!.id, output, provider, model: usedModel };
}
