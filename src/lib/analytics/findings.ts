import type { Alternative, Finding, FindingType, Level, LinkedFeedback, LinkedProduct, LinkedTransaction } from "../types";
import type { Draft, Narrator } from "../ai/narrator";
import type { Linked } from "./link";
import { benchmark, priceWindows, type PriceWindow } from "./price";
import { money, formatP, groupBy, mean, monthOf, pct, points, share, sum, twoProportionP, moneyExact } from "./stats";

/** All detector thresholds in one place. */
export const RULES = {
  recentMonths: 3,
  quality: { minRecent: 12, minShare: 0.4, minRise: 0.25, minLocations: 3, maxP: 0.05, minQualityTopicShare: 0.5 },
  availability: { months: 6, minComplaints: 8, minShare: 0.25 },
  price: { minPriceRise: 0.08, minRatingDrop: 0.5, minRatings: 8 },
  exposure: { minVolumeRise: 0.25, minNegativeRise: 0.2, minRecent: 12 },
  supplier: { minFeedback: 10, affectedShare: 0.22, minAffected: 3, minCategories: 2, minRatio: 1.8 },
  location: { minRecords: 10, minGap: 0.4, maxP: 0.01 },
  conflict: { minTransactions: 10, minShare: 0.3 },
};

type Row<T> = { r: T; i: number };

interface Context {
  linked: Linked;
  months: string[];
  recent: Set<string>;
  lastMonthShare: number; // 1 unless the data stops part-way through the last month
  products: Map<string, LinkedProduct>;
  productRow: Map<string, number>;
  supplierNames: Map<string, string>;
  feedbackByProduct: Map<string, Row<LinkedFeedback>[]>;
  txByProduct: Map<string, Row<LinkedTransaction>[]>;
  totalSpend: number;
  locationCount: number;
  prices: Map<string, PriceWindow>;
}

const rows = <T>(xs: T[]): Row<T>[] => xs.map((r, i) => ({ r, i }));
const negatives = (xs: Row<LinkedFeedback>[]) => xs.filter((x) => x.r.sentiment === "negative");
const negShare = (xs: Row<LinkedFeedback>[]) => share(negatives(xs).length, xs.length);
const isQuality = (f: LinkedFeedback) => f.topics.includes("quality") || f.topics.includes("taste_texture");
const locationsOf = (xs: Row<LinkedFeedback>[]) => [...new Set(xs.map((x) => x.r.location).filter(Boolean))].sort();
const spendOf = (xs: Row<LinkedTransaction>[]) => sum(xs.map((x) => x.r.amount));

function periodOf(dates: string[]) {
  const sorted = [...dates].sort();
  return { from: sorted[0] ?? "", to: sorted[sorted.length - 1] ?? "" };
}

function split<T extends { date: string }>(ctx: Context, xs: Row<T>[]) {
  return {
    recent: xs.filter((x) => ctx.recent.has(monthOf(x.r.date))),
    baseline: xs.filter((x) => !ctx.recent.has(monthOf(x.r.date))),
  };
}

function priority(score: number): { priority: Level; priorityScore: number } {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  return { priority: s >= 90 ? "high" : s >= 65 ? "medium" : "low", priorityScore: s };
}

/** Confidence is a transparent point count, and every point is listed. */
function confidence(input: { sample: number; p?: number; locations?: number; matched: number; compared?: "Change" | "Difference" }) {
  const compared = input.compared ?? "Change";
  const factors: string[] = [];
  let points = 0;
  const add = (score: number, factor: string) => {
    points += score;
    factors.push(factor);
  };
  if (input.sample >= 30) add(2, `Large sample (${input.sample} records)`);
  else if (input.sample >= 15) add(1, `Moderate sample (${input.sample} records)`);
  else add(0, `Small sample (${input.sample} records)`);
  if (input.p !== undefined) {
    if (input.p < 0.01) add(1, `${compared} unlikely to be chance (${formatP(input.p)})`);
    else add(0, `${compared} could be chance (${formatP(input.p)})`);
  }
  if (input.locations !== undefined && input.locations >= 3) add(1, `Seen in ${input.locations} locations`);
  if (input.matched >= 0.9) add(1, `${pct(input.matched)} of links use identifiers`);
  else add(0, `Only ${pct(input.matched)} of links use identifiers`);
  const level: Level = points >= 4 ? "high" : points >= 2 ? "medium" : "low";
  return { confidence: level, confidenceFactors: factors };
}

