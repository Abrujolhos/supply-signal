"use client";

import { useState } from "react";
import { TimeLine } from "@/components/charts";
import { Panel, Table } from "@/components/ui";
import type { Analysis } from "@/lib/analytics/engine";
import { DEFAULT_ASSUMPTIONS, project, SCENARIOS, type Assumptions } from "@/lib/analytics/forecast";
import { money, pct } from "@/lib/analytics/stats";
import type { Finding } from "@/lib/types";

const COLOR = { nothing: "var(--color-accent)", early: "#12996b", late: "#b86b00" };
const CONTROLS: { key: keyof Assumptions; label: string; min: number; max: number; step: number; show: (v: number) => string }[] = [
  { key: "actionLag", label: "Months before a fix shows", min: 0, max: 3, step: 1, show: (v) => String(v) },
  { key: "recovery", label: "Gap closed each month after that", min: 0.1, max: 0.9, step: 0.1, show: (v) => pct(v) },
  { key: "lateDelay", label: "Months lost if action is late", min: 1, max: 5, step: 1, show: (v) => String(v) },
];

export function ProjectionPanel({ finding, analysis }: { finding: Finding; analysis: Analysis }) {
  const [assumptions, setAssumptions] = useState(DEFAULT_ASSUMPTIONS);
  const p = project(finding, analysis, assumptions);
  if (!p) return null;

  const data = [
    ...p.months.map((month, i) => {
      const actual = p.history[i] === null ? null : p.history[i] * 100;
      // the scenarios start from the recent average, drawn at the last month with data
      const start = i === p.months.length - 1 ? p.current * 100 : null;
      return { month, actual, nothing: start, early: start, late: start };
    }),
    ...p.future.map((month, i) => ({ month, actual: null, nothing: p.rate.nothing[i] * 100, early: p.rate.early[i] * 100, late: p.rate.late[i] * 100 })),
  ];
  const end = p.future.length - 1;
  // "May 27" reads as a day, so prose and headings use the full month
  const endMonth = new Date(`${p.future[end]}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const points = Math.round(p.trendPerMonth * 100);
  const trend = Math.abs(p.trendPerMonth) < 0.005 ? "roughly flat" : `${points > 0 ? "rising" : "falling"} about ${Math.abs(points) || "under 1"} points a month`;
  const avoided = p.complaints.nothing - p.complaints.early;

  return (
    <Panel
      origin="computed"
      title="What happens next"
      hint={`Share of comments that are ${p.measure}. A scenario built from the trend and your assumptions, not a prediction.`}
    >
      <p className="max-w-[75ch]">
        Over the last three months: <strong>{pct(p.current)}</strong>, {trend}. If nothing changes, {endMonth} is around{" "}
        <strong>{pct(p.rate.nothing[end])}</strong> (noise range {pct(p.band.low[end])} to {pct(p.band.high[end])}). Acting now instead of doing nothing would mean about{" "}
        <strong>{Math.max(0, avoided)} fewer complaints</strong> over {p.future.length} months.
      </p>
      <div className="mt-3">
        <TimeLine
          data={data}
          unit="% of comments"
          format={(v) => `${Math.round(v)}%`}
          height={260}
          lines={[{ key: "actual", name: "Recorded", color: "var(--color-brand)" }, ...SCENARIOS.map((s) => ({ key: s.key, name: s.name, color: COLOR[s.key] }))]}
        />
      </div>
      <Table caption="Scenario comparison" head={["Scenario", `Rate in ${endMonth}`, "Expected complaints", "Months well above normal", ...(p.spendPerMonth ? ["Bought during those months"] : [])]}>
        {SCENARIOS.map((s) => (
          <tr key={s.key}>
            <td className="font-semibold">{s.name}</td>
            <td className="tabular">{pct(p.rate[s.key][end])}</td>
            <td className="tabular">{p.complaints[s.key]}</td>
            <td className="tabular">{p.monthsElevated[s.key]} of {p.future.length}</td>
            {p.spendPerMonth > 0 && <td className="tabular">{money(p.spendAtRisk[s.key])}</td>}
          </tr>
        ))}
      </Table>
      <fieldset className="no-print mt-4 grid gap-4 sm:grid-cols-3">
        <legend className="mb-1 text-sm font-semibold">Assumptions you can change</legend>
        {CONTROLS.map((c) => (
          <label key={c.key} className="text-sm">
            <span className="flex justify-between gap-2">
              {c.label} <span className="tabular font-semibold">{c.show(assumptions[c.key])}</span>
            </span>
            <input
              type="range"
              className="mt-1 w-full accent-brand"
              min={c.min}
              max={c.max}
              step={c.step}
              value={assumptions[c.key]}
              onChange={(e) => setAssumptions({ ...assumptions, [c.key]: Number(e.target.value) })}
            />
          </label>
        ))}
      </fieldset>
      <p className="mt-3 text-xs text-muted">
        Method: the average of the last three months is carried forward with its monthly trend, fading each month. After a fix it moves back toward {pct(p.target)}. Comment volume (about{" "}
        {Math.round(p.commentsPerMonth)} a month){p.spendPerMonth > 0 ? ` and purchases (${money(p.spendPerMonth)} a month) are held at recent levels. Money shown is spend exposed to the problem, not a loss or a saving.` : " is held at recent levels."}
      </p>
    </Panel>
  );
}
