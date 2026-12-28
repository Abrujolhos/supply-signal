"use client";

import Link from "next/link";
import type { Analysis } from "@/lib/analytics/engine";
import { money } from "@/lib/analytics/stats";
import { FINDING_TYPE_LABELS, type Finding } from "@/lib/types";
import { useStore } from "./store";
import { ConfidenceBadge, dateLabel, Empty, PriorityBadge, ReviewBadge } from "./ui";

export function FindingList({ findings, analysis }: { findings: Finding[]; analysis: Analysis }) {
  const { reviews, complete } = useStore();
  if (!findings.length)
    return (
      <Empty title={complete ? "No findings match this selection" : "Findings need consumer feedback"}>
        {complete ? "Widen the filters to see more." : "Complete the import in the Data Room."}
      </Empty>
    );
  const supplierName = new Map(analysis.suppliers.map((s) => [s.id, s.name]));
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
      {findings.map((f) => (
        <li key={f.id}>
          <Link href={`/findings/view?id=${encodeURIComponent(f.id)}`} className="block px-5 py-4 transition-colors hover:bg-brand-soft/50 focus-visible:-outline-offset-2">
            <span className="flex flex-wrap items-center gap-2">
              <PriorityBadge level={f.priority} />
              <ConfidenceBadge level={f.confidence} />
              <ReviewBadge status={reviews[f.id]?.status ?? "open"} />
              <span className="text-xs text-muted">{FINDING_TYPE_LABELS[f.type]}</span>
            </span>
            <span className="mt-2 block text-[1.0625rem] font-semibold">{f.title}</span>
            <span className="block text-muted">{f.description}</span>
            <span className="tabular mt-2 flex flex-wrap gap-x-5 text-xs text-muted">
              {f.supplierIds.length > 0 && <span>Supplier: {f.supplierIds.map((id) => supplierName.get(id)).join(", ")}</span>}
              {f.period.from && <span>{dateLabel(f.period.from)} to {dateLabel(f.period.to)}</span>}
              {f.exposureSpend > 0 && <span>Spend in scope: {money(f.exposureSpend)}</span>}
              <span>{f.evidence.feedbackRows.length} feedback{f.evidence.transactionRows.length > 0 && ` · ${f.evidence.transactionRows.length} purchase records`}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
