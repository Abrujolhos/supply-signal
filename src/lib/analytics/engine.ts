import { templateNarrator, type Narrator } from "../ai/narrator";
import type { Datasets } from "../types";
import { withDerivedMasters } from "./derive";
import { currenciesIn, dataGaps } from "./gaps";
import { setCurrency } from "./stats";
import { detectFindings, type SourceStats } from "./findings";
import { linkDatasets, type ConfirmedMatches, type Linked } from "./link";
import { monthOf, share } from "./stats";

export interface QualityComponent {
  label: string;
  value: number; // 0..1
  weight: number;
  detail: string;
}

export interface Quality {
  score: number; // 0..100
  components: QualityComponent[];
}

export interface Coverage {
  feedbackLinked: number;
  spendWithSupplier: number;
  productsWithFeedback: number;
  overall: number;
}

export interface AnalyzeOptions {
  confirmed?: ConfirmedMatches;
  /** Symbol chosen by the reader; used only when no file names a currency. A label: nothing is converted. */
  currencyLabel?: string;
  stats?: SourceStats;
  narrator?: Narrator;
}

const NO_STATS: SourceStats = { duplicateFeedbackRows: 0, duplicateTransactionRows: 0, rejectedRows: 0 };

function qualityOf(linked: Linked, stats: SourceStats): Quality {
  const { feedback, products, transactions } = linked;
  const filled = (values: unknown[]) => share(values.filter((v) => v !== "" && v !== null).length, values.length);
  // a column the files never had is reported as a gap, not counted as blank
  const fields = [
    feedback.map((f) => f.productId),
    feedback.map((f) => f.location),
    feedback.map((f) => f.rating),
    transactions.map((t) => t.supplierId),
    transactions.map((t) => t.location),
    products.map((p) => p.supplierId),
  ]
    .map(filled)
    .filter((share) => share > 0);
  const completeness = fields.reduce((a, b) => a + b, 0) / (fields.length || 1);
  const total = feedback.length + transactions.length + products.length;
  const duplicates = stats.duplicateFeedbackRows + stats.duplicateTransactionRows + products.filter((p) => p.duplicateOf).length;
  const components: QualityComponent[] = [
    { label: "Completeness of key fields", value: completeness, weight: 0.3, detail: "Product, location, rating and supplier fields that are filled." },
    { label: "Valid rows", value: 1 - share(stats.rejectedRows, total + stats.rejectedRows), weight: 0.2, detail: `${stats.rejectedRows} rows rejected at import.` },
    { label: "Uniqueness", value: 1 - share(duplicates, total + duplicates), weight: 0.2, detail: `${duplicates} duplicate records.` },
    { label: "Feedback linked to a product", value: share(feedback.filter((f) => f.match.targetId).length, feedback.length), weight: 0.15, detail: "Share of feedback usable in cross-source analysis." },
    { label: "Purchases linked to a supplier", value: share(transactions.filter((t) => t.supplierMatch.targetId).length, transactions.length), weight: 0.15, detail: "Share of purchase records with a known supplier." },
  ];
  const used = components.filter((c) => (transactions.length || c.label !== "Purchases linked to a supplier") && (feedback.length || c.label !== "Feedback linked to a product"));
  const score = Math.round((used.reduce((acc, c) => acc + c.value * c.weight, 0) / used.reduce((acc, c) => acc + c.weight, 0)) * 100);
  return { score, components: used };
}

function coverageOf(linked: Linked): Coverage {
  const { feedback, transactions, products } = linked;
  const spend = transactions.reduce((a, t) => a + t.amount, 0);
  const withSupplier = transactions.reduce((a, t) => a + (t.supplierMatch.targetId ? t.amount : 0), 0);
  const active = products.filter((p) => !p.duplicateOf);
  const reviewed = new Set(feedback.map((f) => f.match.targetId).filter(Boolean));
  const feedbackLinked = share(feedback.filter((f) => f.match.targetId).length, feedback.length);
  const spendWithSupplier = share(withSupplier, spend);
  const productsWithFeedback = share(active.filter((p) => reviewed.has(p.id)).length, active.length);
  return { feedbackLinked, spendWithSupplier, productsWithFeedback, overall: transactions.length ? (feedbackLinked + spendWithSupplier + productsWithFeedback) / 3 : (feedbackLinked + productsWithFeedback) / 2 };
}

/** Symbols the reader may choose when the files name no currency. */
export const CURRENCY_LABELS = [
  { code: "", symbol: "", label: "None" },
  { code: "EUR", symbol: "€", label: "EUR (€)" },
  { code: "USD", symbol: "$", label: "USD ($)" },
  { code: "GBP", symbol: "£", label: "GBP (£)" },
  { code: "CHF", symbol: "CHF ", label: "CHF" },
  { code: "BRL", symbol: "R$", label: "BRL (R$)" },
] as const;

export interface CurrencyState {
  /** none: amounts but no file names a currency; single: one; mixed: more than one, or some files name none; absent: no amounts at all. */
  mode: "none" | "single" | "mixed" | "absent";
  stated: string[]; // symbols the files name
  symbol: string; // what amounts are shown with
  chosen: boolean; // the symbol is the reader's label, not the files'
}

/** The files decide when they name one currency; the reader's label is used only when they name none. */
export function currencyOf(currencies: string[], label: string): CurrencyState {
  const stated = currencies.filter(Boolean);
  const known = CURRENCY_LABELS.some((c) => c.symbol === label);
  if (!currencies.length) return { mode: "absent", stated, symbol: "", chosen: false };
  if (!stated.length) return { mode: "none", stated, symbol: known ? label : "", chosen: known && label !== "" };
  if (currencies.length === 1) return { mode: "single", stated, symbol: stated[0], chosen: false };
  return { mode: "mixed", stated, symbol: "", chosen: false };
}

/** The whole deterministic pipeline: link, classify, detect, score. */
export function analyze(loaded: Datasets, options: AnalyzeOptions = {}) {
  const { data, derived } = withDerivedMasters(loaded);
  const started = performance.now();
  const linked = linkDatasets(data, options.confirmed);
  const stats = options.stats ?? NO_STATS;
  // set before detection: the findings write amounts into their facts
  const currency = currencyOf(currenciesIn(data), options.currencyLabel ?? "");
  setCurrency(currency.symbol);
  const months = [...new Set([...linked.feedback, ...linked.transactions].map((x) => monthOf(x.date)))].sort();
  const result = {
    ...linked,
    months,
    /** Sources that were not provided and were read from the other records. */
    derived,
    gaps: dataGaps(data, derived, currency.chosen ? currency.symbol : ""),
    currency,
    // findings compare what people say with what was bought; either one of the two is the minimum
    findings: data.products.length && (data.feedback.length || data.transactions.length) ? detectFindings(linked, stats, options.narrator ?? templateNarrator) : [],
    quality: qualityOf(linked, stats),
    coverage: coverageOf(linked),
  };
  return { ...result, ms: Math.round(performance.now() - started) };
}

export type Analysis = ReturnType<typeof analyze>;
