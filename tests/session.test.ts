import { describe, expect, it } from "vitest";
import { restoreWorkspace, sessionLock, sessionOfLock, splitWorkspace, staleWork, workKey, WORK_TTL_MS } from "@/components/session";

const empty = { sources: {}, reviews: {}, currency: "", events: [] as string[], reports: [] as string[], settings: { rate: 1 } };
const saved = {
  sources: { feedback: "table" },
  reviews: { "quality_signal:P-1": "confirmed" },
  currency: "€",
  events: ["import"],
  reports: ["bug"],
  settings: { rate: 2 },
};
const { lasting, work } = splitWorkspace(saved);

describe("workspace across opens", () => {
  it("keeps the activity log, reports and settings apart from the session's work", () => {
    expect(lasting).toEqual({ events: ["import"], reports: ["bug"], settings: { rate: 2 } });
    expect(work).toEqual({ sources: { feedback: "table" }, reviews: { "quality_signal:P-1": "confirmed" }, currency: "€" });
  });

  it("a fresh open (no work saved for this session) starts empty but keeps the log, reports and settings", () => {
    const r = restoreWorkspace(lasting, undefined, empty);
    expect(r.fresh).toBe(true);
    expect(r.saved).toEqual({ ...empty, events: ["import"], reports: ["bug"], settings: { rate: 2 } });
    expect(r.filters).toBeNull();
  });

  it("a reload in the same session keeps the files, reviews, currency and filters", () => {
    const r = restoreWorkspace(lasting, { ...work, filters: { category: "Bakery" }, savedAt: 5 }, empty);
    expect(r.fresh).toBe(false);
    expect(r.saved).toEqual(saved);
    expect(r.filters).toEqual({ category: "Bakery" });
  });

  it("starts empty when nothing was ever saved", () => {
    expect(restoreWorkspace(undefined, undefined, empty)).toEqual({ saved: empty, filters: null, fresh: true });
  });

  it("removes only other sessions' work that has not been saved for 12 hours", () => {
    expect(WORK_TTL_MS).toBe(12 * 60 * 60 * 1000);
    const now = 10 * WORK_TTL_MS;
    const keys = [
      { key: workKey("old"), savedAt: now - WORK_TTL_MS - 1 },
      { key: workKey("other-tab"), savedAt: now - 1000 },
      { key: workKey("mine"), savedAt: 0 },
      { key: "lasting" },
    ];
    expect(staleWork(keys, "mine", now)).toEqual([workKey("old")]);
  });

  it("keeps the old work of a tab that is still open", () => {
    const now = 10 * WORK_TTL_MS;
    const keys = [
      { key: workKey("idle-open-tab"), savedAt: now - 3 * WORK_TTL_MS },
      { key: workKey("closed"), savedAt: now - 3 * WORK_TTL_MS },
    ];
    expect(staleWork(keys, "mine", now, new Set(["idle-open-tab"]))).toEqual([workKey("closed")]);
  });

  it("names the lock an open tab holds for its session", () => {
    expect(sessionLock("abc")).toBe("supply-signal:session:abc");
    expect(sessionOfLock("supply-signal:session:abc")).toBe("abc");
    expect(sessionOfLock("other")).toBeNull();
  });
});
