/** Tries each configured model in order; falls back to the deterministic answer when none passes. */
import type { AiResult, AiTask, Attempt, ChainStep } from "@/lib/ai/contracts";
import { ProviderError, type Call, type Message } from "./providers";

export interface Job<T> {
  task: AiTask;
  messages: Message[];
  /** Turns the model's JSON into the task shape, or throws with the reason. */
  parse: (json: unknown) => T;
  check: (data: T) => string[];
  fallback: () => T;
}

export interface Breaker {
  failures: number;
  openUntil: number;
}

export interface RouterDeps {
  call: Call;
  breakers: Map<string, Breaker>;
  now: () => number;
  timeoutMs: number;
  localTimeoutMs?: number;
  budgetMs: number;
}

const COOL_DOWN_RATE_LIMIT = 60_000;
const COOL_DOWN_BROKEN = 5 * 60_000;

export function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("answer is not JSON");
  return JSON.parse(text.slice(start, end + 1));
}

export async function runJob<T>(job: Job<T>, chain: ChainStep[], deps: RouterDeps): Promise<AiResult<T> & { tokensIn: number; tokensOut: number }> {
  const attempts: Attempt[] = [];
  const started = deps.now();
  let tokensIn = 0;
  let tokensOut = 0;
  const done = (data: T, source: "model" | "rules", provider: AiResult["provider"], model: string) => ({
    task: job.task,
    data,
    source,
    provider,
    model,
    cached: false,
    attempts,
    ms: deps.now() - started,
    tokens: tokensIn + tokensOut,
    tokensIn,
    tokensOut,
  });

  for (const step of chain.filter((s) => s.enabled)) {
    const id = `${step.provider}:${step.model}`;
    const breaker = deps.breakers.get(id) ?? { failures: 0, openUntil: 0 };
    deps.breakers.set(id, breaker);
    const note = (outcome: Attempt["outcome"], detail: string, since: number) =>
      attempts.push({ provider: step.provider, model: step.model, outcome, detail, ms: deps.now() - since });

    if (deps.now() < breaker.openUntil) {
      note("skipped", "paused after recent failures", deps.now());
      continue;
    }
    let messages = job.messages;
    // second try only for faults that a second try can fix
    for (let tries = 0; tries < 2; tries++) {
      const since = deps.now();
      const left = deps.budgetMs - (since - started);
      if (left < 1000) {
        note("skipped", "time budget used up", since);
        return done(job.fallback(), "rules", "rules", "deterministic templates");
      }
      try {
        const completion = await deps.call(step.provider, step.model, messages, AbortSignal.timeout(Math.min((step.provider === "ollama" && deps.localTimeoutMs) || deps.timeoutMs, left)));
        tokensIn += completion.tokensIn;
        tokensOut += completion.tokensOut;
        let data: T;
        try {
          data = job.parse(extractJson(completion.text));
        } catch (error) {
          note("invalid_output", (error as Error).message.slice(0, 160), since);
          messages = [...job.messages, { role: "user", content: "Your previous answer was not valid JSON in the requested shape. Reply with the JSON object only." }];
          continue;
        }
        const problems = job.check(data);
        if (problems.length) {
          note("failed_checks", problems.slice(0, 3).join("; "), since);
          messages = [
            ...job.messages,
            { role: "assistant", content: completion.text },
            { role: "user", content: `Rejected by automatic checks: ${problems.slice(0, 5).join("; ")}. Rewrite using only numbers that appear in the evidence, with no causal claims and no savings. JSON only.` },
          ];
          continue;
        }
        breaker.failures = 0;
        note("ok", "passed all checks", since);
        return done(data, "model", step.provider, step.model);
      } catch (error) {
        const failure = error instanceof ProviderError ? error : new ProviderError("server_error", (error as Error).message);
        note(failure.outcome, failure.message, since);
        if (failure.outcome === "skipped") break;
        if (failure.outcome === "rate_limited") breaker.openUntil = deps.now() + COOL_DOWN_RATE_LIMIT;
        else if (failure.outcome === "auth") breaker.openUntil = deps.now() + COOL_DOWN_BROKEN;
        else if (++breaker.failures >= 3) breaker.openUntil = deps.now() + COOL_DOWN_BROKEN;
        if (!["server_error", "network", "invalid_output"].includes(failure.outcome) || step.provider === "ollama") break;
      }
    }
  }
  return done(job.fallback(), "rules", "rules", "deterministic templates");
}
