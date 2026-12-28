"use client";

import { DataGaps } from "@/components/data-gaps";
import { ArrowRight, CircleCheck, Download, Info, MessageCircleQuestion, MessageSquareText, Play, Scale, ShieldCheck, ShoppingCart, Star, ThumbsUp, TriangleAlert, Upload, Database, Zap, Calculator } from "lucide-react";
import { NewAnalysisButton } from "@/components/clear-button";
import { Kpi, type Delta } from "@/components/kpi";
import { FillSteps, revealStyle, useFillPhase, type FillPhase } from "@/components/live-fill";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RankBars, SentimentDonut, SentimentTrend } from "@/components/charts";
import { useStartDemo } from "@/components/guided-demo";
import { ExamplePicker } from "@/components/examples";
import { OverviewSummary } from "@/components/ai/panels";
import { useStore } from "@/components/store";
import { SignalFlow } from "@/components/signal-flow";
import { Button, LinkButton, Loading, monthLabel, PageHeader, Panel } from "@/components/ui";
import { byCategory, productMap, productSummaries, sentimentByMonth, sentimentCounts, spendBy, supplierSummaries } from "@/lib/analytics/aggregate";
import type { Analysis } from "@/lib/analytics/engine";
import { change, comparison, MIN_SAMPLE } from "@/lib/analytics/headline";
import { money, pct, moneyShort } from "@/lib/analytics/stats";
import { FINDING_TYPE_LABELS } from "@/lib/types";
import { BRAND } from "@/lib/branding";

const PRINCIPLES = [
  [MessageSquareText, "Turn consumer comments into procurement questions"],
  [Zap, "See first what is worth investigating"],
  [ShieldCheck, "Say what is missing instead of guessing"],
  [Calculator, "Numbers by code, meaning by AI, decisions by people"],
] as const;

// two-digit years read as days here ("Dec 25")
const shortMonth = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const fullMonth = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

function Welcome() {
  const { loadDemo, loading, error } = useStore();
  const startDemo = useStartDemo();
  return (
    <div className="cover enter relative pb-24 pt-2 sm:pt-6">
      <h1 className="max-w-[21ch] text-[2.25rem] font-semibold leading-[1.08] tracking-[-0.02em] sm:text-[3.25rem]">{BRAND.tagline}.</h1>
      <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-white/85">
        {BRAND.name} connects consumer feedback, the product catalogue, the supplier master and procurement records to show which products
        and suppliers are worth investigating first, and why.
      </p>
      <div className="mt-7 flex flex-wrap items-center gap-3">
        <LinkButton href="/data" variant="inverse">
          <Upload className="size-4" aria-hidden /> Upload your files
        </LinkButton>
        <Button variant="inverse-outline" onClick={() => void loadDemo()} disabled={Boolean(loading)}>
          <Database className="size-4" aria-hidden /> {loading || "Load demo dataset"}
        </Button>
        <Button variant="inverse-outline" onClick={startDemo} disabled={Boolean(loading)}>
          <Play className="size-4" aria-hidden /> Start guided demo
        </Button>
      </div>
      {error && <p role="alert" className="mt-4 w-fit rounded-lg bg-white px-3 py-2 text-sm font-medium text-accent-strong">{error}</p>}

      <div className="mt-8">
        <h2 className="mb-2 text-sm font-semibold text-white/85">Or try a small example, a few hundred rows each</h2>
        <ExamplePicker dark />
      </div>

      <div className="mt-10 border-t border-white/20 pt-8 sm:mt-12">
        <SignalFlow
          tone="dark"
          live
          sources={[
            { label: "Consumer feedback", note: "comments and ratings" },
            { label: "Product catalogue", note: "products and categories" },
            { label: "Supplier master", note: "who supplies what" },
            { label: "Procurement records", note: "volumes and prices" },
          ]}
          linked={[
            { label: "Linked record by record", note: "identifier first, method always shown" },
            { label: "Tested against thresholds", note: "by code, with no model involved" },
          ]}
          outcome={[{ label: "Decision", note: "validated by a person" }]}
        />
      </div>

      <ul className="relative z-10 mt-8 grid gap-4 border-t border-white/20 pt-6 sm:mt-10 sm:grid-cols-2 xl:grid-cols-4">
        {PRINCIPLES.map(([Icon, text]) => (
          <li key={text} className="flex items-start gap-3">
            <Icon className="size-6 shrink-0 text-brand-on-dark" aria-hidden />
            <span className="text-sm leading-relaxed text-white/90">{text}</span>
          </li>
        ))}
      </ul>
      <svg className="wave" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden focusable="false">
        <path d="M0 80 C 240 20 420 20 660 70 S 1120 120 1440 50 V120 H0 Z" fill="var(--color-brand)" opacity="0.28" />
        <path d="M0 110 C 300 60 560 70 820 100 S 1220 110 1440 84 V120 H0 Z" fill="var(--color-brand)" opacity="0.5" />
      </svg>
    </div>
  );
}

