"use client";

import { useState } from "react";
import { TimeLine } from "@/components/charts";
import { RelationshipGraph } from "@/components/relationship-graph";
import { NeedsData, PageHeader, Panel, Select, Table } from "@/components/ui";
import { productMap, productSummaries, sentimentByMonth, spendByMonth } from "@/lib/analytics/aggregate";
import type { Analysis } from "@/lib/analytics/engine";
import { money, pct, share } from "@/lib/analytics/stats";
import type { Match, MatchMethod } from "@/lib/types";

const METHODS: Record<MatchMethod, [string, string]> = {
  exact_id: ["Exact identifier", "1.00"],
  normalised_id: ["Identifier after formatting clean-up", "0.97"],
  user_confirmed: ["Confirmed by you", "0.95"],
  exact_name: ["Exact name (no identifier)", "0.90"],
  none: ["Not linked", "—"],
};

function MatchingSummary({ analysis }: { analysis: Analysis }) {
  const sets: [string, Match[]][] = [
    ["Feedback → product", analysis.feedback.map((f) => f.match)],
    ["Purchase → product", analysis.transactions.map((t) => t.productMatch)],
    ["Purchase → supplier", analysis.transactions.map((t) => t.supplierMatch)],
    ["Product → supplier", analysis.products.map((p) => p.supplierMatch)],
  ].filter(([, list]) => list.length > 0) as [string, Match[]][];
  return (
    <Table caption="Records per matching method" head={["Method", "Confidence", ...sets.map(([name]) => name)]}>
      {(Object.keys(METHODS) as MatchMethod[]).map((method) => (
        <tr key={method}>
          <td>{METHODS[method][0]}</td>
          <td className="tabular">{METHODS[method][1]}</td>
          {sets.map(([name, list]) => {
            const n = list.filter((m) => m.method === method).length;
            return <td key={name} className="tabular">{n.toLocaleString("en-GB")} <span className="text-muted">({pct(share(n, list.length), 1)})</span></td>;
          })}
        </tr>
      ))}
    </Table>
  );
}

function CrossSource({ analysis }: { analysis: Analysis }) {
  const products = productMap(analysis);
  const flagged = analysis.findings.find((f) => f.type === "supplier_signal")?.supplierIds[0];
  const [supplierId, setSupplierId] = useState(flagged ?? analysis.suppliers[0]?.id ?? "");
  const [productId, setProductId] = useState("");
  const supplier = analysis.suppliers.find((s) => s.id === supplierId);
  const linked = new Map([...products].filter(([, p]) => p.supplierMatch.targetId === supplierId));
  const summaries = productSummaries(analysis.feedback, analysis.transactions, linked).sort((a, b) => b.spend - a.spend);
  const inScope = (id: string) => (productId ? id === productId : linked.has(id));
  const fb = analysis.feedback.filter((f) => inScope(f.match.targetId));
  const tx = analysis.transactions.filter((t) => inScope(t.productMatch.targetId));
  const sentiment = sentimentByMonth(fb, analysis.months);
  const spend = spendByMonth(tx, analysis.months);

  return (
    <div className="space-y-5">
      <PageHeader title="Cross-Source Links" lead={`Consumer feedback, products${analysis.transactions.length ? ", suppliers and purchases" : " and suppliers"}, joined record by record with a visible method and confidence.`} />

      <Panel
        title="Relationship view"
        hint={`${analysis.transactions.length ? "Ribbon width is purchase spend. " : ""}Red is the negative share of feedback. Select a product to focus the charts below.`}
        actions={
          <Select label="Supplier" all="Choose a supplier" value={supplierId} options={analysis.suppliers.map((s) => ({ value: s.id, label: s.name }))} onChange={(id) => { setSupplierId(id); setProductId(""); }} />
        }
      >
        {supplier ? <RelationshipGraph supplier={supplier} products={summaries} selected={productId} onSelect={setProductId} /> : <p className="text-muted">Choose a supplier.</p>}
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Negative feedback share" hint={productId ? products.get(productId)?.name : "All products linked to this supplier"}>
          <TimeLine data={sentiment.map((s) => ({ month: s.month, v: s.total ? s.negativeShare : null }))} unit="% negative" format={(v) => `${v}%`} lines={[{ key: "v", name: "Negative share", color: "#b42318" }]} />
        </Panel>
        {spend.some((s) => s.spend > 0) && (
        <Panel title="Purchase spend" hint={`Total ${money(spend.reduce((a, s) => a + s.spend, 0))}. Separate chart: different unit from feedback.`}>
          <TimeLine data={spend} unit="spend" format={money} lines={[{ key: "spend", name: "Spend" }]} />
        </Panel>
        )}
      </div>

      <Panel title="How records are matched" hint="Identifiers always come first. A weak name similarity is only ever a suggestion (Data Room), never an automatic link.">
        <MatchingSummary analysis={analysis} />
      </Panel>
    </div>
  );
}

export default function IntelligencePage() {
  return <NeedsData>{(analysis) => <CrossSource analysis={analysis} />}</NeedsData>;
}
