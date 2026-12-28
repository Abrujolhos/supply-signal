"use client";

import { ArrowRight, Send, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Elapsed, Provenance, useAiTask } from "@/components/ai/ai-result";
import { OwnThinking } from "@/components/ai/panels";
import { Button, NeedsData, PageHeader, Panel, PriorityBadge } from "@/components/ui";
import type { Answer } from "@/lib/ai/contracts";
import { overviewPacket, suggestions } from "@/lib/ai/evidence";
import type { Analysis } from "@/lib/analytics/engine";


function Ask({ analysis }: { analysis: Analysis }) {
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const { result, error, running, run } = useAiTask<Answer>("ask");

  function send(text: string) {
    const q = text.trim();
    if (!q || running) return;
    setQuestion(q);
    setAsked(q);
    void run(overviewPacket(analysis), q);
  }
  const findings = result?.data.finding_ids.flatMap((id) => analysis.findings.filter((f) => f.id === id)) ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Ask the data" lead="Questions in plain language, answered only from what the engine computed. If the data cannot answer, it says so." />
      <section aria-label="Procurement assistant" className="print-flat rounded-xl border border-line bg-white shadow-panel">
        <div className="flex items-center gap-3 border-b border-line px-5 py-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-brand text-white"><Sparkles className="size-5" aria-hidden /></span>
          <h2 className="font-semibold text-navy">AI Procurement Assistant</h2>
        </div>
        <div aria-live="polite" className="min-h-64 space-y-4 p-5">
          {!asked && <p className="w-fit rounded-2xl rounded-tl-sm bg-canvas px-4 py-3 text-sm">Ask about the products, suppliers or findings in your files. I answer from what was computed and say what is missing.</p>}
          {asked && <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-sm bg-brand-soft px-4 py-3 text-sm font-medium">{asked}</p>}
          {running && (
            <p role="status" className="text-sm text-muted">
              Reading the evidence. <Elapsed />
            </p>
          )}
          {error && <p className="text-sm text-accent">{error}</p>}
          {!running && !error && result && (
            <Panel title="Answer" className="ai-panel" origin={result.source === "model" ? "ai" : "rules"}>
              {result.data.cannot_answer && <p className="mb-2 text-sm font-semibold text-warn">The loaded data cannot fully answer this.</p>}
              <p className={`max-w-[68ch] whitespace-pre-line ${result.source === "model" ? "ai-voice" : ""}`}>{result.data.answer}</p>
              <OwnThinking assumptions={result.data.assumptions} outlook={result.data.outlook} />
              {findings.length > 0 && (
                <ul className="mt-4 space-y-1">
                  {findings.map((f) => (
                    <li key={f.id}>
                      <Link className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:underline" href={`/findings/view?id=${encodeURIComponent(f.id)}`}>
                        <PriorityBadge level={f.priority} /> {f.title} <ArrowRight className="size-4" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <Provenance result={result} />
            </Panel>
          )}
        </div>
        <div className="space-y-3 border-t border-line p-4">
          <div className="flex flex-wrap gap-2">
            {suggestions(analysis).map((s) => (
              <Button key={s} variant="secondary" className="rounded-full" disabled={running} onClick={() => send(s)}>
                {s}
              </Button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(question);
            }}
            className="flex gap-2"
          >
            <label htmlFor="question" className="sr-only">
              Your question
            </label>
            <input
              id="question"
              value={question}
              maxLength={500}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask anything about your files"
              className="h-11 min-w-0 flex-1 rounded-full border border-[#d1d5db] bg-white px-4 placeholder:text-muted hover:border-brand"
            />
            <Button type="submit" className="size-11 rounded-full px-0" aria-label="Ask" disabled={running || !question.trim()}>
              <Send className="size-4" aria-hidden />
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}

export default function AskPage() {
  return <NeedsData>{(analysis) => <Ask analysis={analysis} />}</NeedsData>;
}
