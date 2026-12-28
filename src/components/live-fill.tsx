"use client";

import { Check } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Analysis } from "@/lib/analytics/engine";
import { pct } from "@/lib/analytics/stats";
import type { IngestResult } from "@/lib/ingest/ingest";
import type { DatasetKind } from "@/lib/types";
import { useStore } from "./store";

/** Timing of the fill, in milliseconds; the whole sequence stays under about 4 seconds. */
export const FILL = { step: 250, steps: 4, count: 900, stagger: 110, sections: 7 };
const STEPS_END = FILL.step * (FILL.steps + 1);
const REVEAL_END = STEPS_END + FILL.stagger * FILL.sections + FILL.count;

const motionQuery = "(prefers-reduced-motion: reduce)";
const subscribe = (notify: () => void) => {
  const q = window.matchMedia(motionQuery);
  q.addEventListener("change", notify);
  return () => q.removeEventListener("change", notify);
};
/** True when the reader asked for less motion; the result is then shown at once. */
export const useReducedMotion = () =>
  useSyncExternalStore(subscribe, () => window.matchMedia(motionQuery).matches, () => true);

export type FillPhase = "steps" | "reveal" | "done";

/** Phase of the fill that follows a load completed in this tab. A reload never replays it. */
export function useFillPhase(): FillPhase {
  const { fill } = useStore();
  const reduced = useReducedMotion();
  const [now, setNow] = useState(() => Date.now());
  // the clock is read again when each phase should end; a load newer than the clock counts as just started
  useEffect(() => {
    if (!fill) return;
    const age = Date.now() - fill.at;
    const timers = [0, STEPS_END, REVEAL_END].map((t) => setTimeout(() => setNow(Date.now()), Math.max(0, t - age) + 20));
    return () => timers.forEach(clearTimeout);
  }, [fill]);
  const age = fill ? now - fill.at : Infinity;
  if (reduced || age >= REVEAL_END) return "done";
  return age < STEPS_END ? "steps" : "reveal";
}

/** Style for the n-th section revealed after the steps. */
export const revealStyle = (phase: FillPhase, n: number) =>
  phase === "reveal" ? { className: "fill-in", style: { animationDelay: `${n * FILL.stagger}ms` } } : { className: "", style: undefined };

const NUMBER = /\d[\d,]*(\.\d+)?/;

/** Counts the first number of `text` up from zero, keeping its format; ends on the exact text. */
export function CountUp({ text, active, delay = 0 }: { text: string; active: boolean; delay?: number }) {
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    const match = active ? NUMBER.exec(text) : null;
    if (!match) return;
    const target = Number(match[0].replace(/,/g, ""));
    const decimals = match[1] ? match[1].length - 1 : 0;
    const grouped = match[0].includes(",");
    const format = (x: number) => (grouped ? x.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : x.toFixed(decimals));
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / FILL.count));
      const eased = 1 - (1 - k) ** 3;
      setShown(k >= 1 ? null : text.slice(0, match.index) + format(target * eased) + text.slice(match.index + match[0].length));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setShown(null);
    };
  }, [text, active, delay]);
  if (shown === null) return <>{text}</>;
  // assistive technology reads the real figure, never the moving one
  return (
    <>
      <span aria-hidden>{shown}</span>
      <span className="sr-only">{text}</span>
    </>
  );
}

const n = (x: number) => x.toLocaleString("en-GB");
const UNITS: Record<DatasetKind, string> = { feedback: "feedback records", products: "catalogue products", suppliers: "suppliers", transactions: "purchase records" };

/** The four real steps of the pipeline, each with what it found in the loaded files. */
export function fillSteps(analysis: Analysis, results: Partial<Record<DatasetKind, IngestResult>>) {
  const read = (Object.entries(results) as [DatasetKind, IngestResult][]).filter(([, r]) => r.records.length);
  const fb = analysis.feedback;
  const linked = fb.filter((f) => f.match.targetId).length;
  const txLinked = analysis.transactions.filter((t) => t.productMatch.targetId).length;
  const negative = fb.filter((f) => f.sentiment === "negative").length;
  const positive = fb.filter((f) => f.sentiment === "positive").length;
  const high = analysis.findings.filter((f) => f.priority === "high").length;
  return [
    { name: "Read", text: read.map(([k, r]) => `${n(r.records.length)} ${UNITS[k]}`).join(" · ") || "No rows read" },
    {
      name: "Match",
      text: [
        fb.length ? `${n(linked)} of ${n(fb.length)} feedback records linked to a product (${pct(linked / fb.length)})` : "",
        analysis.transactions.length ? `${n(txLinked)} of ${n(analysis.transactions.length)} purchases linked` : "",
      ].filter(Boolean).join(" · ") || "Nothing to link",
    },
    { name: "Classify", text: fb.length ? `${n(fb.length)} feedback records: ${n(negative)} negative, ${n(positive)} positive, ${n(fb.length - negative - positive)} neutral` : "No feedback to classify" },
    { name: "Detect", text: `${n(analysis.findings.length)} finding${analysis.findings.length === 1 ? "" : "s"}${analysis.findings.length ? `, ${n(high)} high priority` : ""}` },
  ];
}

/** Shown while a fresh load is analysed: the real steps tick one after another. */
export function FillSteps({ analysis, compact = false }: { analysis: Analysis; compact?: boolean }) {
  const { results } = useStore();
  const steps = fillSteps(analysis, results);
  return (
    <section aria-label="Analysis steps" className={`rounded-xl border border-line bg-white shadow-panel ${compact ? "px-4 py-3" : "px-5 py-5 sm:px-7"}`}>
      {!compact && <h2 className="mb-3 text-base font-bold text-navy">Analysing the loaded files</h2>}
      <ol className="space-y-2.5">
        {steps.map((s, i) => (
          <li key={s.name} className="fill-in flex items-start gap-3 text-sm" style={{ animationDelay: `${i * FILL.step}ms` }}>
            <span className="fill-tick mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-good text-white" style={{ animationDelay: `${(i + 1) * FILL.step}ms` }}>
              <Check className="size-3.5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="font-semibold text-navy">{s.name}</span> <span className="text-muted">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
