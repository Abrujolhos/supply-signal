"use client";

import { useLayoutEffect, useRef, useState } from "react";

export interface FlowEntry {
  label: string;
  /** A computed figure. Without one the entry is a plain description. */
  value?: string;
  note?: string;
}

const H = 208;
const TONES = {
  // on the brand-blue cover
  dark: { strand: "#ffffff", signal: "#ffffff", node: "var(--color-rail)", dotRing: "#ffffff", label: "text-white", dim: "text-white/75" },
  // on a white sheet
  light: { strand: "var(--color-brand)", signal: "var(--color-brand-strong)", node: "#ffffff", dotRing: "none", label: "text-ink", dim: "text-muted" },
};

function Entry({ entry, tone, stacked = false, className = "" }: { entry: FlowEntry; tone: keyof typeof TONES; stacked?: boolean; className?: string }) {
  const t = TONES[tone];
  const note = `text-xs font-normal leading-tight tracking-normal ${t.dim}`;
  if (entry.value !== undefined)
    return (
      <div className={`flex min-w-0 flex-col justify-center ${className}`}>
        <dt className={`order-2 text-xs leading-tight sm:text-[0.8125rem] ${t.dim}`}>{entry.label}</dt>
        <dd className={`order-1 text-base font-semibold leading-tight tracking-tight sm:text-lg ${t.label}`}>
          {entry.value}
          {entry.note && !stacked && <span className={`ml-1.5 hidden sm:inline ${note}`}>{entry.note}</span>}
        </dd>
        {entry.note && stacked && <dd className={`order-3 mt-0.5 hidden lg:block ${note}`}>{entry.note}</dd>}
      </div>
    );
  return (
    <div className={`flex min-w-0 flex-col justify-center ${className}`}>
      <dt className={`text-[0.8125rem] font-semibold leading-tight sm:text-[0.9375rem] ${t.label}`}>{entry.label}</dt>
      <dd className={`mt-0.5 hidden text-[0.8125rem] leading-tight sm:block ${t.dim}`}>{entry.note}</dd>
    </div>
  );
}

/**
 * The product's idea as one drawing: several sources run in as separate strands, are linked
 * at a node, and leave as a single signal that ends in a decision point (the red dot of the logo).
 * The lines are decorative; every label and figure is real text around them.
 */
export function SignalFlow({
  tone,
  live = false,
  sources,
  linked,
  outcome,
}: {
  tone: keyof typeof TONES;
  /** Draws the trace in and keeps pulses travelling. Off on working pages. */
  live?: boolean;
  sources: FlowEntry[];
  linked: FlowEntry[];
  outcome: FlowEntry[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setW(Math.max(120, Math.round(el.clientWidth)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const t = TONES[tone];
  const c = H / 2;
  // a narrow drawing has no labels on the line, so the pulse can take more of it
  const narrow = w < 320;
  const jx = Math.round(w * (narrow ? 0.36 : 0.32));
  const px = narrow ? [0.48, 0.58, 0.74, 0.84] : [0.66, 0.71, 0.78, 0.825];
  const end = w - 12;
  const strands = sources.map((_, i) => {
    const y = (H * (i + 0.5)) / sources.length;
    return `M0 ${y} C ${jx * 0.56} ${y}, ${jx * 0.5} ${c}, ${jx} ${c}`;
  });
  // the same pulse as the product mark: rise, fall, settle
  const signal = `M${jx} ${c} L${w * px[0]} ${c} L${w * px[1]} ${c - H * 0.27} L${w * px[2]} ${c + H * 0.31} L${w * px[3]} ${c} L${end} ${c}`;

  return (
    <div className={`grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-2 gap-y-4 sm:gap-x-4 ${live ? "trace-live" : ""}`}>
      <dl className="col-start-1 row-start-1 grid max-w-[6.75rem] text-right sm:max-w-none" style={{ height: H, gridTemplateRows: `repeat(${sources.length}, minmax(0, 1fr))` }}>
        {sources.map((s) => (
          <Entry key={s.label} entry={s} tone={tone} />
        ))}
      </dl>

      <div ref={box} className="col-start-2 row-start-1 min-w-0" style={{ height: H }}>
        <svg width="100%" height={H} viewBox={`0 0 ${w} ${H}`} preserveAspectRatio="none" aria-hidden focusable="false" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {strands.map((d, i) => (
            <path key={d} className="trace-line" d={d} pathLength={100} stroke={t.strand} strokeOpacity={0.6} strokeWidth={1.5} style={{ animationDelay: `${i * 0.08}s` }} />
          ))}
          <path className="trace-line" d={signal} pathLength={100} stroke={t.signal} strokeWidth={2.5} style={{ animationDelay: "0.5s" }} />
          {strands.map((d, i) => (
            <path key={d} className="trace-pulse" d={d} pathLength={100} stroke={t.strand} strokeWidth={3} style={{ animationDelay: `${1.6 + i * 0.45}s` }} />
          ))}
          <path className="trace-pulse" d={signal} pathLength={100} stroke={t.signal} strokeWidth={4} style={{ animationDelay: "1.6s" }} />
          <circle cx={jx} cy={c} r={4.5} fill={t.node} stroke={t.signal} strokeWidth={2} />
          <circle className="trace-ring" cx={end} cy={c} r={7} stroke="var(--color-brand-on-dark)" strokeWidth={1.5} />
          <circle className="trace-dot" cx={end} cy={c} r={7} fill="var(--color-brand-on-dark)" stroke={t.dotRing} strokeWidth={2} />
        </svg>
      </div>

      {/* sits on the quiet stretch between the node and the pulse; drops below the drawing on narrow screens */}
      <dl className="col-span-3 row-start-2 flex flex-wrap gap-x-8 gap-y-3 lg:pointer-events-none lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:ml-[35%] lg:grid lg:w-[29%] lg:grid-rows-2 lg:gap-x-0 lg:gap-y-6 lg:self-center">
        {linked.map((s, i) => (
          <Entry key={s.label} entry={s} tone={tone} stacked className={i === 0 ? "lg:h-16 lg:justify-end" : "lg:h-16 lg:justify-start"} />
        ))}
      </dl>

      <dl className="col-start-3 row-start-1 flex max-w-[4.75rem] flex-col justify-center gap-4 self-center sm:max-w-[11rem]">
        {outcome.map((s) => (
          <Entry key={s.label} entry={s} tone={tone} />
        ))}
      </dl>
    </div>
  );
}
