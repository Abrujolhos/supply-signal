"use client";

import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { forgetAutoRuns } from "@/components/ai/ai-result";
import { api, STATUS_CHANGED } from "@/components/ai/client";
import { useStore } from "@/components/store";

/** Removes the loaded files, decisions and earlier AI answers, ready for another set. */
export function NewAnalysisButton({ className }: { className: string }) {
  const { reset } = useStore();
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        if (!window.confirm("Remove the loaded files, your decisions and the AI answers, and start again?")) return;
        reset();
        // without the local server there are no answers to forget
        forgetAutoRuns();
        void api("/api/ai/clear", {}).then(() => window.dispatchEvent(new Event(STATUS_CHANGED)), () => {});
        router.push("/data");
      }}
    >
      <RotateCcw className="size-4" aria-hidden /> New analysis
    </button>
  );
}
