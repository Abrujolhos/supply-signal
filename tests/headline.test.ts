import { describe, expect, it } from "vitest";
import { change, comparison, rankByShare } from "@/lib/analytics/headline";

const rows = (month: string, n: number) => Array.from({ length: n }, (_, i) => ({ date: `${month}-${String((i % 27) + 1).padStart(2, "0")}` }));
const SIX = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

describe("comparison of the last 3 months with the 3 before", () => {
  it("uses calendar months counted back from the last one", () => {
    const got = comparison(SIX.flatMap((m) => rows(m, 10)), "2026-11");
    expect([got?.now.length, got?.before.length]).toEqual([30, 30]);
    expect([got?.nowMonths, got?.beforeMonths]).toEqual([SIX.slice(3), SIX.slice(0, 3)]);
  });
  it("is absent when the earlier period is shorter than 3 months", () => {
    expect(comparison(SIX.slice(2).flatMap((m) => rows(m, 30)), "2026-11")).toBeNull();
  });
  it("is absent across a hole in the dates", () => {
    expect(comparison(["2025-12", "2026-01", "2026-10", "2026-11"].flatMap((m) => rows(m, 30)), "2026-11")).toBeNull();
  });
  it("is absent for a sample too small to compare", () => {
    expect(comparison(SIX.flatMap((m) => rows(m, 1)), "2026-11", 20)).toBeNull();
  });
});

describe("change", () => {
  it("keeps a real fall to zero", () => {
    expect(change(0, 0.4, "pts")).toBe("-40 pts");
    expect(change(0, 10, "%")).toBe("-100%");
  });
  it("has no percentage from zero and nothing for no movement", () => {
    expect(change(5, 0, "%")).toBeNull();
    expect(change(10, 10, "%")).toBeNull();
    expect(change(4.04, 4, "points")).toBeNull();
    expect(change(4.3, 4, "points")).toBe("+0.3");
  });
});

describe("supplier order", () => {
  it("puts small samples after the ones that can be compared", () => {
    const list = [
      { name: "one", feedback: 1, negativeShare: 1 },
      { name: "low", feedback: 50, negativeShare: 0.1 },
      { name: "high", feedback: 40, negativeShare: 0.4 },
    ];
    expect(rankByShare(list, 20).map((s) => s.name)).toEqual(["high", "low", "one"]);
  });
});
