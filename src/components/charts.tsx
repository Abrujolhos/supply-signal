"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Empty, monthLabel } from "./ui";
import { shorten } from "@/lib/labels";

// colours come from the design tokens in globals.css; "var(--color-brand)" follows branding.json
export const COLORS = { positive: "#12996b", neutral: "#c4c9d2", negative: "var(--color-accent)", brand: "var(--color-brand)", muted: "#c4c9d2" };
export const SERIES = ["var(--color-brand)", "#b86b00", "#3f6db3", "#7a3fc4", "#c2386b"];

const AXIS = { fontSize: 12, fill: "#4b5563" };
const TOOLTIP = {
  contentStyle: { borderRadius: 10, border: "1px solid #d1d5db", boxShadow: "0 10px 24px -14px rgb(15 23 42 / .3)", fontSize: 13, padding: "6px 10px" },
  itemStyle: { color: "#1f2937", padding: 0 },
  labelStyle: { fontWeight: 600, marginBottom: 2 },
  cursor: { fill: "rgb(15 23 42 / 0.05)" },
};
const LEGEND = { iconType: "square" as const, iconSize: 10, wrapperStyle: { fontSize: 12 }, formatter: (v: string) => <span style={{ color: "#4b5563" }}>{v}</span> };

interface SentimentRow {
  month: string;
  positive: number;
  neutral: number;
  negative: number;
}

