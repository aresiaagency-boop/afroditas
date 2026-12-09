import "server-only";
import { q } from "@/lib/db";
import { env, paidProvidersEnabled } from "@/lib/env";
import { MORGAN_INSTRUCTIONS, simulateMorgan, type AmanteFacts, type Brief } from "@/lib/finance/morgan";
import { screenText, SAFETY_MESSAGES } from "@/lib/security/safety";

export type MorganAnswer = { ok: true; output: string; provider: "openai" | "simulation" } | { ok: false; error: string };

/**
 * Morgan contesta a una Amante sobre sus propias cifras. Al modelo solo viajan sus cifras, nunca las de otra
 * persona ni los porcentajes del reparto. Con el acceso de demostración abierto no se llama a ningún motor de pago.
 */
export async function askMorgan(proId: string, question: string, facts: AmanteFacts, brief: Brief): Promise<MorganAnswer> {
  const verdict = screenText(question);
  if (!verdict.allowed) return { ok: false, error: SAFETY_MESSAGES[verdict.reason] };
  let output = simulateMorgan(question, brief);
  let provider: "openai" | "simulation" = "simulation";
  let model = "simulation";
  let inputTokens = 0;
  let outputTokens = 0;
  if (paidProvidersEnabled && env.openaiApiKey && env.openaiFastModel) {
    try {
      const { default: OpenAI } = await import("openai");
      const client = new OpenAI({ apiKey: env.openaiApiKey, timeout: 25_000, maxRetries: 1 });
      const res = await client.responses.create({
        model: env.openaiFastModel,
        instructions: MORGAN_INSTRUCTIONS,
        input: `Cifras de la Amante (JSON, céntimos de euro):\n${JSON.stringify(facts)}\n\nPregunta:\n${question.slice(0, 1000)}`,
        max_output_tokens: 700,
      });
      const text = res.output_text?.trim() ?? "";
      if (!text) return { ok: false, error: "Morgan no devolvió texto. Inténtalo de nuevo." };
      const out = screenText(text);
      if (!out.allowed) return { ok: false, error: SAFETY_MESSAGES[out.reason] };
      output = text;
      provider = "openai";
      model = env.openaiFastModel;
      inputTokens = res.usage?.input_tokens ?? 0;
      outputTokens = res.usage?.output_tokens ?? 0;
    } catch {
      return { ok: false, error: "Morgan no respondió a tiempo. Inténtalo de nuevo." };
    }
  }
  await q(`INSERT INTO ai_usage (user_id, agent, model, prompt_version, input_tokens, output_tokens, cost_microusd) VALUES ($1::uuid, 'morgan', $2, 'morgan@1', $3, $4, 0)`, [proId, model, inputTokens, outputTokens]);
  return { ok: true, output, provider };
}
