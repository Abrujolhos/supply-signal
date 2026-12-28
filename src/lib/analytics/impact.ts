/**
 * Financial impact of the decisions open on a finding. Facts come only from purchase records; everything
 * else is an assumption the reader sets and sees beside the result. A figure whose input is missing is
 * not computed: it names what is missing. Findings on the same product are never added together.
 */
import type { Finding, Level, LinkedTransaction, Review } from "../types";
import type { Analysis } from "./engine";
import { DEFAULT_ASSUMPTIONS, project, type Projection } from "./forecast";
import type { PriceBenchmark } from "./price";
import { money, moneyExact, monthOf, pct, share, sum } from "./stats";

export interface ImpactAssumptions {
  /** Share of the price lost on a unit that draws the excess complaint (0..1); blank until the reader sets it. */
  loss: number | null;
  costAct: number | null;
  costInvestigate: number | null;
  monthsInvestigate: number;
  monthsDefer: number;
  switching: number | null;
  /** Probability that the signal is real, by the finding's confidence. */
  probability: Record<Level, number>;
  // the recovery assumptions of the scenarios (forecast.ts)
  horizon: number;
  actionLag: number;
  recovery: number;
}

export const DEFAULT_IMPACT: ImpactAssumptions = {
  loss: null,
  costAct: null,
  costInvestigate: null,
  monthsInvestigate: 1,
  monthsDefer: DEFAULT_ASSUMPTIONS.lateDelay,
  switching: null,
  probability: { high: 0.8, medium: 0.6, low: 0.4 },
  horizon: DEFAULT_ASSUMPTIONS.horizon,
  actionLag: DEFAULT_ASSUMPTIONS.actionLag,
  recovery: DEFAULT_ASSUMPTIONS.recovery,
};

/** The largest amount a reader may type for a cost or a monthly spend. */
export const COST_MAX = 1e9;

/**
 * Reads a number typed by the reader. Bounds are in the units typed (per cent for shares); a value out
 * of range or not a number is not used, and the reason names the range. Blank is "not set" where allowed.
 */
export function readInput(raw: string, { min = 0, max, percent = false, nullable = false }: { min?: number; max: number; percent?: boolean; nullable?: boolean }): { value: number | null } | { error: string } {
  const text = raw.trim();
  if (text === "" && nullable) return { value: null };
  const n = text === "" ? NaN : Number(text);
  if (!Number.isFinite(n) || n < min || n > max) return { error: `Not used: must be between ${min.toLocaleString("en-GB")} and ${max.toLocaleString("en-GB")}` };
  return { value: percent ? n / 100 : n };
}

/** A computed amount, or the inputs it is missing. The formula is always given. */
export interface Figure {
  value: number | null;
  formula: string;
  missing: string[];
  /** Rests on a monthly spend the reader typed, not on purchase records. */
  assumed: boolean;
}

export interface Alternative {
  productId: string;
  name: string;
  unitPrice: number;
  /** "recent" when priced on the recent months, "all" when it was bought only earlier. */
  pricedOn: "recent" | "all";
  negativeShare: number | null; // null when it has no feedback
  feedbackCount: number;
}

export interface ImpactFacts {
  recentMonths: string[];
  /** Null when the files hold no purchase of these products. */
  spendPerMonth: number | null;
  quantityPerMonth: number | null;
  unitPrice: number | null; // weighted, recent months
  price: PriceBenchmark | null;
  /** Paid each month above the category's own price change (price findings). */
  priceAbovePerMonth: number | null;
  /** An alternative the finding itself vetted on feedback, with purchases: the only one a switch is priced against. */
  alternative: Alternative | null;
  /** Other products of the subcategory with purchases, by name: their price is a fact, not a recommendation. */
  unvetted: Alternative[];
  /** Why no vetted alternative is priced, when there is none. */
  noAlternative: string;
}

export type DecisionKey = "act" | "investigate" | "defer" | "dismiss" | "switch";

