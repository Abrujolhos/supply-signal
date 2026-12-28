export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
export const share = (part: number, total: number) => (total ? part / total : 0);
export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;
/** Difference between two shares, in percentage points. */
export const points = (x: number) => `${Math.round(x * 100)} percentage points`;
// the symbol comes from the loaded files; when they do not say, amounts are shown bare
let currency = "";
export const setCurrency = (symbol: string) => {
  currency = symbol;
};
export const currencySymbol = () => currency;
export const money = (x: number) => `${currency}${Math.round(x).toLocaleString("en-GB")}`;
export const moneyExact = (x: number) => `${currency}${x.toFixed(2)}`;
export const moneyShort = (x: number) => (x >= 1000 ? `${currency}${(x / 1000).toFixed(1)}k` : `${currency}${Math.round(x)}`);

export function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = out.get(k);
    if (list) list.push(item);
    else out.set(k, [item]);
  }
  return out;
}

export const monthOf = (date: string) => date.slice(0, 7);

/** Two-sided p-value of a two-proportion z-test. */
export function twoProportionP(x1: number, n1: number, x2: number, n2: number): number {
  if (!n1 || !n2) return 1;
  const p = (x1 + x2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  if (!se) return 1;
  const z = Math.abs(x1 / n1 - x2 / n2) / se;
  // Abramowitz-Stegun approximation of the normal tail
  const t = 1 / (1 + 0.2316419 * z);
  const tail =
    0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return Math.min(1, 2 * tail);
}

export const formatP = (p: number) => (p < 0.001 ? "p < 0.001" : `p = ${p.toFixed(3)}`);
