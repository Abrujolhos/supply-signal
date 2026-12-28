"use client";

import { useState } from "react";
import { Heatmap, RankBars, SentimentTrend, TimeLine } from "@/components/charts";
import { FilterBar } from "@/components/filter-bar";
import { useStore } from "@/components/store";
import { CommentSecondOpinion } from "@/components/ai/panels";
import { Badge, Button, dateLabel, Empty, NeedsData, PageHeader, Panel, Table } from "@/components/ui";
import { byLocation, negativeShare, productMap, productSummaries, sentimentByMonth, sentimentCounts, topicCounts } from "@/lib/analytics/aggregate";
import type { Analysis } from "@/lib/analytics/engine";
import { pct, share } from "@/lib/analytics/stats";
import { CLASSIFIER_VERSION } from "@/lib/classify/classify";
import { TOPIC_LABELS, type Sentiment, type Topic } from "@/lib/types";

const SENTIMENT_TONE: Record<Sentiment, string> = {
  positive: "bg-brand-soft text-brand-strong",
  neutral: "bg-canvas text-muted ring-1 ring-line",
  negative: "bg-accent-soft text-accent-strong",
};

function Consumer({ analysis }: { analysis: Analysis }) {
  const { view, filters, setFilters } = useStore();
  const [topic, setTopic] = useState<Topic | "">("");
  const [sentiment, setSentiment] = useState<Sentiment | "">("negative");
  const [limit, setLimit] = useState(8);

  const products = productMap(analysis);
  const fb = view!.feedback;
  const counts = sentimentCounts(fb);
  const topics = topicCounts(fb);
  const mentioned = productSummaries(fb, view!.transactions, products).filter((p) => p.feedback > 0).sort((a, b) => b.feedback - a.feedback).slice(0, 10);
  const locations = byLocation(fb);
  const comments = fb
    .filter((f) => (!topic || f.topics.includes(topic)) && (!sentiment || f.sentiment === sentiment) && f.comment)
    .sort((a, b) => b.date.localeCompare(a.date));
  const topicLines = (["quality", "taste_texture", "availability", "price_value", "service"] as Topic[]).filter((t) => !topic || t === topic);
  const byMonth = analysis.months.map((month) => {
    const list = fb.filter((f) => f.date.startsWith(month));
    return { month, ...Object.fromEntries(topicLines.map((t) => [t, list.length ? Math.round(share(list.filter((f) => f.sentiment === "negative" && f.topics.includes(t)).length, list.length) * 1000) / 10 : null])) };
  });
  const heatTopics = (["quality", "taste_texture", "availability", "price_value", "service"] as Topic[]).map((t) => ({ id: t, label: TOPIC_LABELS[t] }));

  return (
    <div className="space-y-5">
      <PageHeader title="Consumer Intelligence" lead="What consumers report and when, and where if the files say. Click a month, topic or product to narrow everything below." />
      <p className="rounded-lg bg-brand-soft px-4 py-2 text-sm">
        Sentiment and topics are <strong>estimates from a transparent rule set</strong> ({CLASSIFIER_VERSION}) combined with the rating. They are not verified facts.
      </p>
      <FilterBar analysis={analysis} show={["period", "region", "location", "category", "supplier", "product"]} />

      <dl className="tabular flex flex-wrap gap-x-10 gap-y-2 px-1">
        {([["Records", fb.length.toLocaleString("en-GB")], ["Positive", pct(share(counts.positive, fb.length))], ["Neutral", pct(share(counts.neutral, fb.length))], ["Negative", pct(negativeShare(fb))]] as const).map(([k, v]) => (
          <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="text-xl font-semibold tracking-tight">{v}</dd></div>
        ))}
      </dl>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Sentiment distribution over time" hint="Records per month. Click a month to focus.">
          <SentimentTrend data={sentimentByMonth(fb, analysis.months)} onSelect={(m) => setFilters(filters.from === m && filters.to === m ? { from: "", to: "" } : { from: m, to: m })} />
        </Panel>
        <Panel title="Negative mentions by topic" hint="Negative records per theme. Click to filter the trend and comments.">
          <RankBars name="Negative records" color="#b42318" selected={topic || undefined} onSelect={(id) => setTopic(topic === id ? "" : (id as Topic))} data={topics.filter((t) => t.negative).map((t) => ({ id: t.topic, label: TOPIC_LABELS[t.topic], value: t.negative }))} />
        </Panel>
        <Panel title="Topic trend" hint="Share of each month's feedback that is negative on the theme.">
          <TimeLine data={byMonth} unit="% of records" format={(v) => `${v}%`} lines={topicLines.map((t) => ({ key: t, name: TOPIC_LABELS[t] }))} height={260} />
        </Panel>
        <Panel title="Most mentioned products" hint="Feedback records per product. Click to focus.">
          <RankBars name="Records" labelWidth={180} selected={filters.productId || undefined} onSelect={(id) => setFilters({ productId: filters.productId === id ? "" : id })} data={mentioned.map((p) => ({ id: p.id, label: p.name, value: p.feedback }))} />
        </Panel>
        {locations.length > 0 && (
          <>
        <Panel title="Location comparison" hint="Share of negative feedback per location. Click to focus.">
          <RankBars name="Negative share" format={(v) => pct(v)} selected={filters.location || undefined} onSelect={(id) => setFilters({ location: filters.location === id ? "" : id })} data={locations.map((l) => ({ id: l.location, label: l.location, value: l.negativeShare }))} />
        </Panel>
        <Panel title="Location × topic" hint="Share of each location's feedback that is negative on the theme.">
          <Heatmap
            caption="Negative share by location and topic"
            rows={locations.map((l) => ({ id: l.location, label: l.location }))}
            columns={heatTopics}
            value={(location, t) => {
              const list = fb.filter((f) => f.location === location);
              if (list.length < 5) return null;
              return { share: share(list.filter((f) => f.sentiment === "negative" && f.topics.includes(t as Topic)).length, list.length), n: list.length };
            }}
            onSelect={(location, t) => { setFilters({ location }); setTopic(t as Topic); }}
          />
        </Panel>
          </>
        )}
      </div>

      <Panel
        title="Representative comments"
        hint="Most recent first. Each one points to its source file and row."
        actions={
          <div className="flex flex-wrap gap-1">
            {(["", "negative", "neutral", "positive"] as const).map((s) => (
              <Button key={s || "all"} variant={sentiment === s ? "primary" : "secondary"} aria-pressed={sentiment === s} onClick={() => setSentiment(s)}>
                {s ? s[0].toUpperCase() + s.slice(1) : "All"}
              </Button>
            ))}
            {topic && <Button variant="ghost" onClick={() => setTopic("")}>Topic: {TOPIC_LABELS[topic]} ✕</Button>}
          </div>
        }
      >
        {comments.length ? (
          <>
            <Table caption="Representative comments" head={["Date", ...(locations.length ? ["Location"] : []), "Product", "Comment", "Estimate", "Source"]}>
              {comments.slice(0, limit).map((f) => (
                <tr key={`${f.source.file}-${f.source.row}`}>
                  <td className="whitespace-nowrap">{dateLabel(f.date)}</td>
                  {locations.length > 0 && <td className="whitespace-nowrap">{f.location}</td>}
                  <td>{products.get(f.match.targetId)?.name ?? <span className="text-muted">{f.productName || "Not linked"}</span>}</td>
                  <td className="min-w-64">{f.comment}</td>
                  <td><Badge className={SENTIMENT_TONE[f.sentiment]}>{f.sentiment}</Badge></td>
                  <td className="whitespace-nowrap text-xs text-muted">{f.source.file} · row {f.source.row}</td>
                </tr>
              ))}
            </Table>
            {comments.length > limit && <Button variant="ghost" className="mt-2" onClick={() => setLimit(limit + 20)}>Show more ({comments.length - limit} remaining)</Button>}
          </>
        ) : (
          <Empty title="No comments match this selection">Clear the topic or sentiment filter.</Empty>
        )}
      </Panel>

      <CommentSecondOpinion analysis={analysis} />
    </div>
  );
}

export default function ConsumerPage() {
  return <NeedsData>{(analysis) => <Consumer analysis={analysis} />}</NeedsData>;
}