export interface Decision {
  key: DecisionKey;
  name: string;
  what: string;
  parts: { label: string; figure: Figure }[];
  net: Figure;
  /** Dismiss: the expected cost left in place. */
  leftInPlace?: Figure;
  /** Switch: months for the saving to repay the switching cost. */
  payback?: Figure;
}

export interface FindingImpact {
  finding: Finding;
  probability: number;
  facts: ImpactFacts;
  spend: { value: number | null; source: "purchases" | "assumption" | "none" };
  /** Why no complaint scenario can be drawn, when it cannot. */
  noScenario: string;
  decisions: Decision[];
  /** Other open findings on one of the same products: never to be added to this one. */
  overlaps: string[];
}

export const DECISIONS: { key: DecisionKey; name: string; what: string }[] = [
  { key: "act", name: "Act now", what: "Fix the cause now; the scenario recovers after the action lag." },
  { key: "investigate", name: "Investigate first", what: "Investigate, then act if the signal holds." },
  { key: "defer", name: "Defer", what: "Act later, after the deferral." },
  { key: "dismiss", name: "Dismiss", what: "Do nothing; the expected cost stays in place." },
  { key: "switch", name: "Change supplier or product", what: "Buy an alternative the finding vetted on feedback instead." },
];

/** Shown wherever a price is compared with a product nobody vetted. */
export const PRICE_ONLY = "Price difference only; not like-for-like, fit and quality not assessed";

/** An amount with its sign in front of the symbol. */
export const signed = (x: number) => (x < 0 ? `−${money(-x)}` : money(x));

const recentCount = (months: string[]) => Math.max(1, Math.min(3, Math.floor(months.length / 2)));
const n2 = (x: number) => x.toFixed(2);
const months = (n: number) => `${n} month${n === 1 ? "" : "s"}`;
const remainingMonths = (n: number) => `${n} remaining month${n === 1 ? "" : "s"}`;
const label = (s: number | null, assumed: boolean) => (s === null ? "monthly spend" : `${signed(s)} a month${assumed ? " (your assumption)" : ""}`);

const figure = (value: number | null, formula: string, missing: string[], assumed = false): Figure =>
  missing.length ? { value: null, formula, missing, assumed } : { value, formula, missing: [], assumed };

/** Products, site and transactions a finding is about. */
function scopeOf(finding: Finding, analysis: Analysis) {
  const products = new Set(finding.productIds);
  const site = finding.type === "location_issue" ? finding.locations[0] ?? "" : "";
  const tx = analysis.transactions.filter((t) => products.has(t.productMatch.targetId) && (!site || t.location === site));
  return { products, tx };
}

const unitPriceOf = (tx: LinkedTransaction[]) => {
  const q = sum(tx.map((t) => t.quantity));
  return q ? sum(tx.map((t) => t.amount)) / q : null;
};

function alternativeFor(finding: Finding, analysis: Analysis): { alternative: Alternative | null; unvetted: Alternative[]; why: string } {
  const none = (why: string) => ({ alternative: null, unvetted: [], why });
  if (finding.productIds.length !== 1) return none(`The finding covers ${finding.productIds.length} products; a switch is assessed one product at a time.`);
  const id = finding.productIds[0];
  const own = analysis.products.find((p) => p.id === id && !p.duplicateOf);
  if (!own?.subcategory) return none("The files give no subcategory for this product, so no comparable alternative can be named.");
  if (!analysis.transactions.length) return none("No purchase records, so no alternative can be priced.");
  const recent = new Set(analysis.months.slice(-recentCount(analysis.months)));
  const linked = analysis.feedback.filter((f) => f.match.targetId);
  const candidates = analysis.products
    .filter((p) => !p.duplicateOf && p.id !== id && p.subcategory === own.subcategory)
    .map((p): Alternative | null => {
      const tx = analysis.transactions.filter((t) => t.productMatch.targetId === p.id);
      const late = tx.filter((t) => recent.has(monthOf(t.date)));
      const price = unitPriceOf(late) ?? unitPriceOf(tx);
      if (price === null) return null;
      const fb = linked.filter((f) => f.match.targetId === p.id);
      return {
        productId: p.id,
        name: p.name,
        unitPrice: price,
        pricedOn: late.length ? "recent" : "all",
        negativeShare: fb.length ? share(fb.filter((f) => f.sentiment === "negative").length, fb.length) : null,
        feedbackCount: fb.length,
      };
    })
    .filter((x): x is Alternative => x !== null);
  if (!candidates.length) return none(`No other product of ${own.subcategory} has purchase records.`);
  // only an alternative the finding vetted on feedback is priced as a switch; the cheapest is never picked
  const vetted = (finding.alternatives ?? []).map((a) => candidates.find((c) => c.productId === a.productId)).find((x): x is Alternative => Boolean(x)) ?? null;
  const unvetted = candidates.filter((c) => c !== vetted).sort((a, b) => a.name.localeCompare(b.name));
  return {
    alternative: vetted,
    unvetted,
    why: vetted ? "" : finding.alternatives?.length ? "The alternatives the finding names have no purchase records, so none can be priced." : "The finding names no alternative vetted on feedback, so no switch is priced.",
  };
}