function Dashboard({ analysis, phase }: { analysis: Analysis; phase: FillPhase }) {
  const { complete, filters, setFilters, clearFilters, view, reviews } = useStore();
  const router = useRouter();
  const products = productMap(analysis);
  const fb = view!.feedback;
  const tx = view!.transactions;
  const findings = analysis.findings.filter((f) => reviews[f.id]?.status !== "dismissed");
  const category = filters.category;
  const issues = productSummaries(fb, tx, products)
    .filter((p) => p.negative > 0)
    .sort((a, b) => b.negative - a.negative)
    .slice(0, 6);
  const suppliers = supplierSummaries(fb, tx, analysis)
    .filter((s) => s.feedback >= 20)
    .sort((a, b) => b.negativeShare - a.negativeShare)
    .slice(0, 6);
  const spend = spendBy(tx, (t) => products.get(t.productMatch.targetId)?.category ?? "Unlinked");
  // the category charts keep every category visible so the selection can be changed
  const categories = byCategory(category ? analysis.feedback : fb, products);
  const trend = category ? analysis.feedback.filter((x) => products.get(x.match.targetId)?.category === category) : analysis.feedback;
  // any filter set anywhere must be visible here, or the numbers look wrong
  const selection = [
    category,
    filters.from && monthLabel(filters.from),
    filters.region,
    filters.location,
    analysis.suppliers.find((s) => s.id === filters.supplierId)?.name,
    products.get(filters.productId)?.name,
  ]
    .filter(Boolean)
    .join(" · ");
  const toggleCategory = (id: string) => setFilters({ category: category === id ? "" : id });

  const counts = sentimentCounts(fb);
  const latest = [...fb, ...tx].map((r) => r.date.slice(0, 7)).sort().at(-1) ?? "";
  const comments = comparison(fb, latest, MIN_SAMPLE);
  const purchases = comparison(tx, latest);
  const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  const ratingsOf = (rows: typeof fb) => rows.map((r) => r.rating).filter((r): r is number => r !== null);
  const positiveOf = (rows: typeof fb) => sentimentCounts(rows).positive / rows.length;
  const total = (rows: typeof tx) => rows.reduce((a, t) => a + t.amount, 0);
  // green or red only where the direction is clearly good or bad
  const delta = (text: string | null, judged = true): Delta | null => (text ? { text, up: text.startsWith("+"), good: judged ? text.startsWith("+") : null } : null);
  const ratings = ratingsOf(fb);
  const ratedNow = comments ? ratingsOf(comments.now) : [];
  const ratedBefore = comments ? ratingsOf(comments.before) : [];
  const currencies = [...new Set(analysis.transactions.map((t) => t.currency).filter(Boolean))];
  const mixed = currencies.length > 1;
  const hasText = analysis.feedback.some((f) => f.comment);
  const rated = analysis.feedback.some((f) => f.rating !== null);
  // a filter can empty a figure whose source was loaded: that is not the same as missing data
  const absent = (inFiles: boolean) => (inFiles ? "None in this selection" : "Not in your data");
  const span = (months: string[]) => `${shortMonth(months[0])} to ${shortMonth(months[2])}`;
  const versus = (c: { nowMonths: string[]; beforeMonths: string[] } | null) => (c ? `Change: ${span(c.nowMonths)} against ${span(c.beforeMonths)}` : "No change shown: the two 3-month periods cannot be compared");
  const counting = phase === "reveal";
  const reveal = (n: number) => revealStyle(phase, n);
  const INSIGHT = { high: [TriangleAlert, "bg-accent-soft text-accent-strong"], medium: [Info, "bg-warn-soft text-warn"], low: [CircleCheck, "bg-brand-soft text-brand"] } as const;

  return (
    <div className="enter space-y-5">
      <PageHeader
        title="Overview"
        lead={`What to investigate first, computed from the loaded records${analysis.months.length ? ` (${fullMonth(analysis.months[0])} to ${fullMonth(analysis.months.at(-1)!)})` : ""}.`}
        actions={<LinkButton href="/brief" variant="primary">Executive brief <ArrowRight className="size-4" aria-hidden /></LinkButton>}
      />

      {!complete && (
        <p className="rounded-lg border border-[#ecd9ae] bg-warn-soft px-4 py-3 text-sm text-warn">
          Findings need consumer feedback. <Link className="font-semibold underline" href="/data">Complete the import in the Data Room.</Link>
        </p>
      )}

      {analysis.derived.length > 0 && (
        <p className="rounded-lg border border-[#ecd9ae] bg-warn-soft px-4 py-3 text-sm text-warn">
          {analysis.derived.join(" and ")} not provided: read from the other records, so categories and links are limited.
        </p>
      )}

      <div style={reveal(0).style} className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-4 ${reveal(0).className}`}>
        <Kpi count={counting} icon={MessageSquareText} tone="blue" label={hasText ? "Consumer comments" : "Feedback records"} value={fb.length ? fb.length.toLocaleString("en-GB") : null} missing={absent(analysis.feedback.length > 0)} delta={comments && delta(change(comments.now.length, comments.before.length, "%"), false)} note={versus(comments)} />
        <Kpi count={counting} icon={ThumbsUp} tone="green" label={hasText ? "Positive comments" : "Positive feedback"} value={fb.length ? pct(counts.positive / fb.length) : null} missing={absent(analysis.feedback.length > 0)} delta={comments && delta(change(positiveOf(comments.now), positiveOf(comments.before), "pts"))} note={`Estimated by rules from ${hasText ? (rated ? "the words and ratings" : "the words") : "the ratings"}`} />
        <Kpi count={counting} icon={ShoppingCart} tone="violet" label="Procurement value" value={tx.length && !mixed ? moneyShort(total(tx)) : null} missing={mixed ? "Not comparable" : absent(analysis.transactions.length > 0)} delta={mixed ? null : purchases && delta(change(total(purchases.now), total(purchases.before), "%"), false)} note={mixed ? `The files use ${currencies.join(" and ")}; amounts are not added` : tx.length ? versus(purchases) : analysis.transactions.length ? "No purchase record matches the filters" : "No purchase records were loaded"} />
        <Kpi count={counting} icon={Star} tone="amber" label="Average rating" value={ratings.length ? average(ratings).toFixed(1) : null} missing={absent(rated)} delta={ratedNow.length >= MIN_SAMPLE && ratedBefore.length >= MIN_SAMPLE ? delta(change(average(ratedNow), average(ratedBefore), "points")) : null} note={ratings.length ? `From ${ratings.length.toLocaleString("en-GB")} rated records` : rated ? "No rating matches the filters" : "The files hold no ratings"} />
      </div>

      <div style={reveal(1).style} className={`grid gap-5 xl:grid-cols-2 ${reveal(1).className}`}>
        <Panel title="What people feel" hint="All feedback in the selection.">
          <SentimentDonut counts={counts} />
        </Panel>
        <Panel title="Top insights" hint="Ordered by priority score." actions={<LinkButton href="/findings" variant="ghost">All findings <ArrowRight className="size-4" aria-hidden /></LinkButton>}>
          <ul className="-my-2 divide-y divide-line">
            {findings.slice(0, 5).map((f) => {
              const [Icon, tint] = INSIGHT[f.priority];
              return (
                <li key={f.id}>
                  <Link href={`/findings/view?id=${encodeURIComponent(f.id)}`} className="flex items-center gap-3 rounded-lg px-1 py-2.5 hover:bg-brand-soft/60">
                    <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${tint}`}><Icon className="size-5" aria-hidden /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{f.title}</span>
                      <span className="block text-xs text-muted">{FINDING_TYPE_LABELS[f.type]} · {f.priority} priority · {f.confidence} confidence</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
          {!findings.length && <p className="text-sm text-muted">No findings yet.</p>}
        </Panel>
      </div>

      <div style={reveal(2).style} className={`grid gap-5 xl:grid-cols-3 ${reveal(2).className}`}>
        <Panel className="xl:col-span-2" title="Consumer sentiment trend" hint="Click a month to focus the charts on it. Sentiment is a rule-based estimate.">
          <SentimentTrend
            height={260}
            data={sentimentByMonth(trend, analysis.months)}
            selected={filters.from}
            onSelect={(m) => setFilters(filters.from === m ? { from: "", to: "" } : { from: m, to: m })}
          />
        </Panel>
        <Panel title="Quick actions">
          <div className="grid grid-cols-2 gap-3">
            <NewAnalysisButton className="flex flex-col items-center gap-2 rounded-xl border border-line bg-canvas px-2 py-4 text-center text-sm font-semibold text-brand-strong hover:border-brand hover:bg-brand-soft" />
            {([["/suppliers", "Compare suppliers", Scale], ["/brief", "Export report", Download], ["/ask", "Ask the data", MessageCircleQuestion]] as const).map(([href, label, Icon]) => (
              <Link key={href} href={href} className="flex flex-col items-center gap-2 rounded-xl border border-line bg-canvas px-2 py-4 text-center text-sm font-semibold text-brand-strong hover:border-brand hover:bg-brand-soft">
                <Icon className="size-5" aria-hidden /> {label}
              </Link>
            ))}
          </div>
        </Panel>
      </div>

      <div style={reveal(3).style} className={`empty:hidden ${reveal(3).className}`}>
        <OverviewSummary analysis={analysis} />
      </div>

      {findings.length === 0 && (
        <p className="rounded-lg border border-line bg-white px-4 py-3 text-sm">
          No pattern crossed the thresholds in these records. The charts below still show what the files contain. A product needs about 12 comments in the last three months and 12 before for a trend to be tested.
        </p>
      )}

      <div style={reveal(4).style} className={`empty:hidden ${reveal(4).className}`}>
        <DataGaps gaps={analysis.gaps} />
      </div>


      {Object.values(filters).some(Boolean) && (
        <p className="flex flex-wrap items-center gap-3 rounded-lg border border-brand-line bg-brand-soft px-4 py-1.5 text-sm">
          Charts filtered to <strong>{selection}</strong>
          <Button variant="ghost" onClick={clearFilters}>Clear selection</Button>
        </p>
      )}

      <div style={reveal(5).style} className={`grid gap-5 xl:grid-cols-2 ${reveal(5).className}`}>
        <Panel title="Feedback by category" hint="Records per category. Click to filter.">
          <RankBars
            name="Feedback records"
            labelWidth={140}
            selected={category}
            onSelect={toggleCategory}
            data={categories.filter((c) => c.category !== "Unlinked").map((c) => ({ id: c.category, label: c.category, value: c.total }))}
          />
        </Panel>
        <Panel title="Product-related issues" hint="Negative records per product. Click to investigate.">
          <RankBars
            name="Negative records"
            color="#b42318"
            labelWidth={170}
            onSelect={(id) => router.push(`/decisions?product=${id}`)}
            data={issues.map((p) => ({ id: p.id, label: p.name, value: p.negative }))}
          />
        </Panel>
        <Panel title="Supplier-related signals" hint="Negative share on linked products (20+ records). Not a supplier rating.">
          <RankBars
            name="Negative share"
            labelWidth={160}
            format={(v) => pct(v)}
            onSelect={(id) => router.push(`/decisions?supplier=${id}`)}
            data={suppliers.map((s) => ({ id: s.id, label: s.name, value: s.negativeShare }))}
          />
        </Panel>
        {spend.some((s) => s.spend > 0) && (
        <Panel title="Procurement spend distribution" hint={`Total in selection: ${money(spend.reduce((a, s) => a + s.spend, 0))}`}>
          <RankBars
            name="Spend"
            labelWidth={140}
            format={moneyShort}
            selected={category}
            onSelect={toggleCategory}
            data={spend.filter((s) => s.name !== "Unlinked").map((s) => ({ id: s.name, label: s.name, value: s.spend }))}
          />
        </Panel>
        )}
      </div>

      <section style={reveal(6).style} aria-label="From sources to findings" className={`rounded-xl border border-line bg-white px-3 py-4 shadow-panel sm:px-6 ${reveal(6).className}`}>
        <SignalFlow
          tone="light"
          sources={[
            { label: "Consumer feedback records", value: analysis.feedback.length.toLocaleString("en-GB") },
            { label: "Products analysed", value: String(products.size) },
            { label: "Suppliers mapped", value: String(new Set(analysis.products.map((p) => p.supplierMatch.targetId).filter(Boolean)).size), note: `of ${analysis.suppliers.length} in the master` },
            { label: "Procurement records", value: analysis.transactions.length ? analysis.transactions.length.toLocaleString("en-GB") : "Not given" },
          ]}
          linked={[
            { label: "Analysis coverage", value: pct(analysis.coverage.overall), note: analysis.transactions.length ? "linked feedback, spend, products" : "linked feedback, products" },
            { label: "Data quality score", value: `${analysis.quality.score}/100`, note: "formula in the Data Room" },
          ]}
          outcome={[
            { label: "Active findings", value: String(findings.length) },
            { label: "High-priority findings", value: String(findings.filter((f) => f.priority === "high").length) },
          ]}
        />
      </section>
    </div>
  );
}

export default function OverviewPage() {
  const { ready, analysis, loading } = useStore();
  const phase = useFillPhase();
  if (!ready) return <Loading label="Opening workspace" />;
  if (!analysis || loading) return <Welcome />;
  if (phase === "steps")
    return (
      <div className="enter space-y-5">
        <PageHeader title="Overview" lead="What to investigate first, computed from the loaded records." />
        <FillSteps analysis={analysis} />
      </div>
    );
  return <Dashboard analysis={analysis} phase={phase} />;
}