/** Monthly feedback volume by sentiment. Clicking a month selects it. */
export function SentimentTrend({ data, selected, onSelect, height = 260 }: { data: SentimentRow[]; selected?: string; onSelect?: (month: string) => void; height?: number }) {
  if (!data.some((d) => d.positive + d.neutral + d.negative)) return <Empty title="No feedback for this selection" />;
  const click = onSelect ? (_: unknown, i: number) => onSelect(data[i].month) : undefined;
  const bars = [
    ["positive", "Positive"],
    ["neutral", "Neutral"],
    ["negative", "Negative"],
  ] as const;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ left: -12, right: 4, top: 4 }} maxBarSize={24}>
        <CartesianGrid vertical={false} stroke="#e7e9ed" />
        <XAxis dataKey="month" tickFormatter={monthLabel} tick={AXIS} tickLine={false} axisLine={{ stroke: "#d4d7dd" }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} label={{ value: "records", angle: -90, position: "insideLeft", offset: 22, style: AXIS }} />
        <Tooltip {...TOOLTIP} labelFormatter={(m) => monthLabel(String(m))} />
        <Legend {...LEGEND} />
        {bars.map(([key, name]) => (
          <Bar key={key} isAnimationActive={false} dataKey={key} name={name} stackId="s" fill={COLORS[key]} stroke="#fff" strokeWidth={1} onClick={click} cursor={onSelect ? "pointer" : undefined} fillOpacity={1} opacity={selected ? 0.9 : 1} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export interface BarDatum {
  id: string;
  label: string;
  value: number;
}

/** Axis label that works as a button, so selection is possible from the keyboard. */
function SelectableTick({
  x,
  y,
  payload,
  index,
  ids,
  selected,
  onSelect,
  max,
}: {
  max: number;
  x?: number;
  y?: number;
  index?: number;
  payload?: { value: string };
  ids: string[];
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const id = ids[index ?? 0];
  return (
    <text
      x={x}
      y={y}
      dy="0.35em"
      textAnchor="end"
      fontSize={12}
      fill={selected === id ? "var(--color-brand)" : "#1f2937"}
      fontWeight={selected === id ? 700 : 400}
      role="button"
      tabIndex={0}
      aria-pressed={selected === id}
      aria-label={payload?.value}
      className="cursor-pointer hover:underline"
      onClick={() => onSelect(id)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(id))}
    >
      {shorten(payload?.value ?? "", max) !== payload?.value && <title>{payload?.value}</title>}
      {shorten(payload?.value ?? "", max)}
    </text>
  );
}

/** Round axis steps (1, 2, 2.5 or 5 times a power of ten) from zero to at least `max`. */
function niceTicks(max: number) {
  if (!(max > 0)) return [0, 1];
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = power * [1, 2, 2.5, 5, 10].find((m) => m * power >= raw)!;
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => Number((i * step).toPrecision(12)));
}

/** Horizontal ranking. Clicking a bar (or its label) selects the item. */
export function RankBars({
  data,
  format = (v) => v.toLocaleString("en-GB"),
  name,
  selected,
  onSelect,
  color = COLORS.brand,
  labelWidth = 150,
}: {
  data: BarDatum[];
  format?: (value: number) => string;
  name: string;
  selected?: string;
  onSelect?: (id: string) => void;
  color?: string;
  labelWidth?: number;
}) {
  if (!data.length) return <Empty title="Nothing to show for this selection" />;
  const rows = data.map((d) => ({ ...d, fill: selected && selected !== d.id ? COLORS.muted : color }));
  const ticks = niceTicks(Math.max(...data.map((d) => d.value)));
  // about 6.4px a character at 12px, less the gap before the axis
  const max = Math.floor((labelWidth - 20) / 6.4);
  return (
    <ResponsiveContainer width="100%" height={data.length * 30 + 36}>
      <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 16, top: 0, bottom: 0 }} barCategoryGap={6}>
        <CartesianGrid horizontal={false} stroke="#e7e9ed" />
        <XAxis type="number" ticks={ticks} domain={[0, ticks.at(-1)!]} tick={AXIS} tickFormatter={(v: number) => format(v)} tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey="label"
          width={labelWidth}
          tick={onSelect ? <SelectableTick ids={data.map((d) => d.id)} selected={selected} onSelect={onSelect} max={max} /> : { ...AXIS, fill: "#1f2937" }}
          tickFormatter={(v: string) => shorten(v, max)}
          tickLine={false}
          axisLine={false}
          interval={0}
        />
        <Tooltip {...TOOLTIP} formatter={(v) => [format(Number(v)), name]} />
        <Bar isAnimationActive={false} dataKey="value" name={name} radius={[0, 4, 4, 0]} maxBarSize={18} cursor={onSelect ? "pointer" : undefined} onClick={onSelect ? (_, i) => onSelect(data[i].id) : undefined} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TimeLine({
  data,
  lines,
  unit,
  format,
  height = 220,
  xFormat = monthLabel,
}: {
  data: Record<string, unknown>[];
  lines: { key: string; name: string; color?: string }[];
  unit: string;
  format: (value: number) => string;
  height?: number;
  xFormat?: (value: string) => string;
}) {
  if (!data.some((d) => lines.some((l) => d[l.key] !== null && d[l.key] !== undefined))) return <Empty title="No values for this selection" />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ left: 0, right: 12, top: 4 }}>
        <CartesianGrid vertical={false} stroke="#e7e9ed" />
        <XAxis dataKey="month" tickFormatter={xFormat} tick={AXIS} tickLine={false} axisLine={{ stroke: "#d4d7dd" }} />
        <YAxis tick={AXIS} tickFormatter={(v: number) => format(v)} tickLine={false} axisLine={false} width={72} allowDecimals={data.some((d) => lines.some((l) => !Number.isInteger(d[l.key] ?? 0)))} domain={["auto", "auto"]} label={{ value: unit, angle: -90, position: "insideLeft", style: AXIS }} />
        <Tooltip {...TOOLTIP} cursor={{ stroke: "#9ca3af" }} labelFormatter={(m) => xFormat(String(m))} formatter={(v, n) => [format(Number(v)), n]} />
        {lines.length > 1 && <Legend {...LEGEND} />}
        {lines.map((l, i) => (
          <Line isAnimationActive={false} key={l.key} dataKey={l.key} name={l.name} stroke={l.color ?? SERIES[i % SERIES.length]} strokeWidth={2} dot={{ r: 2.5 }} activeDot={{ r: 5 }} connectNulls />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Grid of negative-feedback shares; darker means more negative. */
export function Heatmap({
  rows,
  columns,
  value,
  onSelect,
  caption,
}: {
  rows: { id: string; label: string }[];
  columns: { id: string; label: string }[];
  value: (row: string, column: string) => { share: number; n: number } | null;
  onSelect?: (row: string, column: string) => void;
  caption: string;
}) {
  if (!rows.length || !columns.length) return <Empty title="Not enough data for a comparison" />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0.5 text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <td />
            {columns.map((c) => (
              <th key={c.id} scope="col" className="min-w-16 px-1 pb-1 align-bottom font-semibold text-muted">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row" className="whitespace-nowrap pr-2 text-right font-normal">
                {r.label}
              </th>
              {columns.map((c) => {
                const v = value(r.id, c.id);
                if (!v) return <td key={c.id} className="rounded bg-canvas text-center text-muted" title="Fewer than 5 records">–</td>;
                const strength = Math.min(1, v.share / 0.8);
                return (
                  <td key={c.id} className="p-0">
                    <button
                      type="button"
                      onClick={() => onSelect?.(r.id, c.id)}
                      title={`${r.label} · ${c.label}: ${Math.round(v.share * 100)}% negative of ${v.n} records`}
                      className="tabular h-8 w-full rounded-sm"
                      style={{ background: `rgb(213 35 43 / ${0.06 + strength * 0.9})`, color: strength > 0.55 ? "#fff" : "#1f2937" }}
                    >
                      {Math.round(v.share * 100)}%
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** How the comments split, with the positive share in the middle. */
export function SentimentDonut({ counts }: { counts: { positive: number; neutral: number; negative: number } }) {
  const total = counts.positive + counts.neutral + counts.negative;
  if (!total) return <Empty title="No feedback for this selection" />;
  const slices = (["positive", "neutral", "negative"] as const).map((key) => ({ key, name: key[0].toUpperCase() + key.slice(1), value: counts[key] }));
  const share = (n: number) => `${Math.round((n / total) * 100)}%`;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
      <div className="relative size-44" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer={false}>
            <Pie rootTabIndex={-1} data={slices} dataKey="value" innerRadius="74%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
              {slices.map((s) => <Cell key={s.key} fill={COLORS[s.key]} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular text-3xl font-bold text-navy">{share(counts.positive)}</span>
          <span className="text-xs text-muted">Positive</span>
        </div>
      </div>
      <dl className="min-w-40 space-y-2 text-sm">
        {slices.map((s) => (
          <div key={s.key} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: COLORS[s.key] }} aria-hidden />
            <dt className="flex-1">{s.name}</dt>
            <dd className="tabular font-semibold">{share(s.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** One share over the months, filled underneath. Months without records leave no point. */
export function ShareArea({ data, name, color = COLORS.negative, height = 200 }: { data: { month: string; v: number | null }[]; name: string; color?: string; height?: number }) {
  if (!data.some((d) => d.v !== null)) return <Empty title="No values for this selection" />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ left: -14, right: 10, top: 6 }}>
        <CartesianGrid vertical={false} stroke="#eceef1" />
        <XAxis dataKey="month" tickFormatter={monthLabel} tick={AXIS} tickLine={false} axisLine={{ stroke: "#d6dae0" }} />
        <YAxis tick={AXIS} tickFormatter={(v: number) => `${v}%`} tickLine={false} axisLine={false} />
        <Tooltip {...TOOLTIP} labelFormatter={(m) => monthLabel(String(m))} formatter={(v) => [`${v}%`, name]} />
        <Area isAnimationActive={false} dataKey="v" name={name} stroke={color} strokeWidth={2} fill={color} fillOpacity={0.1} dot={{ r: 2.5 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