export function factsOf(finding: Finding, analysis: Analysis): ImpactFacts {
  const recentMonths = analysis.months.slice(-recentCount(analysis.months));
  const recent = new Set(recentMonths);
  const { tx } = scopeOf(finding, analysis);
  const late = tx.filter((t) => recent.has(monthOf(t.date)));
  const bought = tx.length > 0;
  const price = finding.type === "price_value" ? finding.price ?? null : null;
  const { alternative, unvetted, why } = alternativeFor(finding, analysis);
  return {
    recentMonths,
    spendPerMonth: bought ? sum(late.map((t) => t.amount)) / recentMonths.length : null,
    quantityPerMonth: bought ? sum(late.map((t) => t.quantity)) / recentMonths.length : null,
    unitPrice: unitPriceOf(late),
    price,
    priceAbovePerMonth: price && price.abovePerUnit > 0 ? (price.abovePerUnit * price.recentQuantity) / recentMonths.length : null,
    alternative,
    unvetted,
    noAlternative: why,
  };
}

/** Open findings that can carry an amount: not dismissed, not about data quality. */
export const impactFindings = (analysis: Analysis, reviews: Record<string, Review>) =>
  analysis.findings.filter((f) => f.type !== "data_quality" && reviews[f.id]?.status !== "dismissed");

