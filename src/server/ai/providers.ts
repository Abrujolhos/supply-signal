/** Every provider speaks the OpenAI chat-completions shape; only limits and switches differ. */
import type { Attempt, ProviderId } from "@/lib/ai/contracts";
import { BRAND } from "@/lib/branding";

export interface Message {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface Completion {
  text: string;
  tokensIn: number;
  tokensOut: number;
}

export class ProviderError extends Error {
  constructor(
    public outcome: Attempt["outcome"],
    message: string,
  ) {
    super(message);
  }
}

export type Call = (provider: ProviderId, model: string, messages: Message[], signal: AbortSignal) => Promise<Completion>;

export const ENDPOINTS: Record<Exclude<ProviderId, "custom">, string> = {
  openrouter: "https://openrouter.ai/api/v1",
  openai: "https://api.openai.com/v1",
  ollama: "http://127.0.0.1:11434/v1",
};

const extras: Record<ProviderId, object> = {
  openrouter: { max_tokens: 6000, temperature: 0.2, reasoning: { effort: "low" } },
  openai: { max_completion_tokens: 6000, reasoning_effort: "low" },
  ollama: { max_tokens: 2000, temperature: 0.2 },
  // unknown service: nothing beyond the common ground
  custom: { max_tokens: 6000 },
};

// measured 2026-12-12: with forced JSON these models write the object inside one of its own strings
const forceJson = (provider: ProviderId, model: string) => provider !== "custom" && !model.startsWith("nvidia/");

export function makeCall(keyFor: (provider: ProviderId) => string | null, fetcher: typeof fetch = fetch, customUrl: () => string = () => ""): Call {
  return async (provider, model, messages, signal) => {
    const key = provider === "ollama" ? "ollama" : keyFor(provider);
    if (!key) throw new ProviderError("skipped", "no API key configured");
    const base = provider === "custom" ? customUrl().replace(/\/+$/, "") : ENDPOINTS[provider];
    if (!base) throw new ProviderError("skipped", "no service address configured");
    let response: Response;
    try {
      response = await fetcher(`${base}/chat/completions`, {
        method: "POST",
        signal,
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "x-title": BRAND.name },
        body: JSON.stringify({ model, messages, ...(forceJson(provider, model) ? { response_format: { type: "json_object" } } : {}), ...extras[provider] }),
      });
    } catch (error) {
      if (signal.aborted) throw new ProviderError("timeout", "no answer within the time limit");
      throw new ProviderError("network", provider === "ollama" ? "Ollama is not running" : (error as Error).message);
    }
    const raw: unknown = await response.json().catch(() => null);
    if (signal.aborted) throw new ProviderError("timeout", "no answer within the time limit");
    // some services wrap their error in a list
    const body = (Array.isArray(raw) ? raw[0] : raw) as {
      error?: { message?: string };
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    } | null;
    if (!response.ok || body?.error) {
      // provider messages can echo parts of a key
      const message = String(body?.error?.message ?? `HTTP ${response.status}`).split(key).join("[key]").replace(/sk-[\w*-]+/g, "[key]").slice(0, 200);
      if (response.status === 401 || response.status === 403) throw new ProviderError("auth", message);
      if (response.status === 402 || response.status === 429) throw new ProviderError("rate_limited", message);
      throw new ProviderError("server_error", message);
    }
    const text = body?.choices?.[0]?.message?.content ?? "";
    if (!text.trim()) throw new ProviderError("invalid_output", "empty answer");
    return { text, tokensIn: body?.usage?.prompt_tokens ?? 0, tokensOut: body?.usage?.completion_tokens ?? 0 };
  };
}
