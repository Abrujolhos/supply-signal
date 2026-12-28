"use client";

import { useStore } from "../store";
import { Button } from "../ui";
import { api, hasCloud, STATUS_CHANGED, useAiStatus } from "./client";

/** Asked once: your own files reach a cloud model only after this. */
export function CloudConsent() {
  const { analysis, synthetic } = useStore();
  const { status } = useAiStatus();
  if (!analysis || synthetic || !status || status.allowRealData) return null;
  if (!hasCloud(status)) return null;
  return (
    <div className="no-print flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b border-[#ecd9ae] bg-warn-soft px-4 py-2 text-sm text-warn sm:px-8">
      <span>
        <strong>AI analysis of your files is off.</strong> Turning it on sends computed figures and a few sample comments to a cloud model; free providers may keep them.
      </span>
      <Button onClick={() => void api("/api/ai/settings", { allowRealData: true }).then(() => window.dispatchEvent(new Event(STATUS_CHANGED)))}>Allow AI analysis</Button>
    </div>
  );
}
