"use client";

import { ArrowRight, Building2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ShareArea } from "@/components/charts";
import { DataGaps } from "@/components/data-gaps";
import { useStore } from "@/components/store";
import { ConfidenceBadge, cx, dateLabel, Empty, LinkButton, Loading, NeedsData, PageHeader, Panel, PriorityBadge } from "@/components/ui";
import { productMap, sentimentByMonth, supplierSummaries, topicCounts } from "@/lib/analytics/aggregate";
import type { Analysis } from "@/lib/analytics/engine";
import { MIN_SAMPLE, rankByShare } from "@/lib/analytics/headline";
import { money, pct } from "@/lib/analytics/stats";
import { TOPIC_LABELS } from "@/lib/types";

function Metric({ label, value, missing = "Not in your data" }: { label: string; value: string | null; missing?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={value === null ? "text-sm text-muted" : "tabular text-lg font-bold text-navy"}>{value ?? missing}</dd>
    </div>
  );
}

function Suppliers({ analysis }: { analysis: Analysis }) {
  const router = useRouter();
  const { reviews } = useStore();
  const wanted = useSearchParams().get("id") ?? "";
  const all = rankByShare(supplierSummaries(analysis.feedback, analysis.transactions, analysis));
  const supplier = all.find((s) => s.id === wanted) ?? all[0];
  const header = <PageHeader title="Suppliers" lead="Each supplier named in your files, with what consumers say about the products linked to it. This is a signal to investigate, not a rating of the supplier." />;

  const heard = analysis.feedback.length > 0;
  const linked = [...productMap(analysis).values()].some((p) => p.supplierMatch.targetId);

  if (!supplier || !linked)
    return (
      <div className="space-y-5">
        {header}
        <Panel>
          <Empty title="Which supplier provides each product is not in your data">
            <p>Add a supplier list or a supplier column, and the comments are grouped by supplier.</p>
            <div className="mt-3"><LinkButton href="/data">Open Data Room</LinkButton></div>
          </Empty>
        </Panel>
        <DataGaps gaps={analysis.gaps} />
      </div>
    );

  const products = productMap(analysis);
  const own = [...products.values()].filter((p) => p.supplierMatch.targetId === supplier.id);
  const ids = new Set(own.map((p) => p.id));
  const fb = analysis.feedback.filter((f) => ids.has(f.match.targetId));
  const bought = analysis.transactions.some((t) => t.supplierMatch.targetId);
  const mixed = new Set(analysis.transactions.map((t) => t.currency).filter(Boolean)).size > 1;
  const attributed = heard && own.length > 0;
  const ratings = fb.map((f) => f.rating).filter((r): r is number => r !== null);
  const categories = [...new Set(own.map((p) => p.category).filter(Boolean))];
  const themes = topicCounts(fb).filter((t) => t.negative && t.topic !== "other").slice(0, 5);
  const findings = analysis.findings.filter((f) => f.supplierIds.includes(supplier.id) && reviews[f.id]?.status !== "dismissed");
  const recent = fb.filter((f) => f.sentiment === "negative" && f.comment).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);

  return (
    <div className="space-y-5">
      {header}
      <div className="grid gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <Panel title={`${all.length} suppliers`} hint={heard ? `Highest negative share first. Under ${MIN_SAMPLE} comments go last.` : "No consumer feedback was loaded."}>
          <ul className="-m-2 max-h-[40rem] space-y-1 overflow-y-auto">
            {all.map((s) => (
              <li key={s.id}>
                <button type="button" aria-pressed={s.id === supplier.id} onClick={() => router.replace(`/suppliers?id=${encodeURIComponent(s.id)}`, { scroll: false })} className={cx("w-full rounded-lg px-3 py-2 text-left", s.id === supplier.id ? "bg-brand-soft" : "hover:bg-canvas")}>
                  <span className="flex justify-between gap-2 text-sm font-semibold">
                    <span className="min-w-0 truncate">{s.name}</span>
                    <span className="tabular">{s.feedback ? pct(s.negativeShare) : "–"}</span>
                  </span>
                  <span className="mt-1.5 block h-1.5 rounded-full bg-canvas">
                    <span className="block h-full rounded-full bg-accent" style={{ width: pct(s.negativeShare) }} />
                  </span>
                  <span className="mt-1 block text-xs text-muted">{heard && `${s.feedback.toLocaleString("en-GB")} comments · `}{s.products} products{heard && s.feedback > 0 && s.feedback < MIN_SAMPLE && " · few comments"}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="min-w-0 space-y-5">
          <Panel>
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex size-16 items-center justify-center rounded-xl bg-navy text-white"><Building2 className="size-8" aria-hidden /></span>
              <div className="min-w-0 flex-1 basis-56">
                <h2 className="text-xl font-bold text-navy">{supplier.name}</h2>
                <p className="text-sm text-muted">{categories.slice(0, 3).join(", ") || "Category not in your data"}{supplier.country && ` · ${supplier.country}`}</p>
              </div>
              <LinkButton href={`/decisions?supplier=${encodeURIComponent(supplier.id)}`} variant="primary">Compare in Decision Workspace <ArrowRight className="size-4" aria-hidden /></LinkButton>
            </div>
          </Panel>
          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="Key metrics">
              <dl className="-my-2.5">
                <Metric label="Comments" value={attributed ? fb.length.toLocaleString("en-GB") : null} />
                <Metric label="Negative share" value={fb.length ? pct(supplier.negativeShare) : null} />
                <Metric label="Average rating" value={ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : null} />
                <Metric label="Products" value={String(own.length)} />
                <Metric label="Spend" value={bought && !mixed ? money(supplier.spend) : null} missing={mixed ? "Mixed currencies" : analysis.transactions.length ? "Purchases name no supplier" : "Not in your data"} />
              </dl>
            </Panel>
            <Panel title="Negative share by month" hint="Comments on this supplier's products.">
              <ShareArea name="Negative share" data={sentimentByMonth(fb, analysis.months).map((s) => ({ month: s.month, v: s.total ? s.negativeShare : null }))} />
            </Panel>
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="What the complaints are about" hint="Negative comments by theme, estimated by rules.">
              {themes.length ? (
                <ul className="space-y-2.5">
                  {themes.map((t) => (
                    <li key={t.topic}>
                      <span className="flex justify-between text-sm"><span>{TOPIC_LABELS[t.topic]}</span><span className="tabular font-semibold">{t.negative}</span></span>
                      <span className="mt-1 block h-1.5 rounded-full bg-canvas"><span className="block h-full rounded-full bg-brand" style={{ width: pct(t.negative / themes[0].negative) }} /></span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">{heard ? "No theme was recognised in the negative comments." : "No consumer feedback was loaded."}</p>
              )}
            </Panel>
            <Panel title="Open findings">
              {findings.length ? (
                <ul className="-my-2 divide-y divide-line">
                  {findings.map((f) => (
                    <li key={f.id} className="py-2.5">
                      <Link className="text-sm font-semibold text-brand hover:underline" href={`/findings/view?id=${encodeURIComponent(f.id)}`}>{f.title}</Link>
                      <span className="mt-1 flex flex-wrap gap-2"><PriorityBadge level={f.priority} /><ConfidenceBadge level={f.confidence} /></span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">No open finding names this supplier.</p>
              )}
            </Panel>
          </div>
          <Panel title="Latest negative comments">
            {recent.length ? (
              <ul className="-my-2 divide-y divide-line">
                {recent.map((f) => (
                  <li key={f.id} className="py-2.5 text-sm">
                    <p className="max-w-[80ch]">{f.comment}</p>
                    <p className="mt-1 text-xs text-muted">{dateLabel(f.date)} · {f.productName}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">{heard ? "No negative comment with text." : "No consumer feedback was loaded."}</p>
            )}
          </Panel>
        </div>
      </div>
      <DataGaps gaps={analysis.gaps} />
    </div>
  );
}

export default function SuppliersPage() {
  return (
    <Suspense fallback={<Loading label="Opening suppliers" />}>
      <NeedsData>{(analysis) => <Suppliers analysis={analysis} />}</NeedsData>
    </Suspense>
  );
}
