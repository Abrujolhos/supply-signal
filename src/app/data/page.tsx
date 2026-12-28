"use client";

import { FillSteps, useFillPhase } from "@/components/live-fill";
import { DataGaps } from "@/components/data-gaps";
import { normName } from "@/lib/match/matcher";
import { AlertTriangle, CheckCircle2, Database, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { DocumentReader } from "@/components/ai/document-reader";
import { NewAnalysisButton } from "@/components/clear-button";
import { ExamplePicker } from "@/components/examples";
import { useStore } from "@/components/store";
import { Badge, Button, Empty, Loading, PageHeader, Panel, Table } from "@/components/ui";
import { pct } from "@/lib/analytics/stats";
import { DATASET_FILES } from "@/lib/data/demo";
import type { IngestResult } from "@/lib/ingest/ingest";
import { mergeTables } from "@/lib/ingest/merge";
import { NoTableError, readTables, type RawTable } from "@/lib/ingest/read";
import { detectKind, SCHEMAS, type ColumnMap } from "@/lib/ingest/schema";
import { DATASET_KINDS, DATASET_LABELS, type DatasetKind } from "@/lib/types";

function DatasetDetail({ result }: { result: IngestResult }) {
  const { sources, setSource } = useStore();
  const source = sources[result.kind]!;
  const uncertain = SCHEMAS[result.kind].some((s) => result.mapping[s.key]?.confidence === "partial");

  const remap = (key: string, column: string) => {
    const mapping: ColumnMap = { ...result.mapping, [key]: { column, confidence: column ? "manual" : "none" } };
    setSource(result.kind, { ...source, mapping });
  };

  return (
    <div className="space-y-6">
      {result.errors.map((e) => (
        <p key={e} role="alert" className="rounded-lg bg-accent-soft px-4 py-3 text-sm text-accent-strong">{e}</p>
      ))}
      {result.warnings.length > 0 && (
        <ul className="space-y-1 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
          {result.warnings.map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}

      <div>
        <h3 className="mb-2 font-semibold">Column mapping {uncertain && <Badge className="bg-warn-soft text-warn">Please check the partial matches</Badge>}</h3>
        <Table caption="Column mapping" head={["Field", "Source column", "Detection", "Detected type", "Missing values"]}>
          {SCHEMAS[result.kind].map((spec) => {
            const m = result.mapping[spec.key];
            return (
              <tr key={spec.key}>
                <td>{spec.label}{spec.required && <span className="text-accent"> *</span>}</td>
                <td>
                  <select aria-label={`Source column for ${spec.label}`} value={m?.column ?? ""} onChange={(e) => remap(spec.key, e.target.value)} className="h-8 rounded-md border border-line bg-white px-2">
                    <option value="">Not mapped</option>
                    {result.headers.map((h) => <option key={h}>{h}</option>)}
                  </select>
                </td>
                <td>{{ exact: "Recognised", partial: "Partial match", manual: "Set by you", none: "—" }[m?.confidence ?? "none"]}</td>
                <td>{m?.column ? result.types[m.column] : "—"}</td>
                <td className="tabular">{m?.column ? (result.missing[spec.key] ?? 0).toLocaleString("en-GB") : "—"}</td>
              </tr>
            );
          })}
        </Table>
        {result.headers.some((h) => !Object.values(result.mapping).some((m) => m.column === h)) && (
          <p className="mt-2 text-sm text-muted">
            Columns not used by the analysis: {result.headers.filter((h) => !Object.values(result.mapping).some((m) => m.column === h)).join(", ")}. The source file is unchanged.
          </p>
        )}
      </div>

      <div>
        <h3 className="mb-2 font-semibold">File preview</h3>
        <Table caption="First rows of the file" head={result.headers}>
          {result.preview.map((row, i) => (
            <tr key={i}>
              {result.headers.map((h) => <td key={h} className="max-w-64 truncate whitespace-nowrap">{row[h]}</td>)}
            </tr>
          ))}
        </Table>
      </div>

      {(result.rejected.length > 0 || result.duplicates.length > 0) && (
        <div>
          <h3 className="mb-2 font-semibold">Excluded rows</h3>
          {result.duplicates.length > 0 && (
            <p className="text-sm text-muted">Exact duplicates (row numbers): {result.duplicates.slice(0, 40).join(", ")}{result.duplicates.length > 40 ? "…" : ""}</p>
          )}
          {result.rejected.length > 0 && (
            <Table caption="Rejected rows" head={["Row", "Reason", "Content"]}>
              {result.rejected.slice(0, 50).map((r) => (
                <tr key={r.row}>
                  <td className="tabular">{r.row}</td>
                  <td>{r.reason}</td>
                  <td className="max-w-md truncate text-muted">{Object.values(r.values).join(" | ")}</td>
                </tr>
              ))}
            </Table>
          )}
          {result.rejected.length > 50 && <p className="text-sm text-muted">Showing 50 of {result.rejected.length} rejected rows.</p>}
        </div>
      )}
    </div>
  );
}

export default function DataRoomPage() {
  // "New analysis" starts this page over, questions about the old files included
  const { generation } = useStore();
  return <DataRoom key={generation} />;
}

function DataRoom() {
  const { ready, loading, loadDemo, results, analysis, setUploaded, setSource, synthetic, error, confirmMatch, confirmed } = useStore();
  const [open, setOpen] = useState<DatasetKind>("feedback");
  const [messages, setMessages] = useState<string[]>([]);
  const [pending, setPending] = useState<RawTable[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [documents, setDocuments] = useState<NoTableError[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const phase = useFillPhase();

  async function accept(files: FileList | File[], forced?: DatasetKind) {
    setBusy(true);
    const notes: string[] = [];
    const unknown: RawTable[] = [];
    const found = new Map<DatasetKind, RawTable[]>();
    const prose: NoTableError[] = [];
    for (const file of Array.from(files)) {
      try {
        for (const table of await readTables(file)) {
          if (!table.rows.length || !table.headers.length) throw new Error(`${table.fileName} has no data rows.`);
          const kind = forced ?? detectKind(table.headers, table.fileName);
          if (!kind) unknown.push(table);
          else found.set(kind, [...(found.get(kind) ?? []), table]);
        }
      } catch (e) {
        if (e instanceof NoTableError) prose.push(e);
        else notes.push(e instanceof Error ? e.message : `${file.name} could not be read.`);
      }
    }
    for (const [kind, tables] of found) {
      const { table, left } = mergeTables(tables);
      setUploaded(kind, table);
      setOpen(kind);
      notes.push(`${table.fileName} imported as ${DATASET_LABELS[kind]}.`);
      if (left.length) notes.push(`Not used: ${left.join(", ")} has other columns than the rest of ${DATASET_LABELS[kind]}. Put them in one table with the same headings.`);
    }
    setMessages(notes);
    setPending(unknown);
    setDocuments(prose);
    setBusy(false);
  }

  if (!ready) return <Loading label="Opening workspace" />;
  const current = results[open];
  const suggestions = analysis
    ? [...new Map(analysis.feedback.filter((f) => !f.match.targetId && f.match.suggestion && f.productName).map((f) => [f.productName.toLowerCase(), f])).values()].slice(0, 10)
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Data Room"
        lead="Import Excel, CSV, PDF or Word files. Only consumer feedback is required. Columns are recognised automatically, and nothing is discarded without being listed."
        actions={
          <>
            <Button onClick={() => void loadDemo()} disabled={Boolean(loading)}>
              <Database className="size-4" aria-hidden /> {loading ? "Loading" : "Load demo dataset"}
            </Button>
            {analysis && <NewAnalysisButton className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold hover:border-brand" />}
          </>
        }
      />
      {loading && <Loading label={loading} />}
      {!loading && analysis && phase !== "done" && <FillSteps analysis={analysis} compact />}
      {error && <p role="alert" className="rounded-lg bg-accent-soft px-4 py-3 text-sm text-accent-strong">{error}</p>}

      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); void accept(e.dataTransfer.files); }}
        className={`rounded-xl border-2 border-dashed px-5 py-6 text-center transition-colors ${dragging ? "border-brand bg-brand-soft" : "border-line bg-white"}`}
      >
        <Upload className="mx-auto size-6 text-brand" aria-hidden />
        <p className="mt-2 font-semibold">{busy ? "Reading files…" : "Drop one or more files here"}</p>
        <p className="text-sm text-muted">Excel, CSV, TSV, ODS, PDF or Word, up to 25 MB each. A workbook may hold several sheets. Read and analysed in this browser.{synthetic && " Importing your own file replaces the demo data."}</p>
        <Button variant="secondary" className="mt-3" onClick={() => input.current?.click()} disabled={busy}>Choose files</Button>
        <input ref={input} type="file" multiple accept=".csv,.tsv,.txt,.xlsx,.xlsm,.xls,.ods,.pdf,.docx" className="sr-only" aria-label="Choose data files" onChange={(e) => { if (e.target.files) void accept(e.target.files); e.target.value = ""; }} />
      </div>
      {messages.length > 0 && <ul aria-live="polite" className="text-sm text-muted">{messages.map((m) => <li key={m}>{m}</li>)}</ul>}
      {documents.map((doc) => (
        <DocumentReader
          key={doc.fileName}
          document={doc}
          onRead={(table) => {
            setUploaded("feedback", table);
            setOpen("feedback");
            setDocuments((d) => d.filter((x) => x !== doc));
            setMessages([`${table.fileName}: ${table.rows.length} comments read by AI and imported as ${DATASET_LABELS.feedback}. Please check them below.`]);
          }}
        />
      ))}
      {pending.map((table) => (
        <p key={table.fileName} className="flex flex-wrap items-center gap-2 rounded-lg bg-warn-soft px-4 py-3 text-sm">
          Which source is <strong>{table.fileName}</strong>?
          {DATASET_KINDS.map((k) => (
            <Button key={k} variant="secondary" onClick={() => { setUploaded(k, table); setOpen(k); setPending((p) => p.filter((x) => x !== table)); }}>
              {DATASET_LABELS[k]}
            </Button>
          ))}
        </p>
      ))}

      {!analysis && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-muted">No files at hand? Try a small example</h2>
          <ExamplePicker />
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {DATASET_KINDS.map((kind) => {
          const r = results[kind];
          const ok = r && !r.errors.length && r.records.length;
          return (
            <div key={kind} className={`rounded-xl border bg-white p-4 shadow-panel ${open === kind ? "border-brand" : "border-line"}`}>
              <button type="button" onClick={() => setOpen(kind)} aria-pressed={open === kind} className="w-full text-left">
                <span className="flex items-center justify-between gap-2 font-semibold">
                  {DATASET_LABELS[kind]}
                  {ok ? <CheckCircle2 className="size-4 text-good" aria-label="Imported" /> : r ? <AlertTriangle className="size-4 text-accent" aria-label="Needs attention" /> : null}
                </span>
                {r ? (
                  <span className="tabular mt-2 block text-sm text-muted">
                    <span className="block text-xl font-semibold text-ink">{r.records.length.toLocaleString("en-GB")}</span>{" "}
                    imported · {r.rejected.length} rejected · {r.duplicates.length} duplicates
                    <span className="block truncate">{r.fileName}</span>
                  </span>
                ) : (
                  <span className="mt-2 block text-sm text-muted">Not loaded. Expected e.g. {DATASET_FILES[kind]}</span>
                )}
              </button>
              <div className="mt-2 flex gap-1">
                <label className="cursor-pointer rounded-md px-2 py-1 text-sm font-semibold text-brand hover:bg-brand-soft focus-within:outline-2">
                  {r ? "Replace" : "Upload"}
                  <input type="file" accept=".csv,.tsv,.txt,.xlsx,.xlsm,.xls,.ods,.pdf,.docx" className="sr-only" onChange={(e) => { if (e.target.files) void accept(e.target.files, kind); e.target.value = ""; }} />
                </label>
                {r && <button type="button" onClick={() => setSource(kind, null)} className="rounded-md px-2 py-1 text-sm text-muted hover:bg-canvas">Remove</button>}
              </div>
            </div>
          );
        })}
      </div>

      {analysis && <DataGaps gaps={analysis.gaps} />}

      {analysis && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title={`Data quality score: ${analysis.quality.score}/100`} hint="Weighted average of the five measures below.">
            <ul className="space-y-3">
              {analysis.quality.components.map((c) => (
                <li key={c.label}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span>{c.label} <span className="text-muted">· weight {pct(c.weight)}</span></span>
                    <span className="tabular font-semibold">{pct(c.value, 1)}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-canvas">
                    <div className="h-full rounded-full bg-brand" style={{ width: pct(c.value, 1) }} />
                  </div>
                  <p className="mt-0.5 text-xs text-muted">{c.detail}</p>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Unmatched entities" hint="Weak name similarities are only suggested. You decide whether to link them.">
            <dl className="tabular mb-3 grid grid-cols-3 gap-3 text-sm">
              <div><dt className="text-muted">Feedback without product</dt><dd className="text-xl font-bold">{analysis.feedback.filter((f) => !f.match.targetId).length}</dd></div>
              {analysis.transactions.length > 0 && <><div><dt className="text-muted">Purchases without product</dt><dd className="text-xl font-bold">{analysis.transactions.filter((t) => !t.productMatch.targetId).length}</dd></div>
              <div><dt className="text-muted">Purchases without supplier</dt><dd className="text-xl font-bold">{analysis.transactions.filter((t) => !t.supplierMatch.targetId).length}</dd></div></>}
            </dl>
            {suggestions.length ? (
              <ul className="space-y-2 text-sm">
                {suggestions.map((f) => {
                  const s = f.match.suggestion!;
                  const target = analysis.products.find((p) => p.id === s.targetId)!;
                  return (
                    <li key={f.productName} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                      <span>“{f.productName}” may be <strong>{target.name}</strong> ({pct(s.score)} similar)</span>
                      <Button variant="secondary" onClick={() => confirmMatch(normName(f.productName), s.targetId)}>Confirm link</Button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted">No suggested links are waiting for a decision.{Object.keys(confirmed).length > 0 && ` ${Object.keys(confirmed).length} confirmed by you.`}</p>
            )}
          </Panel>
        </div>
      )}

      <Panel title={`${DATASET_LABELS[open]}: import detail`}>
        {current ? <DatasetDetail result={current} /> : <Empty title="This source is not loaded">Upload a file or load the demo dataset.</Empty>}
      </Panel>
    </div>
  );
}
