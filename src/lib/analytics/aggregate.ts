/** Pure aggregations behind every chart and table. All values come from records. */
import type { LinkedFeedback, LinkedProduct, LinkedTransaction, Sentiment, Topic } from "../types";
import type { Analysis } from "./engine";
import { groupBy, mean, monthOf, share, sum } from "./stats";

export interface Filters {
  from: string; // yyyy-mm, inclusive
  to: string;
  region: string;
  location: string;
  category: string;
  supplierId: string;
  productId: string;
}

export const NO_FILTERS: Filters = { from: "", to: "", region: "", location: "", category: "", supplierId: "", productId: "" };

export const productMap = (a: Analysis) => new Map(a.products.filter((p) => !p.duplicateOf).map((p) => [p.id, p]));

export function applyFilters(a: Analysis, f: Filters) {
  const products = productMap(a);
  const inPeriod = (date: string) => (!f.from || monthOf(date) >= f.from) && (!f.to || monthOf(date) <= f.to);
  const inPlace = (x: { region: string; location: string }) =>
    (!f.region || x.region === f.region) && (!f.location || x.location === f.location);
  const inProduct = (id: string) => {
    const p: LinkedProduct | undefined = products.get(id);
    if (f.productId && id !== f.productId) return false;
    if (f.category && p?.category !== f.category) return false;
    return !f.supplierId || p?.supplierMatch.targetId === f.supplierId;
  };
  return {
    feedback: a.feedback.filter((x) => inPeriod(x.date) && inPlace(x) && inProduct(x.match.targetId)),
    transactions: a.transactions.filter(
      (x) =>
        inPeriod(x.date) &&
        inPlace(x) &&
        (!f.productId || x.productMatch.targetId === f.productId) &&
        (!f.category || products.get(x.productMatch.targetId)?.category === f.category) &&
        // purchases are attributed to the supplier named on the purchase record
        (!f.supplierId || x.supplierMatch.targetId === f.supplierId),
    ),
  };
}

export function sentimentCounts(fb: LinkedFeedback[]) {
  const out: Record<Sentiment, number> = { positive: 0, neutral: 0, negative: 0 };
  for (const x of fb) out[x.sentiment]++;
  return out;
}

export const negativeShare = (fb: LinkedFeedback[]) => share(fb.filter((x) => x.sentiment === "negative").length, fb.length);

export function sentimentByMonth(fb: LinkedFeedback[], months: string[]) {
  const by = groupBy(fb, (x) => monthOf(x.date));
  return months.map((month) => {
    const list = by.get(month) ?? [];
    return { month, ...sentimentCounts(list), total: list.length, negativeShare: Math.round(negativeShare(list) * 1000) / 10 };
  });
}

export function topicCounts(fb: LinkedFeedback[]) {
  const out = new Map<Topic, { topic: Topic; negative: number; other: number }>();
  for (const x of fb)
    for (const topic of x.topics) {
      const row = out.get(topic) ?? { topic, negative: 0, other: 0 };
      if (x.sentiment === "negative") row.negative++;
      else row.other++;
      out.set(topic, row);
    }
  return [...out.values()].sort((a, b) => b.negative - a.negative || b.other - a.other);
}

export function byCategory(fb: LinkedFeedback[], products: Map<string, LinkedProduct>) {
  return [...groupBy(fb, (x) => products.get(x.match.targetId)?.category ?? "Unlinked")]
    .map(([category, list]) => ({ category, ...sentimentCounts(list), total: list.length }))
    .sort((a, b) => b.total - a.total);
}

export function productSummaries(fb: LinkedFeedback[], tx: LinkedTransaction[], products: Map<string, LinkedProduct>) {
  const fbBy = groupBy(fb, (x) => x.match.targetId);
  const txBy = groupBy(tx, (x) => x.productMatch.targetId);
  return [...products.values()].map((p) => {
    const f = fbBy.get(p.id) ?? [];
    const t = txBy.get(p.id) ?? [];
    const ratings = f.map((x) => x.rating).filter((v): v is number => v !== null);
    const quantity = sum(t.map((x) => x.quantity));
    const spend = sum(t.map((x) => x.amount));
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      supplierId: p.supplierMatch.targetId,
      feedback: f.length,
      negative: f.filter((x) => x.sentiment === "negative").length,
      negativeShare: negativeShare(f),
      avgRating: ratings.length ? mean(ratings) : null,
      spend,
      quantity,
      avgUnitPrice: quantity ? spend / quantity : null,
    };
  });
}

export function supplierSummaries(fb: LinkedFeedback[], tx: LinkedTransaction[], a: Analysis) {
  const products = productMap(a);
  const fbBy = groupBy(fb, (x) => products.get(x.match.targetId)?.supplierMatch.targetId ?? "");
  const txBy = groupBy(tx, (x) => x.supplierMatch.targetId);
  return a.suppliers.map((s) => {
    const f = fbBy.get(s.id) ?? [];
    const t = txBy.get(s.id) ?? [];
    return {
      id: s.id,
      name: s.name,
      country: s.country,
      products: [...products.values()].filter((p) => p.supplierMatch.targetId === s.id).length,
      feedback: f.length,
      negativeShare: negativeShare(f),
      spend: sum(t.map((x) => x.amount)),
    };
  });
}

export function spendByMonth(tx: LinkedTransaction[], months: string[]) {
  const by = groupBy(tx, (x) => monthOf(x.date));
  return months.map((month) => {
    const list = by.get(month) ?? [];
    const quantity = sum(list.map((x) => x.quantity));
    const spend = sum(list.map((x) => x.amount));
    return { month, spend: Math.round(spend), quantity, unitPrice: quantity ? Math.round((spend / quantity) * 100) / 100 : null };
  });
}

export function spendBy(tx: LinkedTransaction[], key: (t: LinkedTransaction) => string) {
  return [...groupBy(tx, key)]
    .map(([name, list]) => ({ name, spend: Math.round(sum(list.map((x) => x.amount))) }))
    .sort((a, b) => b.spend - a.spend);
}

export function byLocation(fb: LinkedFeedback[]) {
  return [...groupBy(fb.filter((x) => x.location), (x) => x.location)]
    .map(([location, list]) => ({ location, region: list[0].region, total: list.length, negativeShare: negativeShare(list) }))
    .sort((a, b) => b.negativeShare - a.negativeShare);
}
