"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useStore } from "./store";
import { Button } from "./ui";

export const DEMO_STEPS = [
  { title: "Load the demo data", path: "/data", text: "Four synthetic sources are loaded: feedback, catalogue, suppliers and purchases. Columns are recognised automatically." },
  { title: "Check data health", path: "/data", text: "Show detected column types, duplicate and unmatched rows, suggested links to confirm, and the quality score with its components." },
  { title: "Read the consumer signals", path: "/consumer", text: "Negative feedback climbs in the last three months. Click a month or a topic: every panel follows the selection." },
  { title: "Connect the sources", path: "/intelligence", text: "Select a supplier to see its products, the feedback on them and the spend behind them, with the matching method for every link." },
  { title: "Investigate a finding", path: "/findings/view", text: "Facts and observations are computed; press Analyse with AI for interpretation and suggestions. Open the records and record your own validation." },
  { title: "Generate the decision brief", path: "/brief", text: "An executive summary built from the same numbers, with an optional AI narrative, exported to PDF or Excel." },
];

function useGoTo() {
  const router = useRouter();
  const { analysis, loadDemo, setDemoStep, clearFilters } = useStore();
  return (step: number) => {
    setDemoStep(step);
    clearFilters();
    if (step === 0 && !analysis) void loadDemo();
    const { path } = DEMO_STEPS[step];
    const top = analysis?.findings[0];
    router.push(path === "/findings/view" ? (top ? `/findings/view?id=${encodeURIComponent(top.id)}` : "/findings") : path);
  };
}

export function useStartDemo() {
  const go = useGoTo();
  return () => go(0);
}

export function GuidedDemo() {
  const { demoStep, setDemoStep, loading } = useStore();
  const go = useGoTo();

  // browser back/forward moves the step with the page
  useEffect(() => {
    if (demoStep === null) return;
    const follow = () => {
      const path = window.location.pathname.replace(/\/$/, "");
      const matches = DEMO_STEPS.flatMap((s, i) => (s.path === path ? [i] : []));
      const target = matches.filter((i) => i <= demoStep).at(-1) ?? matches[0];
      if (target !== undefined) setDemoStep(target);
    };
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, [demoStep, setDemoStep]);

  if (demoStep === null) return null;
  const step = DEMO_STEPS[demoStep];
  const last = demoStep === DEMO_STEPS.length - 1;
  return (
    <aside
      aria-label="Guided demonstration"
      className="on-navy no-print enter fixed inset-x-3 bottom-3 z-30 rounded-xl bg-navy p-4 text-white shadow-[0_18px_40px_-16px_rgb(21_26_56/0.55)] sm:left-auto sm:w-[30rem]"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-white/75">
          Step {demoStep + 1} of {DEMO_STEPS.length}
        </p>
        <button type="button" onClick={() => setDemoStep(null)} aria-label="Close guided demo" className="rounded p-0.5 hover:bg-white/10">
          <X className="size-4" />
        </button>
      </div>
      <h2 className="text-base font-semibold">{step.title}</h2>
      <p className="mt-1 text-sm text-white/80" aria-live="polite">
        {loading || step.text}
      </p>
      <div className="mt-3 flex items-center justify-between">
        <div className="flex gap-1" aria-hidden>
          {DEMO_STEPS.map((s, i) => (
            <span key={s.title} className={`h-0.5 w-5 ${i <= demoStep ? "bg-white" : "bg-white/30"}`} />
          ))}
        </div>
        <div className="flex gap-2">
          <Button variant="inverse-outline" disabled={demoStep === 0} onClick={() => go(demoStep - 1)}>
            <ChevronLeft className="size-4" aria-hidden /> Back
          </Button>
          <Button variant="inverse" disabled={Boolean(loading)} onClick={() => (last ? setDemoStep(null) : go(demoStep + 1))}>
            {last ? "Finish" : "Next step"} {!last && <ChevronRight className="size-4" aria-hidden />}
          </Button>
        </div>
      </div>
    </aside>
  );
}
