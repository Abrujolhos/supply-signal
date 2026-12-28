/**
 * "What happens next" scenarios for a finding. Plain arithmetic on the monthly record,
 * with the assumptions shown to the reader and adjustable. A scenario, not a prediction.
 */
import type { Finding, LinkedFeedback } from "../types";
import type { Analysis } from "./engine";
import { mean, monthOf, share, sum } from "./stats";

export interface Assumptions {
  horizon: number; // months ahead
  actionLag: number; // months before a fix shows in feedback
  recovery: number; // share of the remaining gap closed each month once it works (0..1)
  lateDelay: number; // months lost before a late correction starts
}

export const DEFAULT_ASSUMPTIONS: Assumptions = { horizon: 6, actionLag: 1, recovery: 0.4, lateDelay: 3 };

export const SCENARIOS = [
  { key: "nothing", name: "Do nothing" },
  { key: "early", name: "Act now" },
  { key: "late", name: "Act late" },
] as const;
export type ScenarioKey = (typeof SCENARIOS)[number]["key"];

export interface Projection {
  measure: string; // what the rate counts
  months: string[]; // months with data
  history: (number | null)[]; // monthly rate
  current: number; // pooled rate of the recent window
  target: number; // where the rate returns to if the problem is fixed
  trendPerMonth: number; // fitted change per month, in share points (0.03 = 3 points)
  future: string[];
  rate: Record<ScenarioKey, number[]>;
  band: { low: number[]; high: number[] }; // sampling noise around "do nothing"
  commentsPerMonth: number;
  complaints: Record<ScenarioKey, number>; // expected over the horizon
  spendPerMonth: number;
  spendAtRisk: Record<ScenarioKey, number>; // bought while the rate stays well above target
  monthsElevated: Record<ScenarioKey, number>;
  assumptions: Assumptions;
}

const PROJECTABLE = new Set(["quality_signal", "procurement_exposure", "availability_substitution", "price_value", "location_issue", "supplier_signal"]);
const ELEVATED = 0.1; // above target by this much
// each further month adds much less: a recent jump is not assumed to keep repeating
const DAMPING = 0.6;
const CEILING = 0.95;
const WINDOW = 6; // months used to fit the trend

const nextMonth = (month: string, ahead: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + ahead, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** Least-squares slope of the monthly rate, weighted by the number of comments. */
function slopeOf(points: { x: number; y: number; w: number }[]) {
  const w = sum(points.map((p) => p.w));
  if (points.length < 3 || !w) return 0;
  const mx = sum(points.map((p) => p.x * p.w)) / w;
  const my = sum(points.map((p) => p.y * p.w)) / w;
  const spread = sum(points.map((p) => p.w * (p.x - mx) ** 2));
  return spread ? sum(points.map((p) => p.w * (p.x - mx) * (p.y - my))) / spread : 0;
}

export function project(finding: Finding, analysis: Analysis, assumptions: Assumptions = DEFAULT_ASSUMPTIONS): Projection | null {
  if (!PROJECTABLE.has(finding.type)) return null;
  const { months } = analysis;
  if (months.length < 4) return null;

  const isQuality = (f: LinkedFeedback) => f.topics.includes("quality") || f.topics.includes("taste_texture");
  const counts =
    finding.type === "availability_substitution"
      ? { measure: "negative availability complaints", hit: (f: LinkedFeedback) => f.sentiment === "negative" && f.topics.includes("availability") }
      : finding.type === "supplier_signal"
        ? { measure: "negative comments about quality, taste or texture", hit: (f: LinkedFeedback) => f.sentiment === "negative" && isQuality(f) }
        : { measure: "negative feedback", hit: (f: LinkedFeedback) => f.sentiment === "negative" };

  const products = new Set(finding.productIds);
  const site = finding.type === "location_issue" ? finding.locations[0] : "";
  const linked = analysis.feedback.filter((f) => f.match.targetId);
  const scope = linked.filter((f) => products.has(f.match.targetId) && (!site || f.location === site));
  const others = linked.filter((f) => !products.has(f.match.targetId) || (site !== "" && f.location !== site));
  if (!scope.length) return null;

  const rateOf = (xs: LinkedFeedback[]) => share(xs.filter(counts.hit).length, xs.length);
  const byMonth = months.map((m) => scope.filter((f) => monthOf(f.date) === m));
  const recentCount = Math.min(3, Math.floor(months.length / 2));
  const recentMonths = new Set(months.slice(-recentCount));
  const recent = scope.filter((f) => recentMonths.has(monthOf(f.date)));
  const before = scope.filter((f) => !recentMonths.has(monthOf(f.date)));
  const current = rateOf(recent);

  // trend findings return to their own earlier level; the others to the level everyone else has
  const ownBaseline = ["quality_signal", "procurement_exposure", "price_value"].includes(finding.type) && before.length >= 8;
  const target = Math.min(current, ownBaseline ? rateOf(before) : rateOf(others));

  const window = byMonth.slice(-WINDOW);
  const fitted = slopeOf(window.map((xs, x) => ({ x, y: rateOf(xs), w: xs.length })));
  const trend = Math.max(-0.05, Math.min(0.06, fitted));

  const { horizon, actionLag, recovery, lateDelay } = assumptions;
  const steps = Array.from({ length: horizon }, (_, i) => i + 1);
  let damped = 0;
  const nothing = steps.map((t) => {
    damped += DAMPING ** t;
    return Math.max(target, Math.min(CEILING, current + trend * damped));
  });
  /** Follows "do nothing" until the fix takes effect, then closes the gap to the target. */
  const fixedAfter = (effect: number) =>
    steps.map((t) => {
      if (t <= effect) return nothing[t - 1];
      const from = effect ? nothing[Math.min(effect, horizon) - 1] : current;
      return target + (from - target) * (1 - recovery) ** (t - effect);
    });
  const rate = { nothing, early: fixedAfter(actionLag), late: fixedAfter(lateDelay + actionLag) };

  const commentsPerMonth = recent.length / recentCount;
  const tx = analysis.transactions.filter((t) => products.has(t.productMatch.targetId) && (!site || t.location === site));
  const spendPerMonth = mean([...recentMonths].map((m) => sum(tx.filter((t) => monthOf(t.date) === m).map((t) => t.amount))));
  const each = <T>(fn: (series: number[]) => T) =>
    Object.fromEntries(SCENARIOS.map((s) => [s.key, fn(rate[s.key])])) as Record<ScenarioKey, T>;
  const elevated = (series: number[]) => series.filter((r) => r > target + ELEVATED).length;
  const noise = (r: number) => (commentsPerMonth ? 1.96 * Math.sqrt((r * (1 - r)) / commentsPerMonth) : 0);

  return {
    measure: counts.measure,
    months,
    history: byMonth.map((xs) => (xs.length ? rateOf(xs) : null)),
    current,
    target,
    trendPerMonth: trend,
    future: steps.map((t) => nextMonth(months.at(-1)!, t)),
    rate,
    band: { low: nothing.map((r) => Math.max(0, r - noise(r))), high: nothing.map((r) => Math.min(1, r + noise(r))) },
    commentsPerMonth,
    complaints: each((series) => Math.round(sum(series) * commentsPerMonth)),
    spendPerMonth,
    spendAtRisk: each((series) => Math.round(elevated(series) * spendPerMonth)),
    monthsElevated: each(elevated),
    assumptions,
  };
}
