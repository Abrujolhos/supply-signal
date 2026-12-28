"use client";

import { RefreshCw, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import type { AiResult, AiTask } from "@/lib/ai/contracts";
import { useStore } from "../store";
import { Button, Panel } from "../ui";
import { api } from "./client";

const OUTCOME: Record<string, string> = {
  ok: "answered",
  skipped: "skipped",
  auth: "key rejected",
  rate_limited: "rate limited",
  server_error: "provider error",
  timeout: "timed out",
  network: "unreachable",
  invalid_output: "unusable answer",
  failed_checks: "failed the checks",
};

// kept outside the components: leaving the page and coming back must not call the models again
const autoRuns = new Map<string, Promise<unknown>>();
export const forgetAutoRuns = () => autoRuns.clear();

/** Runs one AI task through the local server and keeps the answer for this page. */
export function useAiTask<T>(task: AiTask) {
  const { synthetic, track } = useStore();
  const [result, setResult] = useState<AiResult<T> | null>(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);

  async function run(packet: unknown, question?: string, fresh = false, once?: string) {
    setRunning(true);
    setError("");
    try {
      const key = once && `${task}:${once}`;
      const call = (key && (autoRuns.get(key) as Promise<AiResult<T>> | undefined)) || api<AiResult<T>>("/api/ai/run", { task, packet, question, synthetic, fresh });
      if (key) autoRuns.set(key, call);
      setResult(await call);
    } catch (e) {
      const message = (e as Error).message;
      setError(message);
      track({ type: "error", module: "ai", message });
    } finally {
      setRunning(false);
    }
  }
  return { result, error, running, run };
}

export function Elapsed() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="tabular">{seconds} s</span>;
}

/** Who answered, what was tried before, and that a person still has to judge it. */
export function Provenance({ result }: { result: AiResult }) {
  return (
    <div className="sans mt-4 border-t border-dashed border-slip-line pt-3 text-xs text-muted">
      <p>
        {result.source === "model" ? (
          <>
            Written by <strong className="text-ink">{result.model}</strong> ({result.provider}){result.cached ? ", saved answer" : `, ${(result.ms / 1000).toFixed(1)} s`}. Every number in it appears in the
            computed evidence, which does not prove it is used correctly. A person still has to validate it.
          </>
        ) : (
          <>
            <strong className="text-warn">No model answer passed.</strong> This text comes from the deterministic templates.
          </>
        )}
      </p>
      {result.attempts.length > 0 && (
        <details className="mt-1">
          <summary className="cursor-pointer">Routing trace ({result.attempts.length})</summary>
          <ol className="mt-1 space-y-0.5">
            {result.attempts.map((a, i) => (
              <li key={i}>
                {i + 1}. {a.model}: {OUTCOME[a.outcome]}
                {a.detail && a.outcome !== "ok" ? ` (${a.detail})` : ""}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

export function AiPanel<T>({
  task,
  title,
  hint,
  cta,
  packet,
  auto,
  children,
}: {
  task: AiTask;
  title: string;
  hint: string;
  cta: string;
  packet: () => unknown;
  /** Start without a click; changes when the data does. */
  auto?: string;
  children: (data: T) => React.ReactNode;
}) {
  const { result, error, running, run } = useAiTask<T>(task);
  useEffect(() => {
    if (auto) void run(packet(), undefined, false, auto);
    // once per data set, not on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);
  return (
    <Panel
      title={title}
      hint={hint}
      className="ai-panel"
      origin={result ? (result.source === "model" ? "ai" : "rules") : undefined}
      actions={
        <Button className="no-print" variant={result ? "secondary" : "primary"} disabled={running} onClick={() => void run(packet(), undefined, Boolean(result))}>
          {result ? <RefreshCw className="size-4" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
          {result ? "Ask again" : cta}
        </Button>
      }
    >
      <div aria-live="polite">
        {running && (
          <p role="status" className="text-sm text-muted">
            Analysing the evidence. <Elapsed />
          </p>
        )}
        {!running && !result && !error && <p className="text-sm text-muted">Nothing has been written yet. The model only sees the computed evidence for this page.</p>}
        {error && <p className="text-sm font-medium text-accent-strong">{error}</p>}
        {!running && result && (
          <>
            <div className={result.source === "model" ? "ai-voice" : undefined}>{children(result.data)}</div>
            <Provenance result={result} />
          </>
        )}
      </div>
    </Panel>
  );
}

export function Bullets({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="mt-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 marker:text-slip-line">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}
