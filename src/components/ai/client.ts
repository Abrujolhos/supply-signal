"use client";

import { useCallback, useEffect, useState } from "react";
import type { ChainStep } from "@/lib/ai/contracts";

export interface AiStatus {
  providers: { openrouter: string; openai: string; ollama: string; custom: string };
  customUrl: string;
  chain: ChainStep[];
  allowRealData: boolean;
  openaiDailyLimit: number;
}

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, body === undefined ? undefined : { method: "POST", headers: { "content-type": "application/json", "x-supply-signal": "ui" }, body: JSON.stringify(body) });
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? "The local AI service is not available.");
  return data;
}

/** A model outside this computer can be reached. */
export const hasCloud = ({ providers }: AiStatus) => providers.openrouter !== "missing" || providers.openai !== "missing" || !["missing", "local"].includes(providers.custom);

export const STATUS_CHANGED = "supply-signal:ai-status";

/** `null` while loading, `false` when the app is served without its local server (static hosting). */
export function useAiStatus() {
  const [status, setStatus] = useState<AiStatus | null | false>(null);
  const refresh = useCallback(() => {
    api<AiStatus>("/api/ai/status").then(setStatus, () => setStatus(false));
  }, []);
  useEffect(() => {
    refresh();
    // every panel on screen learns of a settings change made elsewhere
    window.addEventListener(STATUS_CHANGED, refresh);
    return () => window.removeEventListener(STATUS_CHANGED, refresh);
  }, [refresh]);
  return { status, setStatus, refresh };
}
