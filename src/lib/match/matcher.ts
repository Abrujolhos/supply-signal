import type { Match } from "../types";

export const normName = (s: string) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const normId = (s: string) =>
  s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(?<![0-9])0+(?=[0-9])/g, "");

function bigrams(s: string) {
  const out = new Map<string, number>();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

function dice(x: string, y: string) {
  if (x === y) return 1;
  const [p, q] = [bigrams(x), bigrams(y)];
  let overlap = 0;
  let total = 0;
  for (const [g, c] of p) {
    overlap += Math.min(c, q.get(g) ?? 0);
    total += c;
  }
  for (const c of q.values()) total += c;
  return total ? (2 * overlap) / total : 0;
}

/** Sørensen-Dice over character bigrams, tolerant of word order. */
export function similarity(a: string, b: string): number {
  const sorted = (s: string) => s.split(" ").sort().join(" ");
  const [x, y] = [normName(a), normName(b)];
  return Math.max(dice(x, y), dice(sorted(x), sorted(y)));
}

export interface EntityIndex {
  byId: Set<string>;
  byNormId: Map<string, string>;
  byName: Map<string, string>;
  entries: { id: string; name: string }[];
  cache: Map<string, Match>;
}

export function buildIndex(entries: { id: string; name: string }[]): EntityIndex {
  const index: EntityIndex = { byId: new Set(), byNormId: new Map(), byName: new Map(), entries, cache: new Map() };
  for (const e of entries) {
    index.byId.add(e.id);
    index.byNormId.set(normId(e.id), e.id);
    const n = normName(e.name);
    if (n && !index.byName.has(n)) index.byName.set(n, e.id);
  }
  return index;
}

export const SUGGEST_THRESHOLD = 0.62;

/** Identifiers first, then exact name. A similar name is only ever a suggestion. */
export function matchEntity(id: string, name: string, index: EntityIndex): Match {
  const key = `${id}\u0001${name}`;
  const cached = index.cache.get(key);
  if (cached) return cached;
  const result = compute(id, name, index);
  index.cache.set(key, result);
  return result;
}

function compute(id: string, name: string, index: EntityIndex): Match {
  if (id && index.byId.has(id)) return { targetId: id, method: "exact_id", confidence: 1 };
  const loose = id ? index.byNormId.get(normId(id)) : undefined;
  if (loose) return { targetId: loose, method: "normalised_id", confidence: 0.97 };
  const none: Match = { targetId: "", method: "none", confidence: 0 };
  const n = normName(name);
  if (!n) return none;
  const exact = index.byName.get(n);
  if (exact) return { targetId: exact, method: "exact_name", confidence: 0.9 };

  let best = { targetId: "", score: 0 };
  for (const e of index.entries) {
    if (differentSizes(name, e.name)) continue;
    const score = similarity(name, e.name);
    if (score > best.score) best = { targetId: e.id, score };
  }
  return best.score >= SUGGEST_THRESHOLD ? { ...none, suggestion: best } : none;
}

/** "Oat Drink 1L" and "Oat Drink 2L" are different products, however similar the spelling. */
function differentSizes(a: string, b: string) {
  const numbers = (s: string) => (s.match(/\d+/g) ?? []).sort().join(" ");
  const [x, y] = [numbers(a), numbers(b)];
  return x !== "" && y !== "" && x !== y;
}