export function impactOf(finding: Finding, analysis: Analysis, a: ImpactAssumptions = DEFAULT_IMPACT, typedSpend: number | null = null, others: Finding[] = []): FindingImpact {
  const facts = factsOf(finding, analysis);
  const P = a.probability[finding.confidence];
  const L = a.loss;
  const fromFiles = facts.spendPerMonth !== null;
  const S = fromFiles ? facts.spendPerMonth : typedSpend;
  const assumed = !fromFiles && S !== null;
  const spendMissing = S === null ? ["monthly spend"] : [];
  const lossMissing = L === null ? ["loss factor"] : [];

  const base = { horizon: a.horizon, actionLag: a.actionLag, recovery: a.recovery };
  const deferred = project(finding, analysis, { ...base, lateDelay: a.monthsDefer });
  const investigated = project(finding, analysis, { ...base, lateDelay: a.monthsInvestigate });
  const noScenario = deferred
    ? ""
    : finding.type === "supplier_link_conflict"
      ? "This finding is about records, not about complaints, so no complaint scenario applies."
      : "No complaint scenario: it needs feedback on these products over at least 4 months.";
  const scenarioMissing = deferred ? [] : ["a complaint scenario"];

  const gap = (p: Projection | null, series: "early" | "late") => (p ? sum(p.rate.nothing.map((r, t) => r - p.rate[series][t])) : 0);
  const avoided = (p: Projection | null, series: "early" | "late", name: string): Figure => {
    const g = gap(p, series);
    const value = S !== null && L !== null ? P * g * S * L : null;
    return figure(
      value,
      `P ${n2(P)} × Σ monthly excess shares (do nothing − ${name}) ${n2(g)} × ${label(S, assumed)} × L ${L === null ? "?" : n2(L)}${value === null ? "" : ` = ${signed(value)}`}`,
      [...scenarioMissing, ...spendMissing, ...lossMissing],
      assumed,
    );
  };
  const remaining = (delay: number) => Math.max(0, a.horizon - delay - a.actionLag);
  /** Price paid above the category's change over some months; weighed by P when acting depends on the signal holding. */
  const priceOver = (months: number, text: string, factor = 1): Figure | null => {
    if (finding.type !== "price_value") return null;
    const m = facts.priceAbovePerMonth;
    const value = m === null ? null : factor * m * months;
    return figure(
      value,
      `${factor === 1 ? "" : `P ${n2(factor)} × `}${m === null ? "price excess a month" : `${signed(m)} a month paid above the category's change`} × ${text}${value === null ? "" : ` = ${signed(value)}`}`,
      m === null ? ["price excess (needs purchases in both periods)"] : [],
    );
  };
  const priceSaved = (delay: number, factor = 1) => priceOver(remaining(delay), remainingMonths(remaining(delay)), factor);
  const cost = (value: number | null, name: string, factor = 1): Figure =>
    figure(
      value === null ? null : value * factor,
      factor === 1 ? `${name}${value === null ? "" : ` ${signed(value)}`}` : `P ${n2(factor)} × ${name}${value === null ? "" : ` ${signed(value)} = ${signed(value * factor)}`}`,
      value === null ? [name] : [],
    );
  /** Benefit minus costs; shown only when every part is known. */
  const net = (gains: (Figure | null)[], costs: Figure[]): Figure => {
    const parts = [...gains.filter((g): g is Figure => g !== null), ...costs];
    const missing = [...new Set(parts.flatMap((p) => p.missing))];
    const value = missing.length ? null : sum(gains.map((g) => g?.value ?? 0)) - sum(costs.map((c) => c.value ?? 0));
    const formula = `${gains.filter(Boolean).length > 1 ? "avoided loss + price excess avoided" : finding.type === "price_value" ? "price excess avoided" : "avoided loss"} − costs${value === null ? "" : ` = ${signed(value)}`}`;
    return figure(value, formula, missing, parts.some((p) => p.assumed));
  };

  const decisions: Decision[] = [];
  const add = (key: DecisionKey, rest: Omit<Decision, "key" | "name" | "what">) => decisions.push({ ...DECISIONS.find((d) => d.key === key)!, ...rest });

  {
    const loss = avoided(deferred, "early", "act now");
    const price = priceSaved(0);
    const act = cost(a.costAct, "cost of acting");
    add("act", {
      parts: [{ label: "Avoided loss", figure: loss }, ...(price ? [{ label: "Price excess avoided", figure: price }] : []), { label: "Cost of acting", figure: act }],
      net: net([loss, price], [act]),
    });
  }
  {
    const loss = avoided(investigated, "late", `investigate ${months(a.monthsInvestigate)}, then act`);
    // the price is acted on only if the investigation confirms the signal
    const price = priceSaved(a.monthsInvestigate, P);
    const inv = cost(a.costInvestigate, "cost of investigating");
    const act = cost(a.costAct, "cost of acting", P);
    add("investigate", {
      parts: [
        { label: "Avoided loss", figure: loss },
        ...(price ? [{ label: "Price excess avoided", figure: price }] : []),
        { label: "Cost of investigating", figure: inv },
        { label: "Expected cost of acting", figure: act },
      ],
      net: net([loss, price], [inv, act]),
    });
  }
  {
    const loss = avoided(deferred, "late", `act after ${months(a.monthsDefer)}`);
    const price = priceSaved(a.monthsDefer);
    const act = cost(a.costAct, "cost of acting");
    add("defer", {
      parts: [{ label: "Avoided loss", figure: loss }, ...(price ? [{ label: "Price excess avoided", figure: price }] : []), { label: "Cost of acting", figure: act }],
      net: net([loss, price], [act]),
    });
  }
  {
    const g = deferred ? sum(deferred.rate.nothing.map((r) => r - deferred.target)) : 0;
    const value = S !== null && L !== null ? P * g * S * L : null;
    const loss = figure(
      value,
      `P ${n2(P)} × Σ monthly excess shares (do nothing − target) ${n2(g)} × ${label(S, assumed)} × L ${L === null ? "?" : n2(L)}${value === null ? "" : ` = ${signed(value)}`}`,
      [...scenarioMissing, ...spendMissing, ...lossMissing],
      assumed,
    );
    const price = priceOver(a.horizon, months(a.horizon));
    const parts = [loss, ...(price ? [price] : [])];
    const missing = [...new Set(parts.flatMap((p) => p.missing))];
    const total = missing.length ? null : sum(parts.map((p) => p.value ?? 0));
    add("dismiss", {
      parts: [{ label: "Expected loss left in place", figure: loss }, ...(price ? [{ label: "Price excess left in place", figure: price }] : [])],
      net: figure(0, "nothing is spent and nothing is avoided", []),
      leftInPlace: figure(total, `${price ? "expected loss + price excess left in place" : "expected loss left in place"}${total === null ? "" : ` = ${signed(total)}`}`, missing, assumed),
    });
  }
  {
    const alt = facts.alternative;
    const own = facts.unitPrice;
    const Q = facts.quantityPerMonth;
    const missing = facts.spendPerMonth === null ? ["purchase records for this product"] : [
      ...(alt ? [] : ["an alternative the finding vetted on feedback, with purchase records"]),
      ...(own === null ? ["a recent purchase price for this product"] : []),
      ...(Q === null || Q === 0 ? ["recent purchase quantity"] : []),
    ];
    const diff = alt && own !== null ? own - alt.unitPrice : null;
    const saving = diff !== null && Q ? diff * Q * a.horizon : null;
    const switchCost = cost(a.switching, "switching cost");
    const savingFigure = figure(
      saving,
      !alt && facts.unvetted.length
        ? PRICE_ONLY
        : `(${own === null ? "own price" : moneyExact(own)} − ${alt ? moneyExact(alt.unitPrice) : "alternative price"}) × ${Q ? `${Math.round(Q)} units a month` : "monthly quantity"} × ${a.horizon} months${saving === null ? "" : ` = ${signed(saving)}`}`,
      missing,
    );
    const total = figure(
      saving !== null && a.switching !== null ? saving - a.switching : null,
      `price difference saving − switching cost${saving !== null && a.switching !== null ? ` = ${signed(saving - a.switching)}` : ""}`,
      [...missing, ...switchCost.missing],
    );
    const monthly = diff !== null && Q ? diff * Q : null;
    add("switch", {
      parts: [{ label: "Price difference over the horizon", figure: savingFigure }, { label: "Switching cost", figure: switchCost }],
      net: total,
      payback: figure(
        monthly !== null && monthly > 0 && a.switching !== null ? a.switching / monthly : null,
        monthly !== null && monthly <= 0 ? "the alternative costs no less, so the switch never pays back on price" : `switching cost ÷ monthly saving${monthly !== null && monthly > 0 && a.switching !== null ? ` = ${(a.switching / monthly).toFixed(1)} months` : ""}`,
        monthly !== null && monthly <= 0 ? ["a lower price"] : [...missing, ...switchCost.missing],
      ),
    });
  }

  const overlaps = others.filter((o) => o.id !== finding.id && o.productIds.some((id) => finding.productIds.includes(id))).map((o) => o.id);
  return {
    finding,
    probability: P,
    facts,
    spend: { value: S, source: fromFiles ? "purchases" : assumed ? "assumption" : "none" },
    noScenario,
    decisions,
    overlaps,
  };
}

const sign = (x: number) => `${x > 0 ? "+" : ""}${pct(x, 1)}`;

/** Plain-language summary of the price comparison, for the page. */
export const priceLine = (p: PriceBenchmark) =>
  `Unit price ${moneyExact(p.before)} then ${moneyExact(p.after)} (${sign(p.change)}); median change of ${p.scope === "category" ? `${p.peers} products of ${p.group}` : `all ${p.peers} products bought in both periods`} over the same months: ${sign(p.median)}.`;
