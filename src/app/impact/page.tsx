"use client";

import { ArrowRight, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useStore, type ImpactInputs } from "@/components/store";
import { Badge, Empty, NeedsData, PageHeader, Panel } from "@/components/ui";
import type { Analysis } from "@/lib/analytics/engine";
import { COST_MAX, DEFAULT_IMPACT, impactFindings, impactOf, PRICE_ONLY, priceLine, readInput, signed, type Figure, type FindingImpact, type ImpactAssumptions } from "@/lib/analytics/impact";
import { moneyExact, pct } from "@/lib/analytics/stats";
import { FINDING_TYPE_LABELS, type Level } from "@/lib/types";

/**
 * A number typed by the reader. Blank means "not set" where that is allowed; shares are typed in per cent.
 * A value out of range is never used in silence: the field says so, and leaving it shows the value in use again.
 */
function Field({ id, label, value, onChange, unit, percent = false, nullable = false, min = 0, max, step = "any" }: {
  id: string;
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  unit?: string;
  percent?: boolean;
  nullable?: boolean;
  min?: number;
  max: number;
  step?: string;
}) {
  const shown = (v: number | null) => (v === null ? "" : String(percent ? Math.round(v * 1000) / 10 : v));
  const [text, setText] = useState(shown(value));
  const [was, setWas] = useState(value);
  // a change made elsewhere (new data) shows here too
  if (was !== value) {
    setWas(value);
    if (Number(text) !== (value === null ? NaN : percent ? value * 100 : value)) setText(shown(value));
  }
  const read = readInput(text, { min, max, percent, nullable });
  const error = "error" in read ? read.error : "";
  return (
    <label htmlFor={id} className="block min-w-0 text-sm">
      <span className="font-medium text-navy">{label}</span>
      {unit && <span className="text-xs text-muted"> ({unit})</span>}
      <span className="mt-1 flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={text}
          placeholder={nullable ? "Not set" : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            const r = readInput(e.target.value, { min, max, percent, nullable });
            if ("value" in r) onChange(r.value);
          }}
          onBlur={() => error && setText(shown(value))}
          className={`h-9 w-full min-w-0 rounded-lg border bg-white px-2 text-sm tabular focus:border-brand ${error ? "border-[#912018]" : "border-line"}`}
        />
      </span>
      {error && (
        <span id={`${id}-error`} className="mt-1 block text-xs text-accent-strong [overflow-wrap:anywhere]">
          {error}. In use: {value === null ? "not set" : shown(value)}.
        </span>
      )}
    </label>
  );
}

function Assumptions({ value, onChange, symbol }: { value: ImpactAssumptions; onChange: (a: ImpactAssumptions) => void; symbol: string }) {
  const set = (patch: Partial<ImpactAssumptions>) => onChange({ ...value, ...patch });
  const money = symbol.trim() || "amount";
  // a reset rebuilds every field, so a value that was not used is cleared too
  const [generation, setGeneration] = useState(0);
  return (
    <Panel title="Assumptions" hint="Yours to set. Every result on this page uses them.">
      <div className="space-y-4">
        <div key={generation} className="space-y-4">
        <Field id="a-loss" label="Loss factor" unit="% of price" percent nullable max={100} value={value.loss} onChange={(loss) => set({ loss })} />
        <p className="-mt-2 text-xs text-muted">Share of the price lost on a unit that draws the excess complaint. Not set: no loss is computed.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field id="a-act" label="Cost of acting" unit={money} nullable max={COST_MAX} value={value.costAct} onChange={(costAct) => set({ costAct })} />
          <Field id="a-inv" label="Cost of investigating" unit={money} nullable max={COST_MAX} value={value.costInvestigate} onChange={(costInvestigate) => set({ costInvestigate })} />
          <Field id="a-minv" label="Months to investigate" unit="months" step="1" max={24} value={value.monthsInvestigate} onChange={(v) => v !== null && set({ monthsInvestigate: Math.round(v) })} />
          <Field id="a-mdef" label="Months deferred" unit="months" step="1" max={24} value={value.monthsDefer} onChange={(v) => v !== null && set({ monthsDefer: Math.round(v) })} />
          <Field id="a-switch" label="Switching cost" unit={money} nullable max={COST_MAX} value={value.switching} onChange={(switching) => set({ switching })} />
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-navy">Probability that the signal is real</legend>
          <div className="mt-1 grid grid-cols-3 gap-3">
            {(["high", "medium", "low"] as Level[]).map((level) => (
              <Field key={level} id={`a-p-${level}`} label={`${level[0].toUpperCase()}${level.slice(1)} confidence`} unit="%" percent max={100} value={value.probability[level]} onChange={(v) => v !== null && set({ probability: { ...value.probability, [level]: v } })} />
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-medium text-navy">Recovery, as in the scenarios</legend>
          <div className="mt-1 grid grid-cols-3 gap-3">
            <Field id="a-h" label="Horizon" unit="months" step="1" min={1} max={24} value={value.horizon} onChange={(v) => v !== null && v >= 1 && set({ horizon: Math.round(v) })} />
            <Field id="a-lag" label="Action lag" unit="months" step="1" max={12} value={value.actionLag} onChange={(v) => v !== null && set({ actionLag: Math.round(v) })} />
            <Field id="a-rec" label="Recovery" unit="% a month" percent max={100} value={value.recovery} onChange={(v) => v !== null && set({ recovery: v })} />
          </div>
        </fieldset>
        </div>
        <button
          type="button"
          className="text-sm font-semibold text-brand hover:underline"
          // keeps focus where it is on press, so a field's message closing cannot move the button from under the pointer
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            onChange(DEFAULT_IMPACT);
            setGeneration((g) => g + 1);
            e.currentTarget.focus();
          }}
        >
          Reset assumptions
        </button>
      </div>
    </Panel>
  );
}

function Amount({ figure }: { figure: Figure }) {
  if (figure.value === null)
    return (
      <span className="text-sm text-muted">
        <span className="font-semibold text-ink">Not shown.</span> Needs {figure.missing.join(", ")}.
      </span>
    );
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2">
      <span className={`tabular min-w-0 text-lg font-bold [overflow-wrap:anywhere] ${figure.value < 0 ? "text-accent-strong" : "text-navy"}`}>{signed(figure.value)}</span>
      {figure.assumed && <Badge className="bg-warn-soft text-warn">your assumption</Badge>}
    </span>
  );
}