const idMatched = (xs: Row<LinkedFeedback>[]) =>
  share(xs.filter((x) => x.r.match.method === "exact_id" || x.r.match.method === "normalised_id").length, xs.length);

const SENTIMENT_LIMIT = "Sentiment and topics are rule-based estimates of free text, not verified facts.";
const VOLUNTARY_LIMIT = "Feedback is voluntary and may not represent all consumers.";
const CAUSE_LIMIT = "Co-occurrence does not establish cause. No inspection, delivery or batch records were provided.";

function base(ctx: Context, type: FindingType, productId: string): Pick<Draft, "type" | "productIds" | "supplierIds" | "categories"> {
  const p = ctx.products.get(productId)!;
  return {
    type,
    productIds: [productId],
    supplierIds: p.supplierMatch.targetId ? [p.supplierMatch.targetId] : [],
    categories: [p.category],
  };
}

const supplierFact = (ctx: Context, productId: string) => {
  const id = ctx.products.get(productId)!.supplierMatch.targetId;
  const name = ctx.supplierNames.get(id);
  return id ? `This product is linked to supplier ${name}${name === id ? "" : ` (${id})`}.` : "The files give no supplier for this product.";
};

function productDetectors(ctx: Context, productId: string): Draft[] {
  const out: Draft[] = [];
  const p = ctx.products.get(productId)!;
  const fb = ctx.feedbackByProduct.get(productId) ?? [];
  const tx = ctx.txByProduct.get(productId) ?? [];
  const f = split(ctx, fb);
  const t = split(ctx, tx);
  const recentNeg = negatives(f.recent);
  const baseNeg = negatives(f.baseline);
  const rise = negShare(f.recent) - negShare(f.baseline);
  const pValue = twoProportionP(recentNeg.length, f.recent.length, baseNeg.length, f.baseline.length);
  const spendShare = share(spendOf(tx), ctx.totalSpend);
  const recentTx = t.recent.map((x) => x.i);
  const window = periodOf(f.recent.map((x) => x.r.date));
  const quantity = (xs: Row<LinkedTransaction>[]) => sum(xs.map((x) => x.r.quantity));
  const monthly = (xs: Row<LinkedTransaction>[], months: number) => (months ? quantity(xs) / months : 0);
  const recentLength = ctx.recent.size - 1 + ctx.lastMonthShare;
  const baseMonths = ctx.months.length - ctx.recent.size;
  const volumeRise = monthly(t.baseline, baseMonths) ? monthly(t.recent, recentLength) / monthly(t.baseline, baseMonths) - 1 : 0;

  const q = RULES.quality;
  if (
    f.recent.length >= q.minRecent &&
    f.baseline.length >= q.minRecent &&
    negShare(f.recent) >= q.minShare &&
    rise >= q.minRise &&
    pValue <= q.maxP &&
    share(recentNeg.filter((x) => isQuality(x.r)).length, recentNeg.length) >= q.minQualityTopicShare &&
    // data with fewer sites than that has to show it on all of them
    locationsOf(recentNeg).length >= Math.min(q.minLocations, ctx.locationCount)
  ) {
    const locs = locationsOf(recentNeg);
    out.push({
      ...base(ctx, "quality_signal", productId),
      id: `quality_signal:${productId}`,
      title: `Negative feedback rising for ${p.name}`,
      description: `Negative feedback moved from ${pct(negShare(f.baseline))} to ${pct(negShare(f.recent))} in the last ${ctx.recent.size} months${locs.length ? `, across ${locs.length} location${locs.length === 1 ? "" : "s"}` : ""}.`,
      ...priority(45 + rise * 50 + Math.min(10, locs.length) + spendShare * 300),
      ...confidence({ sample: f.recent.length, p: pValue, locations: locs.length, matched: idMatched(f.recent) }),
      locations: locs,
      period: window,
      facts: [
        `${recentNeg.length} of ${f.recent.length} feedback records in the recent window are classified negative.`,
        `${baseNeg.length} of ${f.baseline.length} were negative before that.`,
        supplierFact(ctx, productId),
        ...(recentTx.length ? [`Recent purchases of this product total ${money(spendOf(t.recent))}.`] : []),
      ],
      observations: [
        `Negative share rose by ${points(rise)} (two-proportion test, ${formatP(pValue)}).`,
        `${pct(share(recentNeg.filter((x) => isQuality(x.r)).length, recentNeg.length))} of recent negative comments mention quality, taste or texture.`,
      ],
      limitations: [SENTIMENT_LIMIT, VOLUNTARY_LIMIT, CAUSE_LIMIT],
      evidence: { feedbackRows: recentNeg.map((x) => x.i), transactionRows: recentTx, productRows: [ctx.productRow.get(productId)!] },
      exposureSpend: spendOf(t.recent),
    });
  }

  const e = RULES.exposure;
  if (
    f.recent.length >= e.minRecent &&
    f.baseline.length >= e.minRecent &&
    volumeRise >= e.minVolumeRise &&
    rise >= e.minNegativeRise &&
    pValue <= q.maxP
  ) {
    out.push({
      ...base(ctx, "procurement_exposure", productId),
      id: `procurement_exposure:${productId}`,
      title: `Purchases of ${p.name} grow as feedback worsens`,
      description: `Average monthly volume is up ${pct(volumeRise)} while the negative share rose by ${points(rise)}.`,
      ...priority(45 + volumeRise * 25 + rise * 40 + spendShare * 300),
      ...confidence({ sample: f.recent.length, p: pValue, locations: locationsOf(recentNeg).length, matched: idMatched(f.recent) }),
      locations: locationsOf(recentNeg),
      period: window,
      facts: [
        `Monthly purchase volume averaged ${Math.round(monthly(t.baseline, baseMonths))} units before and ${Math.round(monthly(t.recent, recentLength))} units in the recent window.`,
        `Recent spend: ${money(spendOf(t.recent))}.`,
        `Feedback classified negative (estimate): ${pct(negShare(f.baseline))} before, ${pct(negShare(f.recent))} recently.`,
        supplierFact(ctx, productId),
      ],
      observations: [`Volume and negative feedback increased over the same ${ctx.recent.size}-month window.`],
      limitations: [
        "Purchase volume is not the same as consumption; stock levels and waste were not provided.",
        SENTIMENT_LIMIT,
        CAUSE_LIMIT,
      ],
      evidence: { feedbackRows: recentNeg.map((x) => x.i), transactionRows: recentTx, productRows: [ctx.productRow.get(productId)!] },
      exposureSpend: spendOf(t.recent),
    });
  }

  const a = RULES.availability;
  const availMonths = new Set(ctx.months.slice(-a.months));
  const windowFb = fb.filter((x) => availMonths.has(monthOf(x.r.date)));
  const complaints = negatives(windowFb).filter((x) => x.r.topics.includes("availability"));
  if (complaints.length >= a.minComplaints && share(complaints.length, windowFb.length) >= a.minShare) {
    const alternatives = findAlternatives(ctx, productId);
    const locs = locationsOf(complaints);
    const windowTx = tx.filter((x) => availMonths.has(monthOf(x.r.date)));
    out.push({
      ...base(ctx, "availability_substitution", productId),
      id: `availability_substitution:${productId}`,
      title: `Recurring availability complaints for ${p.name}`,
      description: `${complaints.length} availability complaints in ${a.months} months. ${alternatives.length ? `${alternatives.length} alternatives exist in the same subcategory.` : p.subcategory ? "No comparable alternative was found in the catalogue." : "Alternatives cannot be listed: the data gives no subcategory."}`,
      ...priority(40 + share(complaints.length, windowFb.length) * 60 + Math.min(10, locs.length) + spendShare * 300),
      ...confidence({ sample: windowFb.length, locations: locs.length, matched: idMatched(windowFb) }),
      locations: locs,
      period: periodOf(complaints.map((x) => x.r.date)),
      facts: [
        `${complaints.length} of ${windowFb.length} feedback records are classified as negative availability complaints.`,
        ...(windowTx.length ? [`Spend over the same months: ${money(spendOf(windowTx))}.`] : []),
        supplierFact(ctx, productId),
      ],
      observations: [`Availability accounts for ${pct(share(complaints.length, windowFb.length))} of all feedback on this product in the window.`],
      limitations: [
        "No stock, order-fulfilment or delivery data was provided, so the shortage itself is not verified.",
        "Alternatives are matched by subcategory only; specification, allergens and contracts were not compared.",
        SENTIMENT_LIMIT,
      ],
      evidence: {
        feedbackRows: complaints.map((x) => x.i),
        transactionRows: windowTx.map((x) => x.i),
        productRows: [ctx.productRow.get(productId)!, ...alternatives.map((x) => ctx.productRow.get(x.productId)!)],
      },
      exposureSpend: spendOf(windowTx),
      alternatives,
    });
  }

  const pr = RULES.price;
  const first = new Set(ctx.months.slice(0, ctx.recent.size));
  const early = { tx: tx.filter((x) => first.has(monthOf(x.r.date))), fb: fb.filter((x) => first.has(monthOf(x.r.date))) };
  const rated = (xs: Row<LinkedFeedback>[]) => xs.map((x) => x.r.rating).filter((v): v is number => v !== null);
  // the rise is measured against the median change of the category (or of all products) over the same months
  const price = benchmark(productId, ctx.prices, (id) => ctx.products.get(id)?.category ?? "");
  const ratingDrop = mean(rated(early.fb)) - mean(rated(f.recent));
  if (
    price &&
    // a price that fell less than the others is still no rise
    price.change > 0 &&
    price.excess >= pr.minPriceRise &&
    rated(early.fb).length >= pr.minRatings &&
    rated(f.recent).length >= pr.minRatings &&
    ratingDrop >= pr.minRatingDrop
  ) {
    const peers = price.scope === "category" ? `the ${price.peers} products of ${price.group}` : `all ${price.peers} products with purchases in both periods`;
    const months = ctx.recent.size;
    out.push({
      ...base(ctx, "price_value", productId),
      id: `price_value:${productId}`,
      title: `Price up, satisfaction down: ${p.name}`,
      description: `Average unit price rose ${pct(price.change, 1)}, ${pct(price.excess, 1)} more than the median of ${price.scope === "category" ? "its category" : "all products"}, while the average rating fell from ${mean(rated(early.fb)).toFixed(1)} to ${mean(rated(f.recent)).toFixed(1)}.`,
      ...priority(40 + price.excess * 100 + ratingDrop * 10 + spendShare * 300),
      ...confidence({ sample: rated(f.recent).length, locations: locationsOf(f.recent).length, matched: idMatched(f.recent) }),
      locations: locationsOf(f.recent),
      period: periodOf([...early.fb, ...f.recent].map((x) => x.r.date)),
      facts: [
        `Weighted unit price: ${moneyExact(price.before)} in the first ${ctx.recent.size} months, ${moneyExact(price.after)} in the last ${ctx.recent.size}.`,
        `Median price change of ${peers} over the same months: ${pct(price.median, 1)}.`,
        `Paid above that change in the last ${ctx.recent.size} months: ${moneyExact(price.abovePerUnit)} a unit on ${Math.round(price.recentQuantity)} units, ${money(price.abovePerUnit * price.recentQuantity)} in all (about ${money((price.abovePerUnit * price.recentQuantity) / months)} a month).`,
        `Average rating: ${mean(rated(early.fb)).toFixed(2)} then ${mean(rated(f.recent)).toFixed(2)} (scale 1-5).`,
        supplierFact(ctx, productId),
      ],
      observations: [`Price and rating moved in opposite directions over ${ctx.months.length} months, and the price rose more than that of comparable products.`],
      limitations: ["Shelf price to consumers was not provided; only purchase price.", "The rating change was not tested for statistical significance.", VOLUNTARY_LIMIT, CAUSE_LIMIT],
      evidence: {
        feedbackRows: [...early.fb, ...f.recent].filter((x) => x.r.rating !== null).map((x) => x.i),
        transactionRows: [...early.tx, ...t.recent].map((x) => x.i),
        productRows: [ctx.productRow.get(productId)!],
      },
      exposureSpend: spendOf(t.recent),
      price,
    });
  }

  const l = RULES.location;
  for (const [location, here] of groupBy(fb.filter((x) => x.r.location), (x) => x.r.location)) {
    const elsewhere = fb.filter((x) => x.r.location !== location);
    const gap = negShare(here) - negShare(elsewhere);
    if (here.length < l.minRecords || elsewhere.length < l.minRecords || gap < l.minGap) continue;
    const test = twoProportionP(negatives(here).length, here.length, negatives(elsewhere).length, elsewhere.length);
    if (test > l.maxP) continue;
    const hereTx = tx.filter((x) => x.r.location === location);
    out.push({
      ...base(ctx, "location_issue", productId),
      id: `location_issue:${productId}:${location}`,
      title: `${p.name} rated far worse at ${location}`,
      description: `Negative feedback is ${pct(negShare(here))} at ${location} against ${pct(negShare(elsewhere))} across other locations.`,
      ...priority(35 + gap * 45 + spendShare * 300),
      ...confidence({ sample: here.length, p: test, compared: "Difference", matched: idMatched(here) }),
      locations: [location],
      period: periodOf(here.map((x) => x.r.date)),
      facts: [
        `${negatives(here).length} of ${here.length} records at ${location} are classified negative.`,
        `${negatives(elsewhere).length} of ${elsewhere.length} records elsewhere are classified negative.`,
        ...(hereTx.length ? [`Spend on this product at ${location}: ${money(spendOf(hereTx))}.`] : []),
      ],
      observations: [`Gap of ${points(gap)} between this location and the rest (${formatP(test)}).`],
      limitations: ["No site operations, storage or staffing data was provided.", SENTIMENT_LIMIT, CAUSE_LIMIT],
      evidence: {
        feedbackRows: negatives(here).map((x) => x.i),
        transactionRows: hereTx.map((x) => x.i),
        productRows: [ctx.productRow.get(productId)!],
      },
      exposureSpend: spendOf(hereTx),
    });
  }

  const c = RULES.conflict;
  const listed = p.supplierMatch.targetId;
  const others = tx.filter((x) => x.r.supplierMatch.targetId && x.r.supplierMatch.targetId !== listed);
  if (listed && tx.length >= c.minTransactions && share(others.length, tx.length) >= c.minShare) {
    const [otherId] = [...groupBy(others, (x) => x.r.supplierMatch.targetId)].sort((x, y) => y[1].length - x[1].length)[0];
    out.push({
      ...base(ctx, "supplier_link_conflict", productId),
      supplierIds: [listed, otherId],
      id: `supplier_link_conflict:${productId}`,
      title: `Supplier for ${p.name} needs validation`,
      description: `${pct(share(others.length, tx.length))} of purchases are recorded against a supplier other than the catalogue one.`,
      ...priority(35 + share(others.length, tx.length) * 30 + spendShare * 300),
      ...confidence({ sample: tx.length, matched: share(tx.filter((x) => x.r.supplierMatch.method === "exact_id").length, tx.length) }),
      locations: [...new Set(others.map((x) => x.r.location).filter(Boolean))].sort(),
      period: periodOf(others.map((x) => x.r.date)),
      facts: [
        `Catalogue supplier: ${ctx.supplierNames.get(listed)} (${listed}).`,
        `${others.length} of ${tx.length} purchase records name another supplier, mostly ${ctx.supplierNames.get(otherId)} (${otherId}).`,
      ],
      observations: [`Spend recorded against non-catalogue suppliers: ${money(spendOf(others))}.`],
      limitations: ["Contract data was not provided, so it is unknown which supplier is approved for this product."],
      evidence: { feedbackRows: [], transactionRows: others.map((x) => x.i), productRows: [ctx.productRow.get(productId)!] },
      exposureSpend: spendOf(others),
    });
  }

  return out;
}

