import { readFileSync } from "node:fs";
import { parseCsv } from "@/lib/ingest/read";
import { ingestTable, type IngestResult } from "@/lib/ingest/ingest";
import { analyze } from "@/lib/analytics/engine";
import { DATASET_FILES } from "@/lib/data/demo";
import type { DatasetKind, Datasets } from "@/lib/types";

export function loadDemo() {
  const results = {} as Record<DatasetKind, IngestResult>;
  for (const [kind, file] of Object.entries(DATASET_FILES) as [DatasetKind, string][]) {
    const table = parseCsv(readFileSync(`public/demo/${file}`, "utf8"), file);
    results[kind] = ingestTable(table, kind);
  }
  const data = Object.fromEntries(Object.entries(results).map(([k, r]) => [k, r.records])) as unknown as Datasets;
  const stats = {
    duplicateFeedbackRows: results.feedback.duplicates.length,
    duplicateTransactionRows: results.transactions.duplicates.length,
    rejectedRows: Object.values(results).reduce((a, r) => a + r.rejected.length, 0),
  };
  return { results, data, analysis: analyze(data, { stats }) };
}
