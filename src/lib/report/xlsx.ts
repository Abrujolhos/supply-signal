import * as XLSX from "xlsx";
import { BRAND } from "../branding";
import type { Analysis } from "../analytics/engine";
import { FINDING_TYPE_LABELS, type Review } from "../types";
import type { Brief } from "./brief";

const MAX_CELL = 32000;

function sheet(rows: (string | number)[][]) {
  // strings are written as text cells, so uploaded content is never run as a formula
  const ws = XLSX.utils.aoa_to_sheet(rows.map((r) => r.map((c) => (typeof c === "string" ? c.slice(0, MAX_CELL) : c))));
  ws["!cols"] = rows[0].map((_, i) => ({ wch: Math.min(60, Math.max(10, ...rows.slice(0, 200).map((r) => String(r[i] ?? "").length))) }));
  return ws;
}

export function findingsWorkbook(a: Analysis, brief: Brief, reviews: Record<string, Review>): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const add = (name: string, rows: (string | number)[][]) => XLSX.utils.book_append_sheet(wb, sheet(rows), name);

  add("About", [
    ["Report", brief.title],
    ["Generated", brief.generated],
    ["Data", brief.synthetic ? "SYNTHETIC demonstration data" : "Imported files"],
    ["Note", "Signals are associations to investigate, not proof of cause."],
    ...(BRAND.footer ? [["Note", BRAND.footer]] : []),
  ]);
  add("Findings", [
    ["ID", "Type", "Title", "Description", "Priority", "Score", "Confidence", "Products", "Suppliers", "Locations", "From", "To", "Spend in scope", "Facts", "Observations", "Interpretation", "Suggested actions", "Limitations", "Validation", "Notes"],
    ...a.findings.map((f) => [
      f.id, FINDING_TYPE_LABELS[f.type], f.title, f.description, f.priority, f.priorityScore, f.confidence,
      f.productIds.join(", "), f.supplierIds.join(", "), f.locations.join(", "), f.period.from, f.period.to, Math.round(f.exposureSpend),
      f.facts.join("\n"), f.observations.join("\n"), f.interpretation, f.actions.join("\n"), f.limitations.join("\n"),
      reviews[f.id]?.status ?? "open", reviews[f.id]?.note ?? "",
    ]),
  ]);
  add("Feedback evidence", [
    ["Finding ID", "Source file", "Row", "Date", "Location", "Product ID", "Rating", "Comment", "Estimated sentiment"],
    ...a.findings.flatMap((f) =>
      f.evidence.feedbackRows.map((i) => {
        const x = a.feedback[i];
        return [f.id, x.source.file, x.source.row, x.date, x.location, x.match.targetId, x.rating ?? "", x.comment, x.sentiment];
      }),
    ),
  ]);
  add("Purchase evidence", [
    ["Finding ID", "Source file", "Row", "Date", "Location", "Product ID", "Supplier ID", "Quantity", "Unit price", "Amount"],
    ...a.findings.flatMap((f) =>
      f.evidence.transactionRows.map((i) => {
        const x = a.transactions[i];
        return [f.id, x.source.file, x.source.row, x.date, x.location, x.productMatch.targetId, x.supplierId, x.quantity, x.unitPrice, x.amount];
      }),
    ),
  ]);
  add("Catalogue evidence", [
    ["Finding ID", "Source file", "Row", "Product ID", "Name", "Category", "Supplier ID", "Duplicate of"],
    ...a.findings.flatMap((f) =>
      f.evidence.productRows.map((i) => {
        const x = a.products[i];
        return [f.id, x.source.file, x.source.row, x.id, x.name, x.category, x.supplierId, x.duplicateOf];
      }),
    ),
  ]);
  add("Data quality", [
    ["Measure", "Value %", "Weight %", "Detail"],
    ...a.quality.components.map((c) => [c.label, Math.round(c.value * 1000) / 10, c.weight * 100, c.detail]),
    ["Score", a.quality.score, 100, "Weighted average"],
  ]);
  return wb;
}
