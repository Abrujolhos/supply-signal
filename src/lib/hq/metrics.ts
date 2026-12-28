/** HQ Control metrics, computed from the local activity log. Formulas: docs/HQ.md. */
import type { ReviewStatus } from "../types";

export type HqEvent = { at: string } & (
  | { type: "analysis"; ms: number; records: number; findings: number }
  | { type: "import"; source: string; rows: number; rejected: number; duplicates: number }
  | { type: "export"; format: "pdf" | "xlsx" | "csv" | "json" }
  | { type: "review"; findingId: string; status: ReviewStatus }
  | { type: "demo" }
  | { type: "error"; module: string; message: string }
);

export interface Settings {
  hourlyRate: number; // EUR
  /** Minutes a person would spend doing the same task by hand. Assumption, editable. */
  minutes: { analysis: number; export: number; review: number };
}

export const DEFAULT_SETTINGS: Settings = { hourlyRate: 25, minutes: { analysis: 240, export: 60, review: 15 } };

export const MAX_EVENTS = 1000;

const DAY = 86400000;
const within = (e: HqEvent, days: number, now: Date, offset = 0) => {
  const age = (now.getTime() - Date.parse(e.at)) / DAY;
  return age >= offset * days && age < (offset + 1) * days;
};

export function periodKpis(events: HqEvent[], days: number, now = new Date()) {
  const count = (offset: number, test: (e: HqEvent) => boolean) => events.filter((e) => within(e, days, now, offset) && test(e)).length;
  const kpi = (test: (e: HqEvent) => boolean) => ({ value: count(0, test), previous: count(1, test) });
  return {
    analyses: kpi((e) => e.type === "analysis"),
    imports: kpi((e) => e.type === "import"),
    exports: kpi((e) => e.type === "export"),
    reviews: kpi((e) => e.type === "review"),
    errors: kpi((e) => e.type === "error"),
  };
}

export function dailySeries(events: HqEvent[], days: number, now = new Date()) {
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(now.getTime() - (days - 1 - i) * DAY).toISOString().slice(0, 10);
    const list = events.filter((e) => e.at.slice(0, 10) === day);
    return { day, actions: list.filter((e) => e.type !== "error").length, errors: list.filter((e) => e.type === "error").length };
  });
}

export function timeSaved(events: HqEvent[], days: number, settings: Settings, now = new Date()) {
  const list = events.filter((e) => within(e, days, now));
  const tasks = (["analysis", "export", "review"] as const).map((task) => {
    const count = list.filter((e) => e.type === task).length;
    return { task, count, minutesEach: settings.minutes[task], minutes: count * settings.minutes[task] };
  });
  const minutes = tasks.reduce((a, t) => a + t.minutes, 0);
  // no paid model, API or service is called, so the running cost is zero
  const cost = 0;
  const value = (minutes / 60) * settings.hourlyRate;
  return { tasks, minutes, value, cost, net: value - cost };
}

export function errorGroups(events: HqEvent[]) {
  const groups = new Map<string, { module: string; reason: string; count: number; first: string; last: string }>();
  for (const e of events) {
    if (e.type !== "error") continue;
    // strip numbers and quoted values so the same failure groups together and no data is kept
    const reason = e.message.replace(/(["']).*?\1/g, "'…'").replace(/\d+/g, "N").slice(0, 200);
    const key = `${e.module}\u0001${reason}`;
    const g = groups.get(key) ?? { module: e.module, reason, count: 0, first: e.at, last: e.at };
    g.count++;
    if (e.at < g.first) g.first = e.at;
    if (e.at > g.last) g.last = e.at;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
}
