"use client";

import { hasCloud, useAiStatus } from "@/components/ai/client";
import { useStore } from "@/components/store";
import type { CommentReview, Interpretation, BriefNarrative } from "@/lib/ai/contracts";
import { ambiguousComments, findingPacket, overviewPacket } from "@/lib/ai/evidence";
import type { Analysis } from "@/lib/analytics/engine";
import type { Finding } from "@/lib/types";
import { Table } from "../ui";
import { AiPanel, Bullets } from "./ai-result";

/** What the model supposes and expects, set apart from what the data says. */
export function OwnThinking({ hypotheses, assumptions, outlook }: { hypotheses?: string[]; assumptions?: string[]; outlook?: string }) {
  if (!hypotheses?.length && !assumptions?.length && !outlook) return null;
  return (
    <div className="mt-4 border-l-4 border-brand pl-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">The model&apos;s own reasoning, not taken from your data</p>
      <Bullets title="Hypotheses to verify" items={hypotheses ?? []} />
      <Bullets title="Assumptions" items={assumptions ?? []} />
      {outlook && <p className="mt-2 max-w-[72ch]"><strong>Outlook:</strong> {outlook}</p>}
    </div>
  );
}

export function FindingAnalysis({ finding, analysis }: { finding: Finding; analysis: Analysis }) {
  return (
    <AiPanel<Interpretation> task="interpret" title="AI analysis" hint="Interpretation and suggestions only. Facts and numbers above come from the engine." cta="Analyse with AI" packet={() => findingPacket(finding, analysis)}>
      {(d) => (
        <>
          <p className="max-w-[72ch]">{d.summary}</p>
          <Bullets title="Suggested actions" items={d.actions} />
          <Bullets title="Questions for the supplier" items={d.questions_for_supplier} />
          <OwnThinking hypotheses={d.hypotheses} assumptions={d.assumptions} outlook={d.outlook} />
        </>
      )}
    </AiPanel>
  );
}

export function CommentSecondOpinion({ analysis }: { analysis: Analysis }) {
  const comments = ambiguousComments(analysis);
  if (!comments.length) return null;
  return (
    <AiPanel<CommentReview>
      task="review_comments"
      title="Second opinion on unclear comments"
      hint={`${comments.length} comments where the word rules found no clear sentiment or topic. The model's reading does not change any number.`}
      cta="Ask AI to read them"
      packet={() => comments}
    >
      {(d) =>
        d.items.length === 0 ? (
          <p className="text-muted">No model reading is available.</p>
        ) : (
          <Table caption="Model reading of unclear comments" head={["Comment", "Rules", "Model", "Topic", "Why"]}>
            {d.items.map((x) => {
              const c = comments[x.i];
              return (
                <tr key={x.i}>
                  <td className="min-w-56">{c.text}</td>
                  <td>{c.sentiment_by_rules}</td>
                  <td className={x.sentiment === c.sentiment_by_rules ? "" : "font-semibold text-brand"}>{x.sentiment}</td>
                  <td>{x.topic}</td>
                  <td>{x.reason}</td>
                </tr>
              );
            })}
          </Table>
        )
      }
    </AiPanel>
  );
}

/** What a supply lead should know, written as soon as the files are analysed, when a cloud model is available. */
export function OverviewSummary({ analysis }: { analysis: Analysis }) {
  const { synthetic } = useStore();
  const { status } = useAiStatus();
  const cloud = status && hasCloud(status) && (synthetic || status.allowRealData);
  const data = `${analysis.feedback.length}:${analysis.transactions.length}:${analysis.findings.map((f) => f.id).join(",")}`;
  if (!analysis.findings.length) return null;
  return (
    <AiPanel<BriefNarrative> key={data} task="brief" title="AI summary" hint="Written from the computed findings. A person still decides." cta="Summarise with AI" auto={cloud ? data : undefined} packet={() => overviewPacket(analysis, analysis.findings)}>
      {(d) => (
        <>
          <p className="text-lg font-semibold">{d.headline}</p>
          {d.paragraphs.map((p) => (
            <p key={p} className="mt-2 max-w-[75ch]">{p}</p>
          ))}
          <Bullets title="Decisions to take" items={d.decisions_needed} />
          <OwnThinking assumptions={d.assumptions} outlook={d.outlook} />
        </>
      )}
    </AiPanel>
  );
}