function findAlternatives(ctx: Context, productId: string): Alternative[] {
  const p = ctx.products.get(productId)!;
  if (!p.subcategory) return [];
  const own = negShare(ctx.feedbackByProduct.get(productId) ?? []);
  return [...ctx.products.values()]
    .filter((x) => x.id !== productId && !x.duplicateOf && x.subcategory === p.subcategory)
    .map((x) => {
      const fb = ctx.feedbackByProduct.get(x.id) ?? [];
      const tx = ctx.txByProduct.get(x.id) ?? [];
      const ratings = fb.map((y) => y.r.rating).filter((v): v is number => v !== null);
      const qty = sum(tx.map((y) => y.r.quantity));
      return {
        productId: x.id,
        name: x.name,
        supplierId: x.supplierMatch.targetId,
        feedbackCount: fb.length,
        negativeShare: negShare(fb),
        avgRating: ratings.length ? mean(ratings) : null,
        avgUnitPrice: qty ? spendOf(tx) / qty : null,
      };
    })
    .filter((x) => x.feedbackCount >= 8 && x.negativeShare < own - 0.1)
    .sort((a, b) => a.negativeShare - b.negativeShare)
    .slice(0, 3);
}

function supplierDetector(ctx: Context): Draft[] {
  const s = RULES.supplier;
  const all = rows(ctx.linked.feedback).filter((x) => x.r.match.targetId);
  const qualityNeg = (xs: Row<LinkedFeedback>[]) => negatives(xs).filter((x) => isQuality(x.r));
  const portfolio = share(qualityNeg(all).length, all.length);
  const out: Draft[] = [];
  const bySupplier = groupBy(
    [...ctx.products.values()].filter((p) => p.supplierMatch.targetId && !p.duplicateOf),
    (p) => p.supplierMatch.targetId,
  );
  for (const [supplierId, products] of bySupplier) {
    const affected = products.filter((p) => {
      const fb = ctx.feedbackByProduct.get(p.id) ?? [];
      return fb.length >= s.minFeedback && share(qualityNeg(fb).length, fb.length) >= s.affectedShare;
    });
    const categories = [...new Set(affected.map((p) => p.category))];
    // products with too few comments to be judged do not count either way
    const judged = products.filter((p) => (ctx.feedbackByProduct.get(p.id) ?? []).length >= s.minFeedback);
    if (affected.length < s.minAffected || categories.length < s.minCategories) continue;
    const fb = affected.flatMap((p) => ctx.feedbackByProduct.get(p.id)!);
    const rate = share(qualityNeg(fb).length, fb.length);
    if (rate < portfolio * s.minRatio) continue;
    const tx = affected.flatMap((p) => ctx.txByProduct.get(p.id) ?? []);
    const own = new Set(products.map((p) => p.id));
    const mine = all.filter((x) => own.has(x.r.match.targetId));
    const rest = all.filter((x) => !own.has(x.r.match.targetId));
    const test = twoProportionP(qualityNeg(mine).length, mine.length, qualityNeg(rest).length, rest.length);
    // products picked for being bad are always bad: the supplier's whole range has to be worse too
    if (!rest.length || test >= 0.01 || share(qualityNeg(mine).length, mine.length) < share(qualityNeg(rest).length, rest.length) * s.minRatio) continue;
    const name = ctx.supplierNames.get(supplierId)!;
    const locs = locationsOf(qualityNeg(fb));
    out.push({
      type: "supplier_signal",
      id: `supplier_signal:${supplierId}`,
      title: `Quality complaints recur across products linked to ${name}`,
      description: `${affected.length} of ${judged.length} products from this supplier with enough feedback, in ${categories.length} categories, show elevated quality complaints.`,
      ...priority(50 + (rate - portfolio) * 80 + Math.min(affected.length, 5) * 3 + share(spendOf(tx), ctx.totalSpend) * 200),
      ...confidence({ sample: fb.length, p: test, compared: "Difference", locations: locs.length, matched: idMatched(fb) }),
      productIds: affected.map((p) => p.id),
      supplierIds: [supplierId],
      categories,
      locations: locs,
      period: periodOf(qualityNeg(fb).map((x) => x.r.date)),
      facts: [
        `Catalogue links ${products.length} products to ${name}.`,
        `${qualityNeg(fb).length} of ${fb.length} feedback records on the affected products are classified negative about quality, taste or texture.`,
        ...(tx.length ? [`Spend on the affected products (any supplier on the purchase record): ${money(spendOf(tx))}.`] : []),
      ],
      observations: [
        `Quality complaint rate ${pct(rate)} against ${pct(portfolio)} across the whole portfolio.`,
        `All products of this supplier: ${pct(share(qualityNeg(mine).length, mine.length))} against ${pct(share(qualityNeg(rest).length, rest.length))} for all other suppliers (${formatP(test)}).`,
        `Affected: ${affected.map((p) => p.name).join(", ")}.`,
      ],
      limitations: [
        "The supplier link comes from the catalogue; delivery-level traceability was not provided.",
        SENTIMENT_LIMIT,
        CAUSE_LIMIT,
      ],
      evidence: {
        feedbackRows: qualityNeg(fb).map((x) => x.i),
        transactionRows: tx.map((x) => x.i),
        productRows: affected.map((p) => ctx.productRow.get(p.id)!),
      },
      exposureSpend: spendOf(tx),
    });
  }
  return out;
}

