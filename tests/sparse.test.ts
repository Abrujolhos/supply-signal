import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analytics/engine";
import { loadDemo } from "./helpers";

// feedback with no locations and no purchase records, as public review data comes
const { data } = loadDemo();
const analysis = analyze({ ...data, transactions: [], feedback: data.feedback.map((f) => ({ ...f, location: "" })) });
const words = (f: (typeof analysis.findings)[number]) => [f.description, f.interpretation, ...f.facts].join(" ");

describe("data without locations or purchases", () => {
  it("does not talk about what it was not given", () => {
    const quality = analysis.findings.filter((f) => f.type === "quality_signal");
    expect(quality.length).toBeGreaterThan(0);
    for (const f of quality) {
      expect(words(f)).not.toMatch(/0 locations|several locations/);
      expect(words(f)).not.toMatch(/€0|purchases of this product/);
    }
  });
});
