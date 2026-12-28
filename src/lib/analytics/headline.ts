/** The headline figures and their changes. A change is only shown when both periods can really be compared. */

/** Fewer records than this say too little to compare a share or to rank by it. */
export const MIN_SAMPLE = 20;

const monthsBack = (latest: string, offset: number) => {
  const [year, month] = latest.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 - offset, 1)).toISOString().slice(0, 7);
};

/** The 3 calendar months ending at `latest` and the 3 before. Null unless all six hold records. */
export function comparison<T extends { date: string }>(rows: T[], latest: string, minimum = 1) {
  if (!latest) return null;
  const nowMonths = [2, 1, 0].map((n) => monthsBack(latest, n));
  const beforeMonths = [5, 4, 3].map((n) => monthsBack(latest, n));
  const held = new Set(rows.map((r) => r.date.slice(0, 7)));
  if (![...nowMonths, ...beforeMonths].every((m) => held.has(m))) return null;
  const within = (months: string[]) => rows.filter((r) => months.includes(r.date.slice(0, 7)));
  const [now, before] = [within(nowMonths), within(beforeMonths)];
  return now.length < minimum || before.length < minimum ? null : { now, before, nowMonths, beforeMonths };
}

/** "+4%" for counts and amounts, "-6 pts" for shares (0 to 1), "+0.2" for ratings. Null when nothing moved. */
export function change(now: number, before: number, kind: "%" | "pts" | "points"): string | null {
  if (kind === "%" && !before) return null;
  const by = kind === "%" ? Math.round((now / before - 1) * 100) : kind === "pts" ? Math.round((now - before) * 100) : Math.round((now - before) * 10) / 10;
  if (!by) return null;
  const sign = by > 0 ? "+" : "";
  return kind === "points" ? `${sign}${by.toFixed(1)}` : `${sign}${by}${kind === "%" ? "%" : " pts"}`;
}

/** Highest negative share first; suppliers with too few comments go after, whatever their share. */
export const rankByShare = <T extends { feedback: number; negativeShare: number }>(list: T[], minimum = MIN_SAMPLE) =>
  [...list].sort((a, b) => Number(b.feedback >= minimum) - Number(a.feedback >= minimum) || b.negativeShare - a.negativeShare);
