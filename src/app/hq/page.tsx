"use client";

import { Download } from "lucide-react";
import Papa from "papaparse";
import { useState } from "react";
import { TimeLine } from "@/components/charts";
import { useStore, type Report } from "@/components/store";
import { AiUsage } from "@/components/ai/ai-usage";
import { Badge, Button, Empty, Loading, PageHeader, Panel, Stat, Table } from "@/components/ui";
import { pct, share } from "@/lib/analytics/stats";
import { dailySeries, errorGroups, percentile, periodKpis, timeSaved } from "@/lib/hq/metrics";

// the builder's own estimate, in euros whatever currency the loaded files use
const euros = (n: number) => `€${Math.round(n).toLocaleString("en-GB")}`;

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

function delta(value: number, previous: number) {
  const d = value - previous;
  return `${d > 0 ? "+" : ""}${d} vs previous period`;
}

function Reports() {
  const { reports, saveReport } = useStore();
  const [kind, setKind] = useState<Report["kind"]>("bug");
  const [text, setText] = useState("");
  const [image, setImage] = useState("");
  const [error, setError] = useState("");

  function attach(file?: File) {
    setError("");
    if (!file) return setImage("");
    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) return setError("Attach an image up to 2 MB.");
    const reader = new FileReader();
    reader.onload = () => setImage(String(reader.result));
    reader.readAsDataURL(file);
  }

  return (
    <Panel title="Bugs and suggestions" hint="Stored in this browser. Export them to share.">
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return setError("Describe the problem or idea first.");
          saveReport({ id: crypto.randomUUID(), at: new Date().toISOString(), kind, text: text.trim(), image, status: "open", response: "" });
          setText("");
          setImage("");
          setError("");
          e.currentTarget.reset();
        }}
      >
        <div className="flex flex-wrap gap-3">
          <label className="text-sm font-semibold">
            Type
            <select value={kind} onChange={(e) => setKind(e.target.value as Report["kind"])} className="ml-2 h-9 rounded-lg border border-line bg-white px-2 font-normal">
              <option value="bug">Bug</option>
              <option value="suggestion">Suggestion</option>
            </select>
          </label>
          <label className="text-sm font-semibold">
            Screenshot
            <input type="file" accept="image/*" className="ml-2 text-sm font-normal" onChange={(e) => attach(e.target.files?.[0])} />
          </label>
        </div>
        <label className="block text-sm font-semibold" htmlFor="report">Description</label>
        <textarea id="report" rows={3} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-lg border border-line p-2 text-sm" />
        {error && <p role="alert" className="text-sm text-accent">{error}</p>}
        <Button type="submit">Send report</Button>
      </form>
      <h3 className="mb-2 mt-5 font-semibold">My reports ({reports.length})</h3>
      {!reports.length && <p className="text-sm text-muted">No reports yet.</p>}
      <ul className="space-y-3">
        {reports.map((r) => (
          <li key={r.id} className="border-t border-line pt-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-brand-soft text-brand-strong">{r.kind}</Badge>
              <span className="text-muted">{new Date(r.at).toLocaleString("en-GB")}</span>
              <label className="ml-auto">
                <span className="sr-only">Status</span>
                <select value={r.status} onChange={(e) => saveReport({ ...r, status: e.target.value as Report["status"] })} className="h-8 rounded-md border border-line bg-white px-2">
                  <option>open</option>
                  <option>in progress</option>
                  <option>resolved</option>
                </select>
              </label>
            </div>
            <p className="mt-1 whitespace-pre-wrap">{r.text}</p>
            {r.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.image} alt="Attached screenshot" className="mt-2 max-h-40 rounded border border-line" />
            )}
            <label className="mt-2 block text-muted">
              Response or internal note
              <input defaultValue={r.response} onBlur={(e) => saveReport({ ...r, response: e.target.value })} className="mt-1 h-8 w-full rounded-md border border-line px-2 text-ink" />
            </label>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export default function HqPage() {
  const { ready, events, settings, setSettings, analysis, reviews, reports } = useStore();
  const [days, setDays] = useState(30);
  if (!ready) return <Loading label="Opening HQ Control" />;

  const kpis = periodKpis(events, days);
  const series = dailySeries(events, days);
  const saved = timeSaved(events, days, settings);
  const errors = errorGroups(events);
  const durations = events.flatMap((e) => (e.type === "analysis" ? [e.ms] : []));
  const statuses = (["confirmed", "investigating", "dismissed"] as const).map((s) => ({ s, n: Object.values(reviews).filter((r) => r.status === s).length }));
  const reviewed = statuses.reduce((a, x) => a + x.n, 0);
  const imports = events.filter((e) => e.type === "import");

  const exportData = () => ({
    period_days: days,
    exported_at: new Date().toISOString(),
    kpis,
    time_saved_estimate: { ...saved, assumptions: settings },
    quality: { findings: analysis?.findings.length ?? 0, reviews: Object.fromEntries(statuses.map((x) => [x.s, x.n])), data_quality_score: analysis?.quality.score ?? null },
    errors,
    events,
    reports: reports.map((r) => ({ ...r, image: r.image ? "(attached)" : "" })),
  });

  const number = (label: string, value: number, onChange: (v: number) => void) => (
    <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
      {label}
      <input type="number" min={0} value={value} onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))} className="h-9 w-36 rounded-lg border border-line bg-white px-2 text-sm font-normal text-ink" />
    </label>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="HQ Control"
        lead="Is the tool being used, is it useful, and is it working? Measured from this browser's activity log."
        actions={
          <>
            <div className="flex gap-1" role="group" aria-label="Period">
              {[7, 30, 90].map((d) => (
                <Button key={d} variant={days === d ? "primary" : "secondary"} aria-pressed={days === d} onClick={() => setDays(d)}>{d} days</Button>
              ))}
            </div>
            <Button variant="secondary" onClick={() => download("hq-control.json", JSON.stringify(exportData(), null, 2), "application/json")}>
              <Download className="size-4" aria-hidden /> JSON
            </Button>
            <Button variant="secondary" onClick={() => download("hq-activity.csv", Papa.unparse(events.map((e) => ({ at: e.at, type: e.type, detail: JSON.stringify(e) })), { escapeFormulae: true }), "text/csv")}>
              <Download className="size-4" aria-hidden /> CSV
            </Button>
          </>
        }
      />

      <dl className="grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-white shadow-panel md:grid-cols-5 [&>div]:border-r [&>div]:border-line">
        <Stat label="Analyses run" value={String(kpis.analyses.value)} note={delta(kpis.analyses.value, kpis.analyses.previous)} />
        <Stat label="Files imported" value={String(kpis.imports.value)} note={delta(kpis.imports.value, kpis.imports.previous)} />
        <Stat label="Findings reviewed" value={String(kpis.reviews.value)} note={delta(kpis.reviews.value, kpis.reviews.previous)} />
        <Stat label="Reports exported" value={String(kpis.exports.value)} note={delta(kpis.exports.value, kpis.exports.previous)} />
        <Stat label="Errors" value={String(kpis.errors.value)} note={delta(kpis.errors.value, kpis.errors.previous)} />
      </dl>

      <AiUsage />

      <Panel title="Daily activity">
        <TimeLine xFormat={(d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}
          data={series.map((d) => ({ month: d.day, actions: d.actions, errors: d.errors }))}
          unit="events"
          format={(v) => String(Math.round(v))}
          lines={[{ key: "actions", name: "Actions" }, { key: "errors", name: "Errors", color: "#b42318" }]}
        />
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Time value calculator (assumption)" hint="A what-if on your own assumptions. Not measured and not a claimed saving. Value = tasks × minutes ÷ 60 × hourly rate − running cost.">
          <details>
          <summary className="cursor-pointer text-sm font-semibold text-brand">Show the calculation</summary>
          <p className="tabular mt-3 text-xl font-bold">{euros(saved.net)} <span className="text-base font-normal text-muted">estimated in {days} days · {(saved.minutes / 60).toFixed(1)} hours</span></p>
          <Table caption="Estimate breakdown" head={["Task", "Times", "Minutes each", "Minutes"]}>
            {saved.tasks.map((t) => (
              <tr key={t.task}><td>{{ analysis: "Cross-source analysis by hand", export: "Writing a brief", review: "Gathering evidence for a review" }[t.task]}</td><td className="tabular">{t.count}</td><td className="tabular">{t.minutesEach}</td><td className="tabular">{t.minutes}</td></tr>
            ))}
          </Table>
          <p className="mt-2 text-sm text-muted">Running cost: {euros(saved.cost)} (no paid model, API or service is called). Build and support cost are not included.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {number("Hourly rate (EUR)", settings.hourlyRate, (v) => setSettings({ ...settings, hourlyRate: v }))}
            {number("Minutes per analysis", settings.minutes.analysis, (v) => setSettings({ ...settings, minutes: { ...settings.minutes, analysis: v } }))}
            {number("Minutes per brief", settings.minutes.export, (v) => setSettings({ ...settings, minutes: { ...settings.minutes, export: v } }))}
            {number("Minutes per review", settings.minutes.review, (v) => setSettings({ ...settings, minutes: { ...settings.minutes, review: v } }))}
          </div>
          </details>
        </Panel>

        <Panel title="Quality" hint="What people decided about the findings, and how clean the input was.">
          <Table caption="Quality measures" head={["Measure", "Value"]}>
            <tr><td>Findings in the current analysis</td><td className="tabular">{analysis?.findings.length ?? 0}</td></tr>
            {statuses.map((x) => (
              <tr key={x.s}><td>Reviewed as {x.s}</td><td className="tabular">{x.n}{reviewed ? ` (${pct(share(x.n, reviewed))})` : ""}</td></tr>
            ))}
            <tr><td>Data quality score</td><td className="tabular">{analysis ? `${analysis.quality.score}/100` : "No data"}</td></tr>
            <tr><td>Feedback linked to a product</td><td className="tabular">{analysis ? pct(analysis.coverage.feedbackLinked, 1) : "No data"}</td></tr>
            <tr><td>Rows rejected in logged imports</td><td className="tabular">{imports.reduce((a, e) => a + (e.type === "import" ? e.rejected : 0), 0)}</td></tr>
          </Table>
        </Panel>

        <Panel title="Reliability and errors" hint="Grouped by reason. Quoted values and numbers are removed, so no data is stored.">
          <p className="tabular mb-3 text-sm text-muted">
            Analysis time: p50 {percentile(durations, 0.5) ?? "—"} ms · p95 {percentile(durations, 0.95) ?? "—"} ms. External calls: none.
          </p>
          {errors.length ? (
            <Table caption="Errors" head={["Module", "Reason", "Count", "First", "Last"]}>
              {errors.map((g) => (
                <tr key={g.module + g.reason}><td>{g.module}</td><td>{g.reason}</td><td className="tabular">{g.count}</td><td className="whitespace-nowrap">{g.first.slice(0, 10)}</td><td className="whitespace-nowrap">{g.last.slice(0, 10)}</td></tr>
              ))}
            </Table>
          ) : (
            <Empty title="No errors recorded" />
          )}
        </Panel>

        <Reports />
      </div>

      <Panel title="Usage, costs and adoption">
        <p className="max-w-[72ch]">
          This prototype runs for a single user in one browser: {events.length} logged events, no hosting cost; AI cost is shown above. Adoption, retention and
          per-organisation views need accounts and a server, which are deliberately out of scope here (see the roadmap).
        </p>
      </Panel>
    </div>
  );
}