function Part({ label, figure }: { label: string; figure: Figure }) {
  return (
    <li className="min-w-0 [overflow-wrap:anywhere]">
      <span className="font-semibold text-ink">{label}:</span> {figure.value === null ? <span>needs {figure.missing.join(", ")}</span> : signed(figure.value)}
      <span className="block text-muted">{figure.formula}</span>
    </li>
  );
}

function FindingBlock({ impact, horizon, typed, onType, noPurchases }: { impact: FindingImpact; horizon: number; typed: number | null; onType: (v: number | null) => void; noPurchases: boolean }) {
  const { finding: f, facts } = impact;
  return (
    <Panel
      title={f.title}
      hint={`${FINDING_TYPE_LABELS[f.type]} · ${f.priority} priority · ${f.confidence} confidence, so P = ${pct(impact.probability)}`}
      origin="computed"
      actions={
        <Link href={`/findings/view?id=${encodeURIComponent(f.id)}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-brand hover:bg-brand-soft">
          Open finding <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
    >
      <h3 className="text-sm font-semibold text-navy">Facts from the purchase records</h3>
      {facts.spendPerMonth === null ? (
        <div className="mt-1 space-y-2 text-sm">
          <p className="text-muted">{noPurchases ? "The files hold no purchase records." : "The purchase records hold no purchase of these products."} No amount can be computed from the files.</p>
          <div className="max-w-xs">
            <Field id={`spend-${f.id}`} label="Monthly spend on these products (your assumption)" nullable max={COST_MAX} value={typed} onChange={onType} unit="a month" />
          </div>
        </div>
      ) : (
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
          <li>
            Recent monthly spend: <strong className="tabular">{signed(facts.spendPerMonth)}</strong>, {Math.round(facts.quantityPerMonth ?? 0).toLocaleString("en-GB")} units a month
            {facts.unitPrice !== null && <> at {moneyExact(facts.unitPrice)} a unit</>} (average of {facts.recentMonths.length} months{f.type === "location_issue" ? `, ${f.locations[0]} only` : ""}).
          </li>
          {facts.price && <li>{priceLine(facts.price)}</li>}
          {facts.priceAbovePerMonth !== null && <li>Paid above the category&apos;s own price change: <strong className="tabular">{signed(facts.priceAbovePerMonth)}</strong> a month.</li>}
          {facts.alternative ? (
            <li>
              Alternative the finding vetted on feedback: {facts.alternative.name} at {moneyExact(facts.alternative.unitPrice)} a unit
              {facts.alternative.pricedOn === "all" ? " (over all its purchases; none in the recent months)" : " (recent months)"}
              {facts.alternative.negativeShare !== null ? `, ${pct(facts.alternative.negativeShare)} negative feedback on ${facts.alternative.feedbackCount} records` : ", no feedback on it"}.
            </li>
          ) : (
            <li className="text-muted">{facts.noAlternative}</li>
          )}
          {facts.unvetted.length > 0 && (
            <li>
              Other products of the same subcategory with purchases:{" "}
              {facts.unvetted.slice(0, 3).map((a) => `${a.name} at ${moneyExact(a.unitPrice)} a unit`).join("; ")}
              {facts.unvetted.length > 3 ? `; and ${facts.unvetted.length - 3} more` : ""}. <span className="text-muted">{PRICE_ONLY}.</span>
            </li>
          )}
        </ul>
      )}
      {impact.overlaps.length > 0 && (
        <p className="mt-3 rounded-lg bg-canvas px-3 py-2 text-xs text-muted">
          {impact.overlaps.length === 1 ? "Another open finding concerns" : `${impact.overlaps.length} other open findings concern`} the same product. Their amounts overlap with these and must not be added to them.
        </p>
      )}
      {impact.noScenario && <p className="mt-3 text-xs text-muted">{impact.noScenario}</p>}

      <h3 className="mt-4 text-sm font-semibold text-navy">Decisions compared over {horizon} months</h3>
      <ul className="mt-1 divide-y divide-line">
        {impact.decisions.map((d) => (
          <li key={d.key} className="grid gap-x-5 gap-y-1.5 py-3 md:grid-cols-[11rem_12rem_minmax(0,1fr)]">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{d.name}</p>
              <p className="text-xs text-muted">{d.what}</p>
            </div>
            <div className="min-w-0">
              <Amount figure={d.net} />
              <p className="text-xs text-muted [overflow-wrap:anywhere]">net, {d.net.formula}</p>
            </div>
            <ul className="min-w-0 space-y-1.5 text-xs">
              {d.parts.map((p) => <Part key={p.label} {...p} />)}
              {d.leftInPlace && <Part label="Expected cost left in place" figure={d.leftInPlace} />}
              {d.payback && (
                <li className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-semibold text-ink">Months to pay back:</span> {d.payback.value === null ? <span>needs {d.payback.missing.join(", ")}</span> : `${d.payback.value.toFixed(1)} months`}
                  <span className="block text-muted">{d.payback.formula}</span>
                </li>
              )}
            </ul>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Impact({ analysis }: { analysis: Analysis }) {
  const { reviews, impact, setImpact } = useStore();
  const findings = impactFindings(analysis, reviews);
  const set = (patch: Partial<ImpactInputs>) => setImpact({ ...impact, ...patch });
  const noPurchases = analysis.transactions.length === 0;
  const { currency } = analysis;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Financial Impact"
        lead="What each decision on an open finding could be worth. Facts come only from purchase records; every other input is an assumption you set, shown beside the result. A scenario, not a promise of savings."
      />
      {noPurchases && (
        <p className="flex items-start gap-2 rounded-lg border border-[#ecd9ae] bg-warn-soft px-4 py-3 text-sm text-warn">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>No amount can be computed from the files: they hold no purchase records. You may type a monthly spend for a finding; every figure built on it is labelled &ldquo;your assumption&rdquo;.</span>
        </p>
      )}
      <ul className="space-y-1 text-sm text-muted">
        <li>
          The excess share of negative comments is treated as the share of the affected spend that is lost. Feedback is voluntary, so this is an upper bound. In the formulas, Σ is the sum of the monthly excess shares over the horizon.
        </li>
        <li>No total is given: findings on the same product would be counted twice. Dismissed findings and data quality issues are left out.</li>
        {currency.chosen && <li>Amounts carry the symbol you chose ({currency.symbol.trim()}) as a label only; nothing is converted.</li>}
        {currency.mode === "none" && !currency.chosen && <li>Amounts carry no symbol: the files do not say which currency they are in.</li>}
        {currency.mode === "mixed" && <li>The files use more than one currency; amounts carry no symbol and nothing is converted.</li>}
      </ul>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="xl:sticky xl:top-4 xl:order-2">
          <Assumptions value={impact.assumptions} onChange={(assumptions) => set({ assumptions })} symbol={currency.symbol} />
        </div>
        <div className="space-y-5 xl:order-1">
          {findings.length === 0 ? (
            <Panel>
              <Empty title="No open finding to assess">
                <p>Findings appear here when the loaded files cross a detector threshold and the finding is not dismissed.</p>
              </Empty>
            </Panel>
          ) : (
            findings.map((f) => (
              <FindingBlock
                key={f.id}
                impact={impactOf(f, analysis, impact.assumptions, impact.spend[f.id] ?? null, findings)}
                horizon={impact.assumptions.horizon}
                typed={impact.spend[f.id] ?? null}
                noPurchases={noPurchases}
                onType={(v) => {
                  const spend = { ...impact.spend };
                  if (v === null) delete spend[f.id];
                  else spend[f.id] = v;
                  set({ spend });
                }}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default function ImpactPage() {
  return <NeedsData>{(analysis) => <Impact analysis={analysis} />}</NeedsData>;
}
