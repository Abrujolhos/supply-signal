import { describe, expect, it } from "vitest";
import spec from "../validation/expected_scenarios.json";
import { loadDemo } from "./helpers";

const { results, analysis } = loadDemo();

type Expectation = { type: string; id?: string; productId?: string; supplierId?: string; location?: string };
const expectations = spec.scenarios.map((s) => s.expect as Expectation);

describe("demo dataset", () => {
  it("imports all four sources", () => {
    expect(results.feedback.records).toHaveLength(1500 - spec.duplicates.feedbackRows);
    expect(results.transactions.records).toHaveLength(5000 - spec.duplicates.transactionRows);
    expect(results.products.records).toHaveLength(102);
    expect(results.suppliers.records).toHaveLength(25);
    for (const r of Object.values(results)) expect(r.errors).toEqual([]);
  });
  it("detects the duplicate catalogue records", () => {
    expect(analysis.products.filter((p) => p.duplicateOf)).toHaveLength(spec.duplicates.catalogueRecords);
  });
});

describe("planted scenarios", () => {
  spec.scenarios.forEach((s, i) => {
    it(`${s.key}: ${s.what}`, () => {
      const e = expectations[i];
      const hit = analysis.findings.find(
        (f) =>
          f.type === e.type &&
          (!e.id || f.id === e.id) &&
          (!e.productId || f.productIds.includes(e.productId)) &&
          (!e.supplierId || f.supplierIds.includes(e.supplierId)) &&
          (!e.location || f.locations.includes(e.location)),
      );
      expect(hit, `missing ${s.key}; got ${analysis.findings.map((f) => f.id).join(", ")}`).toBeDefined();
    });
  });
  it("does not flood the user with false positives", () => {
    expect(analysis.findings.length).toBeLessThanOrEqual(spec.controls.maxFindings);
    const planted = new Set(expectations.map((e) => e.productId));
    const productLevel = ["quality_signal", "availability_substitution", "price_value", "procurement_exposure", "location_issue"];
    const stray = analysis.findings.filter((f) => productLevel.includes(f.type) && !planted.has(f.productIds[0]));
    expect(stray.map((f) => f.id)).toEqual([]);
  });
});

describe("traceability and governance", () => {
  it("links every finding to underlying records", () => {
    for (const f of analysis.findings) {
      const n = f.evidence.feedbackRows.length + f.evidence.transactionRows.length + f.evidence.productRows.length;
      expect(n, f.id).toBeGreaterThan(0);
      expect(f.facts.length, f.id).toBeGreaterThan(0);
      expect(f.actions.length, f.id).toBeGreaterThan(0);
      expect(f.limitations.length, f.id).toBeGreaterThan(0);
    }
  });
  it("never states that a supplier caused something", () => {
    for (const f of analysis.findings) {
      const text = [f.title, f.description, f.interpretation, ...f.implications, ...f.observations].join(" ");
      expect(text, f.id).not.toMatch(/\bcaused by\b|\bis causing\b|\bresponsible for\b/i);
    }
  });
  it("offers alternatives for the availability signal", () => {
    const f = analysis.findings.find((x) => x.type === "availability_substitution");
    expect(f?.alternatives?.length).toBeGreaterThan(0);
  });
  it("produces a data quality score between 0 and 100", () => {
    expect(analysis.quality.score).toBeGreaterThan(80);
    expect(analysis.quality.score).toBeLessThanOrEqual(100);
  });
  it("is deterministic", () => {
    expect(loadDemo().analysis.findings.map((f) => f.id)).toEqual(analysis.findings.map((f) => f.id));
  });
});
