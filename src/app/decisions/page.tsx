"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { RankBars, TimeLine } from "@/components/charts";
import { FilterBar } from "@/components/filter-bar";
import { FindingList } from "@/components/finding-list";
import { useStore } from "@/components/store";
import { Empty, Loading, NeedsData, PageHeader, Panel, Select, Table } from "@/components/ui";
import { productMap, productSummaries, sentimentByMonth, spendByMonth, supplierSummaries } from "@/lib/analytics/aggregate";
import type { Analysis } from "@/lib/analytics/engine";
import { filterFindings } from "@/lib/analytics/filter-findings";
import { money, pct, moneyExact, moneyShort } from "@/lib/analytics/stats";

function Compare({ analysis }: { analysis: Analysis }) {
  const { view } = useStore();
  const products = productMap(analysis);
  const flagged = [...new Set(analysis.findings.filter((f) => f.type !== "data_quality").flatMap((f) => f.productIds))];
  const [picked, setPicked] = useState<string[]>(() => flagged.slice(0, 2));
  const ids = picked.filter((id) => products.has(id));
  const all = productSummaries(view!.feedback, view!.transactions, products);
  const bought = view!.transactions.length > 0;
  const options = [...products.values()].map((p) => ({ value: p.id, label: p.name })).sort((a, b) => a.label.localeCompare(b.label));
  const series = (fn: (id: string) => (number | null)[]) =>
    analysis.months.map((month, i) => ({ month, ...Object.fromEntries(ids.map((id) => [id, fn(id)[i]])) }));
  const negative = new Map(ids.map((id) => [id, sentimentByMonth(view!.feedback.filter((f) => f.match.targetId === id), analysis.months).map((s) => (s.total ? s.negativeShare : null))]));
  const price = new Map(ids.map((id) => [id, spendByMonth(view!.transactions.filter((t) => t.productMatch.targetId === id), analysis.months).map((s) => s.unitPrice)]));
  const lines = ids.map((id) => ({ key: id, name: products.get(id)!.name }));
  const supplier = new Map(analysis.suppliers.map((s) => [s.id, s.name]));

  return (
    <Panel title="Compare products" hint="Up to four. Figures follow the filters above.">
      <div className="no-print mb-4 flex flex-wrap gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Select key={i} label={`Product ${i + 1}`} all="None" value={picked[i] ?? ""} options={options.filter((o) => o.value === picked[i] || !picked.includes(o.value))} onChange={(v) => setPicked((p) => { const next = [0, 1, 2, 3].map((k) => (k === i ? v : p[k] ?? "")); return next; })} />
        ))}
      </div>
      {!ids.length ? (
        <Empty title="Choose at least one product" />
      ) : (
        <>
          <Table caption="Product comparison" head={["Product", "Supplier", "Feedback", "Negative share", "Rating", ...(bought ? ["Units", "Spend", "Unit price"] : [])]}>
            {ids.map((id) => {
              const p = all.find((x) => x.id === id)!;
              return (
                <tr key={id}>
                  <td className="font-semibold">{p.name}</td>
                  <td>{supplier.get(p.supplierId) ?? "—"}</td>
                  <td className="tabular">{p.feedback}</td>
                  <td className="tabular">{p.feedback ? pct(p.negativeShare) : "—"}</td>
                  <td className="tabular">{p.avgRating?.toFixed(1) ?? "—"}</td>
                  {bought && (
                    <>
                      <td className="tabular">{p.quantity.toLocaleString("en-GB")}</td>
                      <td className="tabular">{money(p.spend)}</td>
                      <td className="tabular">{p.avgUnitPrice === null ? "—" : moneyExact(p.avgUnitPrice)}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </Table>
          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <div>
              <h3 className="mb-2 font-semibold">Negative feedback share</h3>
              <TimeLine data={series((id) => negative.get(id)!)} unit="% negative" format={(v) => `${v}%`} lines={lines} />
            </div>
            {bought && (
            <div>
              <h3 className="mb-2 font-semibold">Price variation</h3>
              <TimeLine data={series((id) => price.get(id)!)} unit="price per unit" format={moneyExact} lines={lines} />
            </div>
            )}
          </div>
        </>
      )}
    </Panel>
  );
}

function Decisions({ analysis }: { analysis: Analysis }) {
  const { view, filters, setFilters, reviews } = useStore();
  const query = useSearchParams();
  const product = query.get("product");
  const supplierParam = query.get("supplier");
  const [priority, setPriority] = useState("");

  useEffect(() => {
    if (product || supplierParam) setFilters({ productId: product ?? "", supplierId: supplierParam ?? "", category: "" });
    // apply the link's selection once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, supplierParam]);

  const suppliers = supplierSummaries(view!.feedback, view!.transactions, analysis).filter((s) => s.spend > 0 || s.feedback > 0);
  const exposure = [...analysis.findings]
    .filter((f) => f.exposureSpend > 0 && f.type !== "data_quality" && reviews[f.id]?.status !== "dismissed")
    .filter((f) => filterFindings(analysis, filters).includes(f));
  const exposedProducts = productSummaries(view!.feedback, view!.transactions, productMap(analysis)).filter((p) => exposure.some((f) => f.productIds.includes(p.id)));
  const list = filterFindings(analysis, filters, { priority }, reviews);
  const bought = view!.transactions.length > 0;

  return (
    <div className="space-y-5">
      <PageHeader title="Decision Workspace" lead="Narrow by supplier, product, category, place or period, then decide what to investigate. Recommendations are options." />
      <FilterBar analysis={analysis} show={["period", "region", "location", "category", "supplier", "product"]} />

      {bought && (
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Spend exposure" hint="Spend in the selection on products that carry an open signal. This is exposure, not a loss or a saving.">
          <RankBars name="Spend" labelWidth={180} format={moneyShort} selected={filters.productId || undefined} onSelect={(id) => setFilters({ productId: filters.productId === id ? "" : id })} data={exposedProducts.sort((a, b) => b.spend - a.spend).slice(0, 10).map((p) => ({ id: p.id, label: p.name, value: Math.round(p.spend) }))} />
        </Panel>
        <Panel title="Supplier comparison" hint="Purchase spend per supplier. Click to investigate. Feedback alone is not a supplier rating.">
          <RankBars name="Spend" labelWidth={160} format={moneyShort} selected={filters.supplierId || undefined} onSelect={(id) => setFilters({ supplierId: filters.supplierId === id ? "" : id, productId: "" })} data={[...suppliers].sort((a, b) => b.spend - a.spend).slice(0, 10).map((s) => ({ id: s.id, label: s.name, value: Math.round(s.spend) }))} />
        </Panel>
      </div>
      )}

      <Panel title="Supplier-related signals" hint={bought ? "Feedback on catalogue-linked products next to spend recorded against the supplier." : "Feedback on catalogue-linked products."}>
        <Table caption="Supplier comparison" head={["Supplier", "Catalogue products", ...(bought ? ["Spend billed"] : []), "Feedback", "Negative share", "Open findings"]}>
          {[...suppliers]
            .filter((s) => !filters.supplierId || s.id === filters.supplierId)
            .sort((a, b) => b.negativeShare - a.negativeShare)
            .slice(0, 12)
            .map((s) => (
              <tr key={s.id}>
                <td><button type="button" className="font-semibold text-brand hover:underline" onClick={() => setFilters({ supplierId: s.id, productId: "" })}>{s.name}</button></td>
                <td className="tabular">{s.products}</td>
                {bought && <td className="tabular">{money(s.spend)}</td>}
                <td className="tabular">{s.feedback}</td>
                <td className="tabular">{s.feedback ? pct(s.negativeShare) : "—"}</td>
                <td className="tabular">{analysis.findings.filter((f) => f.supplierIds.includes(s.id) && reviews[f.id]?.status !== "dismissed").length}</td>
              </tr>
            ))}
        </Table>
      </Panel>

      <Compare analysis={analysis} />

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-[1.0625rem] font-semibold">Findings in this selection ({list.length})</h2>
          <Select label="Priority" value={priority} onChange={setPriority} options={[{ value: "high", label: "High" }, { value: "medium", label: "Medium" }, { value: "low", label: "Low" }]} />
        </div>
        <FindingList findings={list} analysis={analysis} />
      </section>
    </div>
  );
}

export default function DecisionsPage() {
  return (
    <Suspense fallback={<Loading label="Opening workspace" />}>
      <NeedsData>{(analysis) => <Decisions analysis={analysis} />}</NeedsData>
    </Suspense>
  );
}
