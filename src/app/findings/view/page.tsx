"use client";

import { DataGaps } from "@/components/data-gaps";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { FindingAnalysis } from "@/components/ai/panels";
import { TimeLine } from "@/components/charts";
import { ProjectionPanel } from "@/components/projection";
import { useStore } from "@/components/store";
import { Button, ConfidenceBadge, dateLabel, Empty, Loading, NeedsData, Panel, PriorityBadge, REVIEW_LABEL, ReviewBadge, Table } from "@/components/ui";
import { productMap, sentimentByMonth, spendByMonth } from "@/lib/analytics/aggregate";
import type { Analysis } from "@/lib/analytics/engine";
import { money, pct, moneyExact } from "@/lib/analytics/stats";
import { FINDING_TYPE_LABELS, type Finding, type ReviewStatus } from "@/lib/types";

const PAGE = 15;

function List({ items }: { items: string[] }) {
  return (
    <ul className="max-w-[75ch] list-disc space-y-1.5 pl-5 marker:text-[#9ca3af]">
      {items.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  );
}

function Validation({ finding }: { finding: Finding }) {
  const { reviews, review } = useStore();
  const current = reviews[finding.id];
  const [note, setNote] = useState(current?.note ?? "");
  const status = current?.status ?? "open";
  return (
    <Panel title="Human validation" hint="Your decision is stored in this browser and appears in the brief and exports." actions={<ReviewBadge status={status} />}>
      <label className="block text-sm font-semibold" htmlFor="note">Notes</label>
      <textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-[#d1d5db] bg-white p-2 text-sm placeholder:text-muted hover:border-brand" placeholder="What was checked, by whom, what is still missing" />
      <div className="mt-2 flex flex-wrap gap-2">
        {(["confirmed", "investigating", "dismissed", "open"] as ReviewStatus[]).map((s) => (
          <Button key={s} variant={status === s ? "primary" : "secondary"} aria-pressed={status === s} onClick={() => review(finding.id, s, note)}>
            {{ confirmed: "Confirm finding", investigating: "Needs investigation", dismissed: "Dismiss", open: "Reset to not reviewed" }[s]}
          </Button>
        ))}
        <Button variant="ghost" onClick={() => review(finding.id, status, note)}>Save note</Button>
      </div>
      {current && <p className="mt-2 text-xs text-muted" role="status">Saved: {REVIEW_LABEL[current.status]} · {new Date(current.updatedAt).toLocaleString("en-GB")}</p>}
    </Panel>
  );
}

function Evidence({ finding, analysis }: { finding: Finding; analysis: Analysis }) {
  const sites = analysis.feedback.some((f) => f.location) || analysis.transactions.some((t) => t.location);
  const [tab, setTab] = useState<"feedback" | "transactions" | "products">(
    finding.evidence.feedbackRows.length ? "feedback" : finding.evidence.transactionRows.length ? "transactions" : "products",
  );
  const [page, setPage] = useState(0);
  const products = productMap(analysis);
  const rows = { feedback: finding.evidence.feedbackRows, transactions: finding.evidence.transactionRows, products: finding.evidence.productRows };
  const indexes = rows[tab];
  const slice = indexes.slice(page * PAGE, (page + 1) * PAGE);
  const pages = Math.ceil(indexes.length / PAGE);
  const supplier = new Map(analysis.suppliers.map((s) => [s.id, s.name]));
  const source = (s: { file: string; row: number }) => <td className="whitespace-nowrap text-xs text-muted">{s.file} · row {s.row}</td>;

  return (
    <Panel
      origin="computed"
      title="Underlying records"
      hint="The exact rows this finding was computed from."
      actions={
        <div className="flex flex-wrap gap-1">
          {(["feedback", "transactions", "products"] as const).filter((t) => t === "feedback" || rows[t].length > 0).map((t) => (
            <Button key={t} variant={tab === t ? "primary" : "secondary"} aria-pressed={tab === t} onClick={() => { setTab(t); setPage(0); }}>
              {{ feedback: "Feedback", transactions: "Purchases", products: "Catalogue" }[t]} ({rows[t].length})
            </Button>
          ))}
        </div>
      }
    >
      {!indexes.length && <Empty title="This finding does not rest on records of this kind" />}
      {indexes.length > 0 && tab === "feedback" && (
        <Table caption="Feedback evidence" head={["Date", ...(sites ? ["Location"] : []), "Comment", "Rating", "Link", "Source"]}>
          {slice.map((i) => {
            const f = analysis.feedback[i];
            return (
              <tr key={i}>
                <td className="whitespace-nowrap">{dateLabel(f.date)}</td>
                {sites && <td>{f.location}</td>}
                <td className="min-w-64">{f.comment}</td>
                <td className="tabular">{f.rating ?? "—"}</td>
                <td className="whitespace-nowrap text-xs">{f.match.method === "none" ? "Not linked" : `${f.match.method.replace("_", " ")} · ${f.match.confidence}`}</td>
                {source(f.source)}
              </tr>
            );
          })}
        </Table>
      )}
      {indexes.length > 0 && tab === "transactions" && (
        <Table caption="Purchase evidence" head={["Date", ...(sites ? ["Location"] : []), "Product", "Supplier on record", "Qty", "Unit price", "Amount", "Source"]}>
          {slice.map((i) => {
            const t = analysis.transactions[i];
            return (
              <tr key={i}>
                <td className="whitespace-nowrap">{dateLabel(t.date)}</td>
                {sites && <td>{t.location}</td>}
                <td>{products.get(t.productMatch.targetId)?.name ?? t.productName}</td>
                <td>{supplier.get(t.supplierMatch.targetId) ?? <span className="text-accent">{t.supplierId || "Missing"}</span>}</td>
                <td className="tabular">{t.quantity}</td>
                <td className="tabular">{moneyExact(t.unitPrice)}</td>
                <td className="tabular">{moneyExact(t.amount)}</td>
                {source(t.source)}
              </tr>
            );
          })}
        </Table>
      )}
      {indexes.length > 0 && tab === "products" && (
        <Table caption="Catalogue evidence" head={["Product ID", "Name", "Category", "Supplier", "List price", "Duplicate of", "Source"]}>
          {slice.map((i) => {
            const p = analysis.products[i];
            return (
              <tr key={i}>
                <td>{p.id}</td>
                <td>{p.name}</td>
                <td>{p.category}</td>
                <td>{supplier.get(p.supplierMatch.targetId) ?? <span className="text-accent">{p.supplierId || "Missing"}</span>}</td>
                <td className="tabular">{p.listPrice === null ? "—" : moneyExact(p.listPrice)}</td>
                <td>{p.duplicateOf || "—"}</td>
                {source(p.source)}
              </tr>
            );
          })}
        </Table>
      )}
      {pages > 1 && (
        <div className="mt-3 flex items-center gap-3 text-sm">
          <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="tabular text-muted">Page {page + 1} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
    </Panel>
  );
}

function Detail({ analysis }: { analysis: Analysis }) {
  const id = useSearchParams().get("id");
  const finding = analysis.findings.find((f) => f.id === id);
  if (!finding)
    return (
      <Empty title="Finding not found">
        It may belong to a different dataset. <Link className="font-semibold text-brand underline" href="/findings">See all findings</Link>.
      </Empty>
    );
  const products = productMap(analysis);
  const supplierName = new Map(analysis.suppliers.map((s) => [s.id, s.name]));
  const inScope = new Set(finding.productIds);
  const singleLocation = finding.type === "location_issue" ? finding.locations[0] : "";
  const fb = analysis.feedback.filter((f) => inScope.has(f.match.targetId) && (!singleLocation || f.location === singleLocation));
  const tx = analysis.transactions.filter((t) => inScope.has(t.productMatch.targetId) && (!singleLocation || t.location === singleLocation));

  const related = analysis.findings.filter(
    (f) =>
      f.id !== finding.id &&
      f.type !== "data_quality" &&
      finding.type !== "data_quality" &&
      (f.productIds.some((p) => finding.productIds.includes(p)) || (f.type === "supplier_signal" && f.supplierIds.some((x) => finding.supplierIds.includes(x)))),
  );
  return (
    <div key={finding.id} className="space-y-5">
      <header>
        <Link href="/findings" className="no-print inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> All findings
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <PriorityBadge level={finding.priority} />
          <ConfidenceBadge level={finding.confidence} />
          <span className="text-sm text-muted">{FINDING_TYPE_LABELS[finding.type]} · priority score {finding.priorityScore}/100</span>
        </div>
        <h1 className="mt-2 text-[1.75rem] font-semibold tracking-[-0.015em]">{finding.title}</h1>
        <p className="mt-1 max-w-3xl text-lg text-muted">{finding.description}</p>
        <dl className="mt-5 grid gap-x-8 gap-y-3 border-y border-line py-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Products", finding.productIds.map((p) => products.get(p)?.name).filter(Boolean).join(", ") || "Not product specific"],
            ["Suppliers", finding.supplierIds.map((s) => supplierName.get(s)).join(", ") || "None linked"],
            ["Locations", finding.locations.join(", ") || (analysis.feedback.some((f) => f.location) || analysis.transactions.some((t) => t.location) ? "Not location specific" : "Not in the data")],
            ["Evidence period", finding.period.from ? `${dateLabel(finding.period.from)} to ${dateLabel(finding.period.to)}` : "—"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="font-semibold">{k}</dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel origin="computed" title="1. Verified facts" hint="Counted from the records. Sentiment labels are rule-based estimates.">
          <List items={finding.facts} />
        </Panel>
        <Panel origin="computed" title="2. Statistical observations" hint="Computed comparisons. Correlation is not causation.">
          {finding.observations.length ? <List items={finding.observations} /> : <p className="text-muted">No statistical comparison applies to this finding.</p>}
        </Panel>
        <Panel origin="rules" title="3. Interpretation" hint="Generated from templates over the computed facts. Requires validation.">
          <p>{finding.interpretation}</p>
          <h3 className="mb-1 mt-4 font-semibold">Potential business implications</h3>
          <List items={finding.implications} />
        </Panel>
        <Panel origin="rules" title="4. Suggested next steps" hint="Options for a person to decide on, not automatic decisions.">
          <List items={finding.actions} />
        </Panel>
        <Panel title="Data limitations" hint="What this finding cannot tell you.">
          <List items={finding.limitations} />
        </Panel>
        <Panel title={`Confidence: ${finding.confidence}`} hint="Each factor behind the level.">
          <List items={finding.confidenceFactors} />
        </Panel>
      </div>

      {finding.productIds.length > 0 && finding.type !== "data_quality" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Negative feedback share" hint={singleLocation || "All records"}>
            <TimeLine data={sentimentByMonth(fb, analysis.months).map((s) => ({ month: s.month, v: s.total ? s.negativeShare : null }))} unit="% negative" format={(v) => `${v}%`} lines={[{ key: "v", name: "Negative share", color: "#b42318" }]} />
          </Panel>
          {finding.type === "price_value" ? (
            <Panel title="Average purchase price" hint="Weighted by quantity.">
              <TimeLine data={spendByMonth(tx, analysis.months)} unit="price per unit" format={moneyExact} lines={[{ key: "unitPrice", name: "Unit price" }]} />
            </Panel>
          ) : tx.length > 0 && (
            <Panel title="Units purchased" hint={`Spend in scope: ${money(finding.exposureSpend)}`}>
              <TimeLine data={spendByMonth(tx, analysis.months)} unit="units" format={(v) => Math.round(v).toLocaleString("en-GB")} lines={[{ key: "quantity", name: "Units" }]} />
            </Panel>
          )}
        </div>
      )}

      <DataGaps gaps={analysis.gaps} />

      <ProjectionPanel key={`${finding.id}-projection`} finding={finding} analysis={analysis} />

      {related.length > 0 && (
        <Panel title="Related findings" hint="Same product or supplier. Read them together: they may describe one situation.">
          <ul className="space-y-1 text-sm">
            {related.map((f) => (
              <li key={f.id}>
                <Link className="font-semibold text-brand hover:underline" href={`/findings/view?id=${encodeURIComponent(f.id)}`}>{f.title}</Link>
                <span className="text-muted"> · {FINDING_TYPE_LABELS[f.type]}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {finding.alternatives && (
        <Panel title="Potential alternatives" hint="Same subcategory with clearly better feedback. Specification, allergens and contracts were not compared.">
          {finding.alternatives.length ? (
            <Table caption="Alternative products" head={["Product", "Supplier", "Negative share", "Average rating", "Average unit price", "Feedback records"]}>
              {finding.alternatives.map((a) => (
                <tr key={a.productId}>
                  <td>{a.name}</td>
                  <td>{supplierName.get(a.supplierId) ?? "—"}</td>
                  <td className="tabular">{pct(a.negativeShare)}</td>
                  <td className="tabular">{a.avgRating?.toFixed(1) ?? "—"}</td>
                  <td className="tabular">{a.avgUnitPrice === null ? "—" : moneyExact(a.avgUnitPrice)}</td>
                  <td className="tabular">{a.feedbackCount}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <p className="text-muted">No catalogue product in the same subcategory has enough feedback and a clearly better result.</p>
          )}
        </Panel>
      )}

      <FindingAnalysis key={`${finding.id}-ai`} finding={finding} analysis={analysis} />

      <Validation key={finding.id} finding={finding} />
      <Evidence key={`${finding.id}-evidence`} finding={finding} analysis={analysis} />
    </div>
  );
}

export default function FindingViewPage() {
  return (
    <Suspense fallback={<Loading label="Opening finding" />}>
      <NeedsData>{(analysis) => <Detail analysis={analysis} />}</NeedsData>
    </Suspense>
  );
}
