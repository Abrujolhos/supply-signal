import { describe, expect, it } from "vitest";
import { dailySeries, DEFAULT_SETTINGS, errorGroups, percentile, periodKpis, timeSaved, type HqEvent } from "@/lib/hq/metrics";

const NOW = new Date("2026-12-12T12:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86400000).toISOString();
const events: HqEvent[] = [
  { at: ago(1), type: "analysis", ms: 100, records: 6000, findings: 12 },
  { at: ago(2), type: "analysis", ms: 300, records: 6000, findings: 12 },
  { at: ago(3), type: "export", format: "pdf" },
  { at: ago(40), type: "export", format: "xlsx" },
  { at: ago(1), type: "review", status: "confirmed", findingId: "a" },
  { at: ago(1), type: "error", module: "import", message: "Row 12: bad value 'x'" },
  { at: ago(2), type: "error", module: "import", message: "Row 99: bad value 'y'" },
];

describe("HQ metrics", () => {
  it("counts the period and compares it with the previous one", () => {
    const k = periodKpis(events, 30, NOW);
    expect(k.exports).toEqual({ value: 1, previous: 1 });
    expect(k.analyses).toEqual({ value: 2, previous: 0 });
    expect(k.reviews.value).toBe(1);
  });
  it("builds one point per day", () => {
    const series = dailySeries(events, 7, NOW);
    expect(series).toHaveLength(7);
    expect(series.reduce((a, d) => a + d.actions, 0)).toBe(4);
  });
  it("estimates time saved from editable assumptions", () => {
    const s = timeSaved(events, 30, DEFAULT_SETTINGS, NOW);
    const minutes = 2 * DEFAULT_SETTINGS.minutes.analysis + DEFAULT_SETTINGS.minutes.export + DEFAULT_SETTINGS.minutes.review;
    expect(s.minutes).toBe(minutes);
    expect(s.value).toBeCloseTo((minutes / 60) * DEFAULT_SETTINGS.hourlyRate);
    expect(s.cost).toBe(0);
  });
  it("groups errors by normalised message", () => {
    const groups = errorGroups(events);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ module: "import", count: 2 });
  });
  it("computes percentiles", () => {
    expect(percentile([100, 300], 0.5)).toBe(100);
    expect(percentile([100, 300], 0.95)).toBe(300);
    expect(percentile([], 0.5)).toBeNull();
  });
});
