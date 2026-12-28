import { classify } from "../classify/classify";
import { buildIndex, matchEntity, normName } from "../match/matcher";
import type { Datasets, LinkedFeedback, LinkedProduct, LinkedTransaction, Match } from "../types";
import { groupBy } from "./stats";

/** Matches the user confirmed in the Data Room: normalised source name -> product id. */
export type ConfirmedMatches = Record<string, string>;

const titleCase = (s: string) =>
  s.toLowerCase().replace(/(^|\s)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

export function linkDatasets(data: Datasets, confirmed: ConfirmedMatches = {}) {
  const supplierIndex = buildIndex(data.suppliers);

  // category labels that differ only by case or punctuation are one category
  const categoryLabels = new Map<string, string>();
  for (const [key, group] of groupBy(data.products.filter((p) => p.category), (p) => normName(p.category))) {
    const best = group.find((p) => p.category !== p.category.toLowerCase())?.category ?? titleCase(group[0].category);
    categoryLabels.set(key, best);
  }

  // duplicate catalogue records: same normalised name; keep the most complete one
  const canonical = new Map<string, string>();
  for (const group of groupBy(data.products, (p) => normName(p.name)).values()) {
    const ranked = [...group].sort(
      (a, b) => Number(Boolean(b.supplierId)) - Number(Boolean(a.supplierId)) || a.source.row - b.source.row,
    );
    for (const p of ranked) canonical.set(p.id, ranked[0].id);
  }

  const products: LinkedProduct[] = data.products.map((p) => ({
    ...p,
    category: categoryLabels.get(normName(p.category)) ?? "Uncategorised",
    supplierMatch: matchEntity(p.supplierId, "", supplierIndex),
    duplicateOf: canonical.get(p.id) === p.id ? "" : canonical.get(p.id)!,
  }));

  const productIndex = buildIndex(data.products);
  const resolveProduct = (id: string, name: string): Match => {
    const match = matchEntity(id, name, productIndex);
    const chosen = !match.targetId ? confirmed[normName(name)] : undefined;
    if (chosen && canonical.has(chosen)) return { targetId: canonical.get(chosen)!, method: "user_confirmed", confidence: 0.95 };
    return match.targetId ? { ...match, targetId: canonical.get(match.targetId)! } : match;
  };

  const transactions: LinkedTransaction[] = data.transactions.map((t) => ({
    ...t,
    productMatch: resolveProduct(t.productId, t.productName),
    supplierMatch: matchEntity(t.supplierId, t.supplierName, supplierIndex),
  }));

  // a location's region may be missing in one source and present in another
  const regions = new Map<string, string>();
  for (const r of [...data.transactions, ...data.feedback]) if (r.location && r.region) regions.set(r.location, r.region);

  const feedback: LinkedFeedback[] = data.feedback.map((f) => {
    const c = classify(f.comment, f.rating);
    return {
      ...f,
      region: f.region || regions.get(f.location) || "",
      match: resolveProduct(f.productId, f.productName),
      sentiment: c.sentiment,
      sentimentBasis: c.basis,
      topics: c.topics,
      matchedTerms: c.terms,
    };
  });

  return { products, suppliers: data.suppliers, transactions, feedback };
}

export type Linked = ReturnType<typeof linkDatasets>;
