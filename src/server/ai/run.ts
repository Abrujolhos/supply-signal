/** The single entry point to the models, used by the UI, the API and the MCP server. */
import type { AiResult, AiTask, Attempt, ChainStep } from "@/lib/ai/contracts";
import * as store from "../store";
import { makeCall, type Call } from "./providers";
import { runJob, type Breaker } from "./router";
import { buildJob } from "./tasks";

const breakers = new Map<string, Breaker>();
const PRICE_PER_M: Record<string, [number, number]> = { "gpt-5.6-luna": [0.2, 1.2], "gpt-5.4-nano": [0.2, 1.25], "gpt-5.4-mini": [0.75, 4.5] };
const call = makeCall(store.keyFor, fetch, () => store.settings().customUrl);

export interface RunInput {
  task: AiTask;
  packet: unknown;
  question?: string;
  synthetic: boolean;
  /** Ignore a cached answer. */
  fresh?: boolean;
}

export async function runAi(input: RunInput, override?: { call?: Call; chain?: ChainStep[] }): Promise<AiResult> {
  const config = store.settings();
  const skipped: Attempt[] = [];
  const today = new Date().toISOString().slice(0, 10);
  // every call that reached the paid provider counts, whatever its answer
  const openaiToday = store
    .usage(2000)
    .filter((u) => u.at.startsWith(today))
    .reduce((n, u) => n + u.attempts.filter((x) => x.provider === "openai" && x.outcome !== "skipped").length, 0);
  const chain = (override?.chain ?? config.chain).filter((step) => {
    if (!step.enabled) return false;
    const reason =
      !input.synthetic && !config.allowRealData && step.provider !== "ollama" && !(step.provider === "custom" && store.isLocalUrl(config.customUrl))
        ? "your own data is not sent to cloud models (change in AI settings)"
        : step.provider === "openai" && openaiToday >= config.openaiDailyLimit
          ? "daily limit for paid calls reached"
          : "";
    if (reason) skipped.push({ provider: step.provider, model: step.model, outcome: "skipped", detail: reason, ms: 0 });
    return !reason;
  });

  const key = store.cacheKey([input.task, input.packet, input.question ?? "", chain.map((s) => s.model)]);
  const hit = !input.fresh && !override && store.cached(key);
  if (hit) return { ...hit, cached: true };

  const { tokensIn, tokensOut, ...result } = await runJob(buildJob(input.task, input.packet, input.question), chain, {
    call: override?.call ?? call,
    breakers,
    now: Date.now,
    // a model on this computer is slower than a hosted one
    timeoutMs: 45_000,
    localTimeoutMs: 90_000,
    budgetMs: 150_000,
  });
  result.attempts.unshift(...skipped);
  const [inPrice, outPrice] = PRICE_PER_M[result.model] ?? [0, 0];
  store.logUsage({
    at: new Date().toISOString(),
    task: input.task,
    provider: result.provider,
    model: result.model,
    source: result.source,
    ms: result.ms,
    tokensIn,
    tokensOut,
    costUsd: (tokensIn * inPrice + tokensOut * outPrice) / 1_000_000,
    attempts: result.attempts,
  });
  if (result.source === "model" && !override) store.cache(key, result);
  return result;
}
