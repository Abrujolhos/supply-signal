import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analytics/engine";
import { project } from "@/lib/analytics/forecast";
import { DATASET_FILES, EXAMPLES } from "@/lib/data/demo";
import { ingestTable, type IngestResult } from "@/lib/ingest/ingest";
import { readFile } from "@/lib/ingest/read";
import { detectKind } from "@/lib/ingest/schema";
import type { DatasetKind, Datasets } from "@/lib/types";

async function loadExample(folder: string) {
  const results = {} as Record<DatasetKind, IngestResult>;
  for (const name of readdirSync(`examples/${folder}`).filter((f) => !f.endsWith(".md"))) {
    const table = await readFile(new File([readFileSync(`examples/${folder}/${name}`)], name));
    const kind = detectKind(table.headers, name)!; // as when the files are dropped on the Data Room
    results[kind] = ingestTable(table, kind);
  }
  const data = Object.fromEntries(Object.entries(results).map(([k, r]) => [k, r.records])) as unknown as Datasets;
  const stats = {
    duplicateFeedbackRows: results.feedback.duplicates.length,
    duplicateTransactionRows: results.transactions.duplicates.length,
    rejectedRows: Object.values(results).reduce((a, r) => a + r.rejected.length, 0),
  };
  return { results, analysis: analyze(data, { stats }) };
}

const EXPECTED: Record<string, string[]> = {
  "example-1-quality-drop": ["procurement_exposure:P-101", "quality_signal:P-101"],
  "example-2-stock-outs": ["availability_substitution:P-201"],
  "example-3-price-up": ["price_value:P-301"],
  "example-4-one-site": ["data_quality:duplicates", "data_quality:supplier-references", "location_issue:P-401:Riverside Campus"],
};

describe("example sets", () => {
  it("lists every folder", () => {
    expect(EXAMPLES.map((e) => e.id)).toEqual(Object.keys(EXPECTED));
  });
  for (const example of EXAMPLES) {
    it(`${example.id} is read from its own files and shows exactly its story`, async () => {
      const { results, analysis } = await loadExample(example.id);
      expect(Object.keys(results).sort()).toEqual(Object.keys(DATASET_FILES).sort());
      for (const r of Object.values(results)) {
        expect(r.errors).toEqual([]);
        expect(r.rejected).toEqual([]);
        expect(r.records.length).toBeLessThan(400);
      }
      expect(analysis.findings.map((f) => f.id).sort()).toEqual(EXPECTED[example.id]);
      const signal = analysis.findings.find((f) => f.type !== "data_quality")!;
      const scenario = project(signal, analysis)!;
      expect(scenario.complaints.early).toBeLessThan(scenario.complaints.nothing);
    });
  }
});
