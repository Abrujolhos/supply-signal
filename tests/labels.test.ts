import { describe, expect, it } from "vitest";
import { shorten } from "../src/lib/labels";

describe("shorten", () => {
  it("leaves a name that fits", () => {
    expect(shorten("Snack Foods", 20)).toBe("Snack Foods");
  });
  it("cuts the middle, so both the brand and the pack size stay readable", () => {
    const out = shorten("Clif Bar - Organic Blueberry Crisp - Case of 12", 20);
    expect(out).toHaveLength(20);
    expect(out.startsWith("Clif Bar")).toBe(true);
    expect(out.endsWith("of 12")).toBe(true);
    expect(out).toContain("…");
  });
});
