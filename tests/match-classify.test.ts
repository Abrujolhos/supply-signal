import { describe, expect, it } from "vitest";
import { buildIndex, matchEntity } from "@/lib/match/matcher";
import { classify } from "@/lib/classify/classify";

const index = buildIndex([
  { id: "PRD-001", name: "Roasted Vegetable Lasagne" },
  { id: "PRD-002", name: "Chicken Caesar Wrap" },
]);

describe("entity matching", () => {
  it("prefers exact identifiers", () => {
    expect(matchEntity("PRD-001", "Chicken Caesar Wrap", index)).toMatchObject({ targetId: "PRD-001", method: "exact_id", confidence: 1 });
  });
  it("tolerates identifier formatting", () => {
    expect(matchEntity("prd 1", "", index)).toMatchObject({ targetId: "PRD-001", method: "normalised_id" });
  });
  it("matches names ignoring case and spacing", () => {
    expect(matchEntity("", "CHICKEN  CAESAR WRAP", index)).toMatchObject({ targetId: "PRD-002", method: "exact_name" });
  });
  it("only suggests, never links, a weak name similarity", () => {
    const m = matchEntity("", "Chicken Wrap", index);
    expect(m.targetId).toBe("");
    expect(m.suggestion?.targetId).toBe("PRD-002");
  });
  it("leaves unrelated names unmatched without a suggestion", () => {
    expect(matchEntity("", "Daily special", index)).toEqual({ targetId: "", method: "none", confidence: 0 });
  });
  it("does not link an unknown identifier by a loose name", () => {
    expect(matchEntity("PRD-999", "Chicken Wrap", index).targetId).toBe("");
  });
});

describe("rule-based classification", () => {
  it("handles negation", () => {
    expect(classify("The food was not fresh", null).sentiment).toBe("negative");
    expect(classify("Loved it, not bland at all", null).sentiment).toBe("positive");
  });
  it("extracts topics", () => {
    expect(classify("Out of stock again", 1).topics).toContain("availability");
    expect(classify("Too expensive for a small portion", 2).topics).toContain("price_value");
    expect(classify("Bland and soggy", 1).topics).toContain("taste_texture");
    expect(classify("Slow service and a long queue", 2).topics).toContain("service");
    expect(classify("The product looked spoiled", 1).topics).toContain("quality");
  });
  it("falls back to the rating when the text says nothing", () => {
    expect(classify("", 5)).toMatchObject({ sentiment: "positive", basis: "rating" });
    expect(classify("", null)).toMatchObject({ sentiment: "neutral", basis: "none" });
  });
});

describe("review findings, 2026-12-12", () => {
  const sized = buildIndex([{ id: "PRD-026", name: "Barista Oat Drink 1L" }]);
  it("never links a similar name by itself", () => {
    const m = matchEntity("", "Chicken Ceasar Wrap", index);
    expect(m.targetId).toBe("");
    expect(m.suggestion?.targetId).toBe("PRD-002");
  });
  it("does not even suggest a different pack size", () => {
    expect(matchEntity("", "Barista Oat Drink 2L", sized)).toEqual({ targetId: "", method: "none", confidence: 0 });
    expect(matchEntity("", "Barista Oat Drnk 1L", sized).suggestion?.targetId).toBe("PRD-026");
  });
  it("keeps a middle rating neutral unless the text is clearly one-sided", () => {
    expect(classify("Acceptable, I have had better and worse.", 3).sentiment).toBe("neutral");
    expect(classify("Fine for a quick lunch.", 3).sentiment).toBe("neutral");
    expect(classify("Bland, soggy and cold", 3).sentiment).toBe("negative");
  });
});
