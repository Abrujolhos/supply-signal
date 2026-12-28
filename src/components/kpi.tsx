"use client";

import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { CountUp } from "./live-fill";

const TONES = {
  blue: "bg-brand-soft [&_.kpi-icon]:text-brand",
  green: "bg-good-soft [&_.kpi-icon]:text-good",
  violet: "bg-violet-soft [&_.kpi-icon]:text-violet",
  amber: "bg-warn-soft [&_.kpi-icon]:text-warn",
};

export interface Delta {
  text: string;
  up: boolean;
  /** null: the direction is neither good nor bad */
  good: boolean | null;
}

/** A headline figure from the files. When the files do not hold it, the card says so instead. */
export function Kpi({ icon: Icon, tone, label, value, delta, note, missing = "Not in your data", count = false }: { icon: LucideIcon; tone: keyof typeof TONES; label: string; value: string | null; delta?: Delta | null; note: string; missing?: string; count?: boolean }) {
  const Arrow = delta?.up ? ArrowUpRight : ArrowDownRight;
  return (
    <div className={`rounded-xl px-4 py-4 ${TONES[tone]}`}>
      <Icon className="kpi-icon size-6" aria-hidden />
      <p className={value === null ? "mt-3 text-base font-semibold text-muted" : "tabular mt-3 text-[1.75rem] font-bold leading-none tracking-tight text-navy"}>{value === null ? missing : <CountUp text={value} active={count} />}</p>
      <p className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 text-sm font-medium text-navy">
        {label}
        {delta && (
          <span className={`inline-flex items-center text-xs font-semibold ${delta.good === null ? "text-muted" : delta.good ? "text-good" : "text-accent-strong"}`}>
            <Arrow className="size-3.5" aria-hidden /> {delta.text}
          </span>
        )}
      </p>
      <p className="text-xs text-muted">{note}</p>
    </div>
  );
}