export interface SourceStats {
  duplicateFeedbackRows: number;
  duplicateTransactionRows: number;
  rejectedRows: number;
}

function dataQualityDetector(ctx: Context, stats: SourceStats): Draft[] {
  const out: Draft[] = [];
  const { products, transactions, feedback } = ctx.linked;
  const period = periodOf([...transactions, ...feedback].map((x) => x.date));
  const common = { type: "data_quality" as const, supplierIds: [], locations: [], period, exposureSpend: 0 };
  const dq = (id: string, title: string, description: string, score: number, facts: string[], evidence: Draft["evidence"], productIds: string[] = []): Draft => ({
    ...common,
    id: `data_quality:${id}`,
    title,
    description,
    ...priority(score),
    confidence: "high",
    confidenceFactors: ["Counted directly from the imported records"],
    productIds,
    categories: [],
    facts,
    observations: [],
    limitations: ["Only the imported files were checked; source systems were not."],
    evidence,
  });

  const dupes = rows(products).filter((x) => x.r.duplicateOf);
  const dupRows = stats.duplicateFeedbackRows + stats.duplicateTransactionRows;
  if (dupes.length || dupRows) {
    out.push(
      dq(
        "duplicates",
        "Duplicate records in the source files",
        `${dupes.length} product records duplicate another; ${dupRows} rows are exact copies.`,
        Math.min(30 + dupes.length * 3, 55),
        [
          ...dupes.map((x) => `${x.r.id} "${x.r.name}" duplicates ${x.r.duplicateOf}.`),
          `${transactions.length ? `${stats.duplicateTransactionRows} duplicate transaction rows and ` : ""}${stats.duplicateFeedbackRows} duplicate feedback rows were excluded.`,
        ],
        {
          feedbackRows: [],
          transactionRows: [],
          productRows: dupes.flatMap((x) => [x.i, ctx.productRow.get(x.r.duplicateOf)!]),
        },
        dupes.map((x) => x.r.duplicateOf),
      ),
    );
  }

  // without any supplier column there is no reference to be missing
  const hasSupplierLinks = products.some((p) => p.supplierMatch.targetId);
  const noSupplier = hasSupplierLinks ? rows(products).filter((x) => !x.r.duplicateOf && !x.r.supplierMatch.targetId) : [];
  const badTx = rows(transactions).filter((x) => !x.r.supplierMatch.targetId);
  if (ctx.linked.suppliers.length && (noSupplier.length || badTx.length)) {
    const spend = spendOf(badTx);
    out.push({
      ...dq(
        "supplier-references",
        "Missing or unknown supplier references",
        `${noSupplier.length} products${transactions.length ? ` and ${badTx.length} purchase records` : ""} cannot be attributed to a supplier.`,
        35 + share(spend, ctx.totalSpend) * 400,
        [
          `Products with no usable supplier: ${noSupplier.map((x) => x.r.name).join(", ") || "none"}.`,
          ...(transactions.length ? [`Purchase records with a blank or unknown supplier: ${badTx.length} (${money(spend)}).`] : []),
        ],
        { feedbackRows: [], transactionRows: badTx.map((x) => x.i), productRows: noSupplier.map((x) => x.i) },
        noSupplier.map((x) => x.r.id),
      ),
      exposureSpend: spend,
    });
  }

  const unlinked = rows(feedback).filter((x) => !x.r.match.targetId);
  if (unlinked.length) {
    out.push(
      dq(
        "unlinked-feedback",
        "Feedback that cannot be linked to a product",
        `${unlinked.length} records (${pct(share(unlinked.length, feedback.length), 1)}) are excluded from product and supplier analysis.`,
        20 + share(unlinked.length, feedback.length) * 300,
        [`${unlinked.length} of ${feedback.length} feedback records have no reliable product match.`],
        { feedbackRows: unlinked.map((x) => x.i), transactionRows: [], productRows: [] },
      ),
    );
  }
  return out;
}

