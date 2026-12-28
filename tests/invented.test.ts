import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analytics/engine";
import { suggestions } from "@/lib/ai/evidence";
import type { Extraction } from "@/lib/ai/contracts";
import { buildJob } from "@/server/ai/tasks";
import { checkGrounding } from "@/server/ai/grounding";
import { loadDemo } from "./helpers";

const { data } = loadDemo();
const feedbackOnly = () => analyze({ feedback: data.feedback.map((f) => ({ ...f, location: "", region: "" })), transactions: [], products: [], suppliers: [] });

describe("running text read by a model", () => {
  const read = (text: string, record: Record<string, unknown>) =>
    (buildJob("extract", { text }).parse({ records: [{ product: "Tomato Soup", comment: "was cold", ...record }] }) as Extraction).records[0];
  const text = "Report 2026. On 3 March 2026 a guest in Porto said the Tomato Soup was cold. Rated 2 out of 5.";

  it("keeps what the document says", () => {
    expect(read(text, { date: "2026-03-03", location: "Porto", rating: 2 })).toMatchObject({ date: "2026-03-03", location: "Porto", rating: 2 });
  });
  it("drops a site or a rating that the document does not give", () => {
    expect(read(text, { date: "2026-03-03", location: "Lisbon", rating: 1 })).toMatchObject({ location: "", rating: null });
    expect(read("On 3 March 2026 the Tomato Soup was cold.", { date: "2026-03-03", rating: 3 })).toMatchObject({ rating: null });
  });
  it("drops a record whose date is not written in the document", () => {
    expect(read("In 2026 the Tomato Soup was cold.", { date: "2026-07-14" })).toBeUndefined();
    for (const written of ["2026-07-14", "14/07/2026", "July 14, 2026", "14 de julho de 2026"])
      expect(read(`${written}: the Tomato Soup was cold.`, { date: "2026-07-14" }), written).toBeDefined();
  });
});

describe("facts may not bring what the files do not hold", () => {
  const evidence = { total: "1,234", data_not_provided: ["Currency of the amounts: unknown", "Locations: none", "Which supplier provides each product: unknown"] };
  it("rejects a currency or a count of sites and suppliers, but not in the model's own thinking", () => {
    expect(checkGrounding({ summary: "Recent purchases total €1,234." }, evidence)).not.toEqual([]);
    expect(checkGrounding({ summary: "Recent purchases total 1,234 EUR." }, evidence)).not.toEqual([]);
    expect(checkGrounding({ summary: "It is seen at 3 sites." }, evidence)).not.toEqual([]);
    expect(checkGrounding({ summary: "It touches 4 suppliers." }, evidence)).not.toEqual([]);
    expect(checkGrounding({ summary: "The total is 1,234.", assumptions: ["Assume €2 a bar across 3 sites."] }, evidence)).toEqual([]);
  });
});

describe("quality and wording follow the files that were given", () => {
  it("does not count a column the files never had, nor a source that was not loaded", () => {
    const bare = feedbackOnly().quality.components[0];
    expect(bare.value).toBeGreaterThan(0.95);
    const onlyPurchases = analyze({ feedback: [], transactions: data.transactions, products: data.products, suppliers: data.suppliers });
    expect(onlyPurchases.quality.components.map((c) => c.label)).not.toContain("Feedback linked to a product");
  });
  it("does not describe purchases, a catalogue or alternatives that are not there", () => {
    const a = feedbackOnly();
    const words = JSON.stringify(a.findings.map((f) => [f.description, f.facts, f.implications, f.actions]));
    expect(words).not.toMatch(/transaction rows|catalogue records|found in the catalogue|same subcategory|listed alternatives|across sites/i);
    expect(suggestions(a).join(" ")).not.toMatch(/supplier|money|save/i);
  });
});
