"use client";

import { BRAND } from "@/lib/branding";
import { FileSpreadsheet, FileText, Printer, Sparkles } from "lucide-react";
import { useState } from "react";
import { Elapsed, Provenance, useAiTask } from "@/components/ai/ai-result";
import { overviewPacket } from "@/lib/ai/evidence";
import type { BriefNarrative } from "@/lib/ai/contracts";
import { useStore } from "@/components/store";
import { Button, Empty, LinkButton, NeedsData, PageHeader, Table } from "@/components/ui";
import type { Analysis } from "@/lib/analytics/engine";
import { buildBrief } from "@/lib/report/brief";

function BriefView({ analysis }: { analysis: Analysis }) {
  const { reviews, synthetic, complete, track } = useStore();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const ai = useAiTask<BriefNarrative>("brief");

  if (!complete)
    return (
      <Empty title="The brief needs consumer feedback">
        <p>Complete the import first.</p>
        <div className="mt-3"><LinkButton href="/data">Open Data Room</LinkButton></div>
      </Empty>
    );
  const computed = buildBrief(analysis, reviews, synthetic);
  // a model narrative is added on top, clearly labelled, and only when one passed the checks
  const narrative = ai.result?.source === "model" ? ai.result : null;
  const brief = narrative
    ? {
        ...computed,
        sections: [
          {
            title: "Narrative (written by AI, to be validated)",
            paragraphs: [narrative.data.headline, ...narrative.data.paragraphs, `Model: ${narrative.model}.`],
            bullets: narrative.data.decisions_needed,
          },
          ...(narrative.data.assumptions?.length || narrative.data.outlook
            ? [{ title: "Narrative: the model's own assumptions and forecast (not from your data)", paragraphs: narrative.data.outlook ? [narrative.data.outlook] : [], bullets: narrative.data.assumptions ?? [] }]
            : []),
          ...computed.sections,
        ],
      }
    : computed;
  const findings = analysis.findings.filter((f) => reviews[f.id]?.status !== "dismissed");
  const file = `supply-signal-brief-${brief.generated}`;

  async function exportAs(format: "pdf" | "xlsx") {
    setBusy(format);
    setMessage("");
    try {
      if (format === "pdf") {
        const { briefToPdf } = await import("@/lib/report/pdf");
        briefToPdf(brief).save(`${file}.pdf`);
      } else {
        const [{ findingsWorkbook }, XLSX] = await Promise.all([import("@/lib/report/xlsx"), import("xlsx")]);
        XLSX.writeFile(findingsWorkbook(analysis, brief, reviews), `${file}.xlsx`);
      }
      track({ type: "export", format });
      setMessage(`${file}.${format} was saved to your downloads.`);
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      track({ type: "error", module: "export", message: reason });
      setMessage(`The ${format.toUpperCase()} export failed: ${reason}`);
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Executive Decision Brief"
        lead="Built from the loaded records and your validation decisions."
        actions={
          <>
            <Button onClick={() => void exportAs("pdf")} disabled={Boolean(busy)}>
              <FileText className="size-4" aria-hidden /> {busy === "pdf" ? "Preparing PDF" : "Export PDF"}
            </Button>
            <Button variant="secondary" onClick={() => void exportAs("xlsx")} disabled={Boolean(busy)}>
              <FileSpreadsheet className="size-4" aria-hidden /> {busy === "xlsx" ? "Preparing Excel" : "Export findings and evidence (Excel)"}
            </Button>
            <Button variant="secondary" disabled={ai.running} onClick={() => void ai.run(overviewPacket(analysis, findings), undefined, Boolean(ai.result))}>
              <Sparkles className="size-4" aria-hidden /> {ai.result ? "Rewrite narrative" : "Add AI narrative"}
            </Button>
            <Button variant="ghost" onClick={() => window.print()}>
              <Printer className="size-4" aria-hidden /> Print
            </Button>
          </>
        }
      />
      {message && <p role="status" className="no-print mb-3 rounded-lg border border-brand-line bg-brand-soft px-4 py-2 text-sm">{message}</p>}
      {ai.running && (
        <p role="status" className="no-print mb-3 text-sm text-muted">
          Writing the narrative. <Elapsed />
        </p>
      )}
      {ai.error && <p className="no-print mb-3 text-sm text-accent">{ai.error}</p>}
      {ai.result && (
        <div className="no-print mb-3">
          <Provenance result={ai.result} />
        </div>
      )}
      <article className="print-flat rounded-xl border border-line bg-white p-6 sm:p-10">
        <p className="text-2xl font-semibold tracking-[-0.015em]">{brief.title}</p>
        <p className="text-sm text-muted">Generated {brief.generated}</p>
        {brief.synthetic && (
          <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-sm font-semibold text-warn">
            Synthetic demonstration data: all products, suppliers, sites and comments are fictional.
          </p>
        )}
        {brief.sections.map((s) => {
          // the only section a model wrote: set apart from the computed ones, on screen and in print
          const written = Boolean(narrative) && s.title.startsWith("Narrative");
          return (
          <section key={s.title} className={written ? "ai-panel mt-8 rounded-lg p-5" : "mt-8"}>
            <h2 className="mb-2 text-lg font-semibold text-brand-strong">{s.title}</h2>
            <div className={written ? "ai-voice" : undefined}>
            {s.paragraphs?.map((p) => <p key={p} className="mb-2 max-w-[72ch]">{p}</p>)}
            {s.bullets && s.bullets.length > 0 && (
              <ul className="mb-2 max-w-[72ch] list-disc space-y-1 pl-5">
                {s.bullets.map((b) => <li key={b}>{b}</li>)}
              </ul>
            )}
            {s.table && s.table.rows.length > 0 && (
              <Table caption={s.title} head={s.table.head}>
                {s.table.rows.map((r, i) => (
                  <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
                ))}
              </Table>
            )}
            </div>
          </section>
          );
        })}
        {BRAND.footer && <p className="mt-10 border-t border-line pt-3 text-xs text-muted">{BRAND.name} · {BRAND.footer}</p>}
      </article>
    </div>
  );
}

export default function BriefPage() {
  return <NeedsData>{(analysis) => <BriefView analysis={analysis} />}</NeedsData>;
}
