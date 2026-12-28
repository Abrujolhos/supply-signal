/**
 * A product's price change set against the price change of its peers over the same months,
 * so that a rise every product shares (inflation, a new price list) raises no signal on its own.
 */
import { groupBy, monthOf, sum } from "./stats";

export interface PricedRecord {
  productId: string;
  date: string;
  quantity: number;
  amount: number;
}

export interface PriceWindow {
  before: number; // weighted unit price in the first months
  after: number; // weighted unit price in the recent months
  change: number; // after / before - 1
  recentQuantity: number; // units bought in the recent months
}

export interface PriceBenchmark extends PriceWindow {
  /** Median price change of the peers, the product included. */
  median: number;
  /** Rise beyond the peers' change: after / (before × (1 + median)) - 1. */
  excess: number;
  /** What each unit cost above the peers' change in the recent months. */
  abovePerUnit: number;
  scope: "category" | "all";
  group: string; // the category, or "" for all products
  peers: number; // products in the comparison, this one included
}

/** A category needs this many products with a price in both windows to be its own benchmark. */
export const MIN_CATEGORY_PEERS = 5;

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Weighted unit price per product in the first and the recent months; only products bought in both. */
export function priceWindows(records: PricedRecord[], first: Set<string>, recent: Set<string>): Map<string, PriceWindow> {
  const out = new Map<string, PriceWindow>();
  for (const [productId, rows] of groupBy(records.filter((r) => r.productId), (r) => r.productId)) {
    const early = rows.filter((r) => first.has(monthOf(r.date)));
    const late = rows.filter((r) => recent.has(monthOf(r.date)));
    const q1 = sum(early.map((r) => r.quantity));
    const q2 = sum(late.map((r) => r.quantity));
    if (!q1 || !q2) continue;
    const before = sum(early.map((r) => r.amount)) / q1;
    const after = sum(late.map((r) => r.amount)) / q2;
    if (!before || !after) continue;
    out.set(productId, { before, after, change: after / before - 1, recentQuantity: q2 });
  }
  return out;
}

/**
 * The product's change against the median change of its category, or of all products when the category
 * has fewer than five with a price in both windows. Null when there is nothing to compare it with.
 */
export function benchmark(productId: string, windows: Map<string, PriceWindow>, categoryOf: (id: string) => string): PriceBenchmark | null {
  const own = windows.get(productId);
  if (!own) return null;
  const category = categoryOf(productId);
  const inCategory = category ? [...windows.keys()].filter((id) => categoryOf(id) === category) : [];
  const scope = inCategory.length >= MIN_CATEGORY_PEERS ? "category" : "all";
  const peers = scope === "category" ? inCategory : [...windows.keys()];
  // a product compared only with itself says nothing
  if (peers.length < 2) return null;
  const m = median(peers.map((id) => windows.get(id)!.change));
  const expected = own.before * (1 + m);
  return {
    ...own,
    median: m,
    excess: own.after / expected - 1,
    abovePerUnit: own.after - expected,
    scope,
    group: scope === "category" ? category : "",
    peers: peers.length,
  };
}