export function detectFindings(linked: Linked, stats: SourceStats, narrator: Narrator): Finding[] {
  const months = [...new Set([...linked.feedback, ...linked.transactions].map((x) => monthOf(x.date)))].sort();
  const products = new Map(linked.products.filter((p) => !p.duplicateOf).map((p) => [p.id, p]));
  const fbRows = rows(linked.feedback).filter((x) => x.r.match.targetId);
  const txRows = rows(linked.transactions).filter((x) => x.r.productMatch.targetId);
  const recent = new Set(months.slice(-Math.min(RULES.recentMonths, Math.max(1, Math.floor(months.length / 2)))));
  const ctx: Context = {
    linked,
    months,
    lastMonthShare: Math.min(1, Number(linked.transactions.reduce((a, t) => (t.date > a ? t.date : a), "").slice(8, 10) || 28) / 28),
    recent,
    products,
    productRow: new Map(linked.products.map((p, i) => [p.id, i])),
    supplierNames: new Map(linked.suppliers.map((s) => [s.id, s.name])),
    feedbackByProduct: groupBy(fbRows, (x) => x.r.match.targetId),
    txByProduct: groupBy(txRows, (x) => x.r.productMatch.targetId),
    totalSpend: sum(linked.transactions.map((t) => t.amount)),
    locationCount: new Set(linked.feedback.map((f) => f.location).filter(Boolean)).size,
    prices: priceWindows(
      txRows.filter((x) => products.has(x.r.productMatch.targetId)).map((x) => ({ productId: x.r.productMatch.targetId, date: x.r.date, quantity: x.r.quantity, amount: x.r.amount })),
      new Set(months.slice(0, recent.size)),
      recent,
    ),
  };
  const drafts = [
    ...[...products.keys()].flatMap((id) => productDetectors(ctx, id)),
    ...supplierDetector(ctx),
    ...dataQualityDetector(ctx, stats),
  ];
  return drafts
    .map((d) => ({ ...d, ...narrator.narrate(d) }))
    .sort((a, b) => b.priorityScore - a.priorityScore || a.id.localeCompare(b.id));
}
