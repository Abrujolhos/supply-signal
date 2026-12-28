"use client";

import { Database, ListChecks, Loader2, PenLine, Sigma } from "lucide-react";
import Link from "next/link";
import type { Analysis } from "@/lib/analytics/engine";
import type { Level, ReviewStatus } from "@/lib/types";
import { useStore } from "./store";

export const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");

export function PageHeader({ title, lead, actions }: { title: string; lead: string; actions?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="max-w-2xl">
        <h1 className="text-[1.75rem] font-bold tracking-[-0.02em] text-navy">{title}</h1>
        <p className="mt-1.5 text-muted">{lead}</p>
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export type Origin = "computed" | "rules" | "ai";
const ORIGIN: Record<Origin, { icon: typeof Sigma; label: string }> = {
  computed: { icon: Sigma, label: "Computed" },
  rules: { icon: ListChecks, label: "Rule-based text" },
  ai: { icon: PenLine, label: "AI-written · not validated" },
};

/** Says where the content of a sheet comes from: counted by code, filled from a template, or written by a model. */
export function OriginMark({ origin }: { origin: Origin }) {
  const { icon: Icon, label } = ORIGIN[origin];
  if (origin === "ai") return <span className="stamp">{label}</span>;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-muted">
      <Icon className="size-3.5" aria-hidden /> {label}
    </span>
  );
}

export function Panel({
  title,
  hint,
  actions,
  origin,
  children,
  className,
}: {
  title?: string;
  hint?: string;
  actions?: React.ReactNode;
  origin?: Origin;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("print-flat min-w-0 rounded-xl border border-line bg-white shadow-panel", className)}>
      {title && (
        <div className="sheet-head flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3">
          <div className="min-w-0 flex-1 basis-52">
            <h2 className="text-base font-semibold">{title}</h2>
            {hint && <p className="mt-0.5 text-[0.8125rem] leading-snug text-muted">{hint}</p>}
          </div>
          {(origin || actions) && (
            <div className="flex max-w-full flex-wrap items-center gap-3">
              {origin && <OriginMark origin={origin} />}
              {actions}
            </div>
          )}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

const BUTTON = {
  primary: "bg-brand text-white hover:bg-brand-strong active:bg-navy",
  secondary: "border border-[#d1d5db] bg-white text-ink hover:border-brand hover:text-brand-strong active:bg-brand-soft",
  ghost: "text-brand hover:bg-brand-soft active:bg-brand/15",
  // on the brand-blue cover and the guided demo panel
  inverse: "bg-white text-brand-strong hover:bg-brand-soft active:bg-brand/15",
  "inverse-outline": "border border-white/45 text-white hover:border-white hover:bg-white/10 active:bg-white/20",
  "inverse-ghost": "text-white underline decoration-white/50 hover:decoration-white",
};
const BUTTON_BASE = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors";

export function Button({
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON }) {
  return <button type="button" {...props} className={cx(BUTTON_BASE, "disabled:pointer-events-none disabled:opacity-50", BUTTON[variant], className)} />;
}

export function LinkButton({ href, variant = "secondary", children }: { href: string; variant?: keyof typeof BUTTON; children: React.ReactNode }) {
  return (
    <Link href={href} className={cx(BUTTON_BASE, BUTTON[variant])}>
      {children}
    </Link>
  );
}

const TONE: Record<Level, string> = {
  high: "border-[#efb4ad] bg-accent-soft text-accent-strong",
  medium: "border-[#e3c486] bg-warn-soft text-warn",
  low: "border-line bg-canvas text-muted",
};
const CONFIDENCE_TONE: Record<Level, string> = {
  high: "border-brand bg-white text-brand-strong",
  medium: "border-brand-line bg-white text-brand",
  low: "border-line bg-white text-muted",
};
const LABEL: Record<Level, string> = { high: "High", medium: "Medium", low: "Low" };

export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-transparent px-1.5 py-px text-xs font-semibold", className)}>{children}</span>;
}
export const PriorityBadge = ({ level }: { level: Level }) => <Badge className={TONE[level]}>{LABEL[level]} priority</Badge>;
export const ConfidenceBadge = ({ level }: { level: Level }) => <Badge className={CONFIDENCE_TONE[level]}>{LABEL[level]} confidence</Badge>;

export const REVIEW_LABEL: Record<ReviewStatus, string> = {
  open: "Not reviewed",
  confirmed: "Confirmed",
  dismissed: "Dismissed",
  investigating: "Investigating",
};
export function ReviewBadge({ status }: { status: ReviewStatus }) {
  const tone = {
    open: "border-line border-dashed bg-white text-muted",
    confirmed: "border-[#8fcfbf] bg-good-soft text-good",
    dismissed: "border-line bg-canvas text-muted line-through",
    investigating: "border-[#e3c486] bg-warn-soft text-warn",
  }[status];
  return <Badge className={tone}>{REVIEW_LABEL[status]}</Badge>;
}

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="px-4 py-3">
      <dt className="text-[0.8125rem] text-muted">{label}</dt>
      <dd className="mt-0.5 text-xl font-semibold tracking-tight">{value}</dd>
      {note && <dd className="text-xs text-muted">{note}</dd>}
    </div>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
  all = "All",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  all?: string;
}) {
  return (
    // a long product name in the list must not widen the page
    <label className="flex min-w-36 max-w-full flex-1 flex-col gap-1 text-xs font-semibold text-muted sm:max-w-72 sm:flex-none">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full min-w-0 rounded-lg border border-[#d1d5db] bg-white px-2 text-sm font-normal text-ink hover:border-brand"
      >
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line px-4 py-10 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Table({ head, children, caption }: { head: React.ReactNode[]; children: React.ReactNode; caption: string }) {
  return (
    // focusable so that keyboard users can scroll a wide table
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`${caption} table`}>
      <table className="w-full border-collapse text-left text-sm [&_td]:border-t [&_td]:border-line [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_tbody_tr:hover]:bg-canvas/70">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-ink/70 text-xs text-muted">
            {head.map((h, i) => (
              <th key={i} scope="col" className="whitespace-nowrap font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-muted">
      <Loader2 className="size-5 animate-spin" aria-hidden /> {label}
    </div>
  );
}

/** Renders the page only once data exists; otherwise offers the demo dataset. */
export function NeedsData({ children }: { children: (analysis: Analysis) => React.ReactNode }) {
  const { ready, analysis, loading, loadDemo, error } = useStore();
  if (!ready) return <Loading label="Opening workspace" />;
  if (loading) return <Loading label={loading} />;
  if (analysis) return <div className="enter">{children(analysis)}</div>;
  return (
    <Panel>
      <Empty title="No data loaded yet">
        <p>Load the synthetic demonstration dataset, or import your own files in the Data Room.</p>
        {error && <p className="mt-2 text-accent">{error}</p>}
        <div className="mt-4 flex justify-center gap-2">
          <Button onClick={() => void loadDemo()}>
            <Database className="size-4" aria-hidden /> Load demo dataset
          </Button>
          <LinkButton href="/data">Open Data Room</LinkButton>
        </div>
      </Empty>
    </Panel>
  );
}

export const monthLabel = (month: string) =>
  month ? new Date(`${month.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }) : "";
export const dateLabel = (date: string) =>
  date ? new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
