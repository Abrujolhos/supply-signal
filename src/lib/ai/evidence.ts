/** Builds the compact packets a model is allowed to see. Every number in them was computed by the engine. */
import { negativeShare, productSummaries, productMap, supplierSummaries } from "@/lib/analytics/aggregate";
import type { Analysis } from "@/lib/analytics/engine";
import { project } from "@/lib/analytics/forecast";
import { money, pct } from "@/lib/analytics/stats";
import { FINDING_TYPE_LABELS, TOPIC_LABELS, type Finding, type LinkedFeedback } from "@/lib/types";

const clip = (s: string, max = 300) => (s.length > max ? `${s.slice(0, max)}…` : s);
const comment = (f: LinkedFeedback) => ({ month: f.date.slice(0, 7), site: f.location, sentiment_by_rules: f.sentiment, text: clip(f.comment) });

/** Named so that a model cannot take what is unknown for zero. */
const notProvided = (analysis: Analysis) => analysis.gaps.map((g) => `${g.missing}: ${g.effect}`);

export function findingPacket(finding: Finding, analysis: Analysis) {
  const rows = finding.evidence.feedbackRows.map((i) => analysis.feedback[i]).filter((f) => f?.comment);
  const negative = rows.filter((f) => f.sentiment === "negative");
  const p = project(finding, analysis);
  const end = p ? p.future.length - 1 : 0;
  return {
    finding_id: finding.id,
    type: FINDING_TYPE_LABELS[finding.type],
    title: finding.title,
    priority: finding.priority,
    evidence_strength: finding.confidence,
    period: finding.period,
    verified_facts: finding.facts,
    statistical_observations: finding.observations,
    limitations: finding.limitations,
    data_not_provided: notProvided(analysis),
    rule_based_reading: finding.interpretation,
    rule_based_actions: finding.actions,
    // computed scenarios, so the model can talk about timing without doing arithmetic
    scenarios: p && {
      note: "Scenario from the recent trend and fixed assumptions, not a prediction.",
      measure: p.measure,
      rate_today: pct(p.current),
      months_ahead: p.future.length,
      "if nothing is done": { rate_at_end: pct(p.rate.nothing[end]), expected_complaints: p.complaints.nothing },
      "if we act now": { rate_at_end: pct(p.rate.early[end]), expected_complaints: p.complaints.early },
      "if we act late": { rate_at_end: pct(p.rate.late[end]), expected_complaints: p.complaints.late },
    },
    sample_comments: [...negative.slice(-10), ...rows.filter((f) => f.sentiment !== "negative").slice(-4)].map(comment),
  };
}

export function overviewPacket(analysis: Analysis, findings: Finding[] = analysis.findings) {
  const products = productMap(analysis);
  const bought = analysis.transactions.length > 0;
  return {
    data_not_provided: notProvided(analysis),
    totals: {
      feedback_comments: analysis.feedback.length,
      ...(bought && { "purchase lines": analysis.transactions.length }),
      products: products.size,
      negative_share_all_feedback: pct(negativeShare(analysis.feedback)),
      "data quality score out of 100": analysis.quality.score,
    },
    findings: findings.map((f) => ({
      finding_id: f.id,
      title: f.title,
      type: FINDING_TYPE_LABELS[f.type],
      priority: f.priority,
      evidence_strength: f.confidence,
      facts: f.facts.slice(0, 4),
      observations: f.observations.slice(0, 2),
    })),
    products_with_most_negative_feedback: productSummaries(analysis.feedback, analysis.transactions, products)
      .filter((p) => p.feedback >= 5)
      .sort((a, b) => b.negativeShare - a.negativeShare)
      .slice(0, 10)
      .map((p) => ({ name: p.name, category: p.category, comments: p.feedback, negative: pct(p.negativeShare), ...(bought && { spend_billed: money(p.spend) }) })),
    // ordered by spend where there is any, otherwise by what consumers say
    [bought ? "suppliers_by_spend" : "suppliers"]: supplierSummaries(analysis.feedback, analysis.transactions, analysis)
      .sort((a, b) => (bought ? b.spend - a.spend : b.negativeShare - a.negativeShare))
      .slice(0, 8)
      .map((s) => ({ name: s.name, ...(bought && { spend_billed: money(s.spend) }), comments: s.feedback, negative: pct(s.negativeShare) })),
  };
}

/** Comments the rules could not judge: no sentiment words, or no topic recognised. */
export function ambiguousComments(analysis: Analysis, limit = 15) {
  return analysis.feedback
    .filter((f) => f.comment && (f.sentimentBasis !== "text" && f.sentimentBasis !== "text+rating" || f.topics.every((t) => t === "other")))
    .slice(-limit)
    .map((f, i) => ({ i, text: clip(f.comment, 200), rating: f.rating, sentiment_by_rules: f.sentiment, topics_by_rules: f.topics.map((t) => TOPIC_LABELS[t]) }));
}

/** Offered on the Ask page; the second one names the product of the first finding about one. */
export function suggestions(analysis: Analysis) {
  const products = productMap(analysis);
  const commented = new Set(analysis.feedback.map((f) => f.match.targetId));
  const product = analysis.findings.filter((f) => f.type !== "data_quality").flatMap((f) => f.productIds).filter((id) => commented.has(id)).map((id) => products.get(id)?.name).find(Boolean);
  return [
    ...(analysis.products.some((p) => p.supplierId) ? ["Which supplier should we talk to first, and why?"] : ["What should we look at first, and why?"]),
    product ? `What is driving the negative feedback on ${product}?` : "What are people complaining about most?",
    "Which findings have the weakest evidence?",
    ...(analysis.transactions.length && analysis.suppliers.length ? ["How much money would we save by switching supplier?"] : ["What can this data not tell us?"]),
  ];
}
