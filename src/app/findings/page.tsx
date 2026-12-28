"use client";

import { useState } from "react";
import { FilterBar } from "@/components/filter-bar";
import { FindingList } from "@/components/finding-list";
import { useStore } from "@/components/store";
import { NeedsData, PageHeader, REVIEW_LABEL, Select } from "@/components/ui";
import type { Analysis } from "@/lib/analytics/engine";
import { filterFindings } from "@/lib/analytics/filter-findings";
import { FINDING_TYPE_LABELS } from "@/lib/types";

const options = (record: Record<string, string>) => Object.entries(record).map(([value, label]) => ({ value, label }));

function Findings({ analysis }: { analysis: Analysis }) {
  const { filters, reviews } = useStore();
  const [priority, setPriority] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const list = filterFindings(analysis, filters, { priority, type, status }, reviews);
  return (
    <div className="space-y-5">
      <PageHeader title="Intelligence Findings" lead="Patterns computed across the loaded sources. Each one is a signal to investigate, not a conclusion." />
      <div className="flex flex-wrap items-end gap-3">
        <Select label="Priority" value={priority} onChange={setPriority} options={options({ high: "High", medium: "Medium", low: "Low" })} />
        <Select label="Type" value={type} onChange={setType} options={options(FINDING_TYPE_LABELS)} />
        <Select label="Validation" value={status} onChange={setStatus} options={options(REVIEW_LABEL)} />
      </div>
      <FilterBar analysis={analysis} show={["period", "location", "category", "supplier", "product"]} />
      <p className="text-sm text-muted" aria-live="polite">
        {list.length} of {analysis.findings.length} findings
      </p>
      <FindingList findings={list} analysis={analysis} />
    </div>
  );
}

export default function FindingsPage() {
  return <NeedsData>{(analysis) => <Findings analysis={analysis} />}</NeedsData>;
}
