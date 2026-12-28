import { describe, expect, it } from "vitest";
import { DEFAULT_ASSUMPTIONS, project } from "@/lib/analytics/forecast";
import { loadDemo } from "./helpers";

const { analysis } = loadDemo();
const lasagne = analysis.findings.find((f) => f.id === "quality_signal:PRD-001")!;

describe("what-happens-next scenarios", () => {
  it("orders the scenarios: acting now beats acting late, which beats doing nothing", () => {
    for (const finding of analysis.findings) {
      const p = project(finding, analysis);
      if (!p) continue;
      expect(p.complaints.early, finding.id).toBeLessThanOrEqual(p.complaints.late);
      expect(p.complaints.late, finding.id).toBeLessThanOrEqual(p.complaints.nothing);
      for (const series of Object.values(p.rate))
        for (const r of series) {
          expect(r).toBeGreaterThanOrEqual(0);
          expect(r).toBeLessThanOrEqual(0.95);
        }
    }
  });
  it("starts from the recorded recent rate and aims back at the earlier level", () => {
    const p = project(lasagne, analysis)!;
    expect(p.current).toBeCloseTo(22 / 27, 5);
    expect(p.target).toBeCloseTo(9 / 81, 5);
    expect(p.future).toHaveLength(DEFAULT_ASSUMPTIONS.horizon);
    expect(p.future[0]).toBe("2026-12");
    expect(p.rate.early.at(-1)!).toBeLessThan(0.25);
    expect(p.rate.nothing.at(-1)!).toBeGreaterThanOrEqual(p.current);
  });
  it("follows the assumptions", () => {
    const slow = project(lasagne, analysis, { ...DEFAULT_ASSUMPTIONS, recovery: 0.1 })!;
    const fast = project(lasagne, analysis, { ...DEFAULT_ASSUMPTIONS, recovery: 0.9 })!;
    expect(fast.complaints.early).toBeLessThan(slow.complaints.early);
  });
  it("gives no scenario for data quality findings", () => {
    expect(project(analysis.findings.find((f) => f.type === "data_quality")!, analysis)).toBeNull();
  });
});
