/** The same engine as the browser, run on the demo files (or on SUPPLY_DATA_DIR) for the API and MCP. */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { findingPacket, overviewPacket } from "@/lib/ai/evidence";
import { analyze, type Analysis } from "@/lib/analytics/engine";
import { DATASET_FILES } from "@/lib/data/demo";
import { ingestTable } from "@/lib/ingest/ingest";
import { parseCsv } from "@/lib/ingest/read";
import { DATASET_KINDS, type Datasets } from "@/lib/types";
import { runAi } from "./ai/run";

const ROOT = resolve(import.meta.dirname, "../..");
export const synthetic = !process.env.SUPPLY_DATA_DIR;
let memo: Analysis | null = null;

export function analysis(): Analysis {
  if (memo) return memo;
  const folder = process.env.SUPPLY_DATA_DIR || join(ROOT, "public", "demo");
  // a file that is not there is a gap the analysis reports, not an error
  const read = (file: string) => (existsSync(join(folder, file)) ? readFileSync(join(folder, file), "utf8") : "");
  const results = DATASET_KINDS.map((kind) => [kind, ingestTable(parseCsv(read(DATASET_FILES[kind]), DATASET_FILES[kind]), kind)] as const);
  const of = (kind: string) => results.find(([k]) => k === kind)![1];
  memo = analyze(Object.fromEntries(results.map(([k, r]) => [k, r.records])) as unknown as Datasets, {
    stats: {
      duplicateFeedbackRows: of("feedback").duplicates.length,
      duplicateTransactionRows: of("transactions").duplicates.length,
      rejectedRows: results.reduce((a, [, r]) => a + r.rejected.length, 0),
    },
  });
  return memo;
}

export const listFindings = () =>
  analysis().findings.map((f) => ({ id: f.id, title: f.title, type: f.type, priority: f.priority, priority_score: f.priorityScore, evidence_strength: f.confidence }));

export function getFinding(id: string) {
  const finding = analysis().findings.find((f) => f.id === id);
  if (!finding) return null;
  const { evidence, ...rest } = finding;
  return { ...rest, evidence_counts: { feedback: evidence.feedbackRows.length, transactions: evidence.transactionRows.length } };
}

export const overview = () => overviewPacket(analysis());
export const dataQuality = () => ({ quality: analysis().quality, coverage: analysis().coverage });

export function searchFeedback(filter: { product?: string; sentiment?: string; text?: string; limit?: number }) {
  const has = (value: string, part?: string) => !part || value.toLowerCase().includes(part.toLowerCase());
  return analysis()
    .feedback.filter((f) => has(f.productName, filter.product) && has(f.comment, filter.text) && (!filter.sentiment || f.sentiment === filter.sentiment))
    .slice(0, Math.min(Math.max(filter.limit || 20, 1), 100))
    .map((f) => ({ date: f.date, site: f.location, product: f.productName, rating: f.rating, sentiment: f.sentiment, comment: f.comment, source_row: f.source.row }));
}

export async function interpretFinding(id: string) {
  const finding = analysis().findings.find((f) => f.id === id);
  return finding ? runAi({ task: "interpret", packet: findingPacket(finding, analysis()), synthetic }) : null;
}

export const ask = (question: string) => runAi({ task: "ask", packet: overviewPacket(analysis()), question, synthetic });
