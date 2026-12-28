/** Builds the executive brief as plain data, shared by the screen, PDF and XLSX. */
import { BRAND } from "../branding";
import { productMap, productSummaries, sentimentCounts, supplierSummaries, topicCounts } from "../analytics/aggregate";
import type { Analysis } from "../analytics/engine";
import { project } from "../analytics/forecast";
import { money, pct, share } from "../analytics/stats";
import { DATASET_LABELS, TOPIC_LABELS, type Finding, type Review } from "../types";

export interface Section {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
  table?: { head: string[]; rows: string[][] };
}

export interface Brief {
  title: string;
  generated: string;
  synthetic: boolean;
  sections: Section[];
  findings: Finding[];
}

const STATUS = { open: "Not reviewed", confirmed: "Confirmed", dismissed: "Dismissed", investigating: "Investigating" };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function buildBrief(a: Analysis, reviews: Record<string, Review>, synthetic: boolean, now = new Date()): Brief {
  const products = productMap(a);
  const supplierName = new Map(a.suppliers.map((s) => [s.id, s.name]));
  // dismissed findings are left out of the narrative and listed separately
  const open = a.findings.filter((f) => reviews[f.id]?.status !== "dismissed");
  const dismissed = a.findings.filter((f) => reviews[f.id]?.status === "dismissed");
  const signals = open.filter((f) => f.type !== "data_quality");
  const high = signals.filter((f) => f.priority === "high");
  const sentiment = sentimentCounts(a.feedback);
  const spend = a.transactions.reduce((s, t) => s + t.amount, 0);
  const exposedIds = new Set(high.flatMap((f) => (f.type === "supplier_link_conflict" ? [] : f.productIds)));
  const exposed = a.transactions.filter((t) => exposedIds.has(t.productMatch.targetId)).reduce((s, t) => s + t.amount, 0);
  const summaries = productSummaries(a.feedback, a.transactions, products);
  const bought = a.transactions.length > 0;
  const records = (n: number, source: string) => (a.derived.includes(source) ? `${n.toLocaleString("en-GB")} (read from the records)` : n ? n.toLocaleString("en-GB") : "Not provided");
  const dates = [...a.feedback, ...a.transactions].map((x) => x.date).sort();
  const row = (f: Finding) => [f.title, cap(f.priority), cap(f.confidence), STATUS[reviews[f.id]?.status ?? "open"]];

  const sections: Section[] = [
    {
      title: "1. Executive summary",
      paragraphs: [
        `Across ${a.feedback.length.toLocaleString("en-GB")} feedback records${bought ? ` and ${a.transactions.length.toLocaleString("en-GB")} purchase records` : ""}: ${signals.length} business ${signals.length === 1 ? "signal" : "signals"} and ${open.length - signals.length} data quality ${open.length - signals.length === 1 ? "issue" : "issues"}, ${high.length} of high priority. These are patterns to investigate, not established causes.`,
        !spend
          ? "No purchase records were loaded, so spend exposure is not shown."
          : high.length
          ? `Products named in high-priority signals account for ${money(exposed)} of ${money(spend)} total spend (${pct(share(exposed, spend), 1)}). This is exposure, not an estimate of loss or saving.`
          : "No high-priority signal was found.",
      ],
      bullets: high.slice(0, 5).map((f) => `${f.title}: ${f.description}`),
    },
    {
      title: a.gaps.length ? "2. Data sources, and what is not in the data" : "2. Data sources and coverage",
      bullets: a.gaps.map((g) => `${g.missing}: not in the data. ${g.effect} ${g.instead}`),
      table: {
        head: ["Source", "Records used"],
        rows: [
          [DATASET_LABELS.feedback, a.feedback.length.toLocaleString("en-GB")],
          [DATASET_LABELS.products, records(a.products.length, "Product Catalogue")],
          [DATASET_LABELS.suppliers, records(a.suppliers.length, "Supplier Master")],
          [DATASET_LABELS.transactions, records(a.transactions.length, "")],
        ],
      },
      paragraphs: [
        `Period ${dates[0] ?? "—"} to ${dates.at(-1) ?? "—"}. Data quality score ${a.quality.score}/100. ${pct(a.coverage.feedbackLinked, 1)} of feedback is linked to a product${bought ? ` and ${pct(a.coverage.spendWithSupplier, 1)} of spend to a supplier` : ""}.`,
      ],
    },
    { title: "3. Main findings", table: { head: ["Finding", "Priority", "Confidence", "Validation"], rows: open.map(row) } },
    {
      title: "4. Consumer experience signals",
      paragraphs: [
        `Estimated sentiment: ${pct(share(sentiment.positive, a.feedback.length))} positive, ${pct(share(sentiment.neutral, a.feedback.length))} neutral, ${pct(share(sentiment.negative, a.feedback.length))} negative.`,
      ],
      table: { head: ["Theme", "Negative mentions"], rows: topicCounts(a.feedback).filter((t) => t.negative).map((t) => [TOPIC_LABELS[t.topic], String(t.negative)]) },
    },
    {
      title: "5. Product insights",
      table: {
        head: ["Product", "Negative records", "Negative share", ...(bought ? ["Spend"] : [])],
        rows: [...summaries].sort((x, y) => y.negative - x.negative).slice(0, 8).map((p) => [p.name, String(p.negative), pct(p.negativeShare), ...(bought ? [money(p.spend)] : [])]),
      },
    },
    {
      title: "6. Supplier-related observations",
      paragraphs: ["Feedback is associated with suppliers through the catalogue. It is not a supplier performance rating."],
      bullets: open.filter((f) => f.type === "supplier_signal" || f.type === "supplier_link_conflict").map((f) => `${f.title}: ${f.description}`),
      table: {
        head: ["Supplier", ...(bought ? ["Spend billed"] : []), "Feedback", "Negative share"],
        rows: supplierSummaries(a.feedback, a.transactions, a)
          .filter((s) => s.feedback >= 20)
          .sort((x, y) => y.negativeShare - x.negativeShare)
          .slice(0, 6)
          .map((s) => [s.name, ...(bought ? [money(s.spend)] : []), String(s.feedback), pct(s.negativeShare)]),
      },
    },
    {
      title: "7. Procurement implications",
      bullets: [...new Set(signals.slice(0, 6).flatMap((f) => f.implications))],
    },
    {
      title: "8. Priority investigations",
      table: {
        head: ["Investigate", "Supplier", "First step"],
        rows: signals.slice(0, 6).map((f) => [f.title, f.supplierIds.map((id) => supplierName.get(id)).join(", ") || "—", f.actions[0]]),
      },
    },
    {
      title: "9. Data quality limitations",
      bullets: [
        ...open.filter((f) => f.type === "data_quality").map((f) => `${f.title}: ${f.description}`),
        "Sentiment and topics are rule-based estimates of free text.",
        "No delivery, batch, inspection, stock, waste or contract data was provided, so no cause can be established.",
        ...(dismissed.length ? [`Dismissed by a reviewer and left out above: ${dismissed.map((f) => f.title).join("; ")}.`] : []),
      ],
    },
    {
      title: "10. Recommended next steps",
      bullets: [
        `Validate the high-priority signals with ${a.feedback.some((f) => f.location) || a.transactions.some((t) => t.location) ? "site and category owners" : "the people responsible for these products"} before any commercial action.`,
        ...signals.slice(0, 3).map((f) => `${f.title}: ${f.actions[0]}`),
        "Fix supplier references and duplicate records at source, then re-run the analysis.",
        "Add delivery and non-conformance data to test whether the associations hold.",
      ],
    },
  ];
  const outlook = high.flatMap((f) => {
    const p = project(f, a);
    if (!p) return [];
    const end = p.future.length - 1;
    return [[f.title, pct(p.current), pct(p.rate.nothing[end]), pct(p.rate.early[end]), String(Math.max(0, p.complaints.nothing - p.complaints.early))]];
  });
  const implications = sections.find((x) => x.title.startsWith("7."));
  if (outlook.length && implications) {
    implications.paragraphs = [
      "If nothing is done: 6-month scenarios from the recent trend, assuming a fix shows after one month and then closes 40% of the gap each month. Scenarios, not predictions.",
    ];
    implications.table = { head: ["Finding", "Rate today", "Do nothing", "Act now", "Complaints avoided"], rows: outlook };
  }
  const reviewNotes = a.findings.filter((f) => reviews[f.id]?.note).map((f) => `${f.title} (${STATUS[reviews[f.id].status]}): ${reviews[f.id].note}`);
  if (reviewNotes.length) sections.push({ title: "Reviewer notes", bullets: reviewNotes });

  return { title: `${BRAND.name} — Executive Decision Brief`, generated: now.toISOString().slice(0, 10), synthetic, sections, findings: a.findings };
}
