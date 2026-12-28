"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { applyFilters, NO_FILTERS, type Filters } from "@/lib/analytics/aggregate";
import { analyze, type Analysis } from "@/lib/analytics/engine";
import { DEFAULT_IMPACT, type ImpactAssumptions } from "@/lib/analytics/impact";
import { DATASET_FILES, EXAMPLES, type ExampleId } from "@/lib/data/demo";
import { ingestTable, type IngestResult } from "@/lib/ingest/ingest";
import { readFile, type RawTable } from "@/lib/ingest/read";
import { DEFAULT_SETTINGS, MAX_EVENTS, type HqEvent, type Settings } from "@/lib/hq/metrics";
import type { ColumnMap } from "@/lib/ingest/schema";
import { DATASET_KINDS, type DatasetKind, type Datasets, type Review, type ReviewStatus } from "@/lib/types";
import { loadState, removeState, saveState, stateKeys } from "./persist";
import { LASTING_KEY, LEGACY_KEY, restoreWorkspace, sessionLock, sessionOfLock, splitWorkspace, staleWork, WORK_PREFIX, workKey, type Lasting } from "./session";

export interface Source {
  table: RawTable;
  mapping?: ColumnMap;
}
export type Sources = Partial<Record<DatasetKind, Source>>;

/** What the reader typed on the Financial Impact page. */
export interface ImpactInputs {
  assumptions: ImpactAssumptions;
  /** Monthly spend typed per finding when the files hold no purchases for it: the reader's assumption. */
  spend: Record<string, number>;
}

interface Saved {
  sources: Sources;
  synthetic: boolean;
  confirmed: Record<string, string>;
  reviews: Record<string, Review>;
  /** Symbol chosen when the files name no currency: a label, nothing is converted. */
  currency: string;
  impact: ImpactInputs;
  events: HqEvent[];
  reports: Report[];
  settings: Settings;
}

/** The session's part of what is saved: everything but the log, reports and settings. */
type Work = Omit<Saved, keyof Lasting> & { filters?: Filters; savedAt?: number };

export interface Report {
  id: string;
  at: string;
  kind: "bug" | "suggestion";
  text: string;
  image: string; // data URL, optional
  status: "open" | "in progress" | "resolved";
  response: string;
}

const NO_IMPACT: ImpactInputs = { assumptions: DEFAULT_IMPACT, spend: {} };
const EMPTY: Saved = { sources: {}, synthetic: false, confirmed: {}, reviews: {}, currency: "", impact: NO_IMPACT, events: [], reports: [], settings: DEFAULT_SETTINGS };

/** Clearing data keeps the activity log, reports and settings. */
const cleared = (s: Saved): Saved => ({ ...EMPTY, events: s.events, reports: s.reports, settings: s.settings });

type NewEvent = HqEvent extends infer E ? (E extends HqEvent ? Omit<E, "at"> : never) : never;

interface Store extends Saved {
  ready: boolean;
  loading: string; // non-empty while a load is in progress
  error: string;
  results: Partial<Record<DatasetKind, IngestResult>>;
  analysis: Analysis | null;
  complete: boolean;
  filters: Filters;
  setFilters: (patch: Partial<Filters>) => void;
  clearFilters: () => void;
  view: ReturnType<typeof applyFilters> | null;
  loadDemo: () => Promise<void>;
  loadExample: (id: ExampleId) => Promise<void>;
  setSource: (kind: DatasetKind, source: Source | null) => void;
  setUploaded: (kind: DatasetKind, table: RawTable) => void;
  confirmMatch: (name: string, productId: string) => void;
  review: (id: string, status: ReviewStatus, note: string) => void;
  reset: () => void;
  /** Counts resets, so that pages can drop what they hold themselves. */
  generation: number;
  track: (event: NewEvent) => void;
  setSettings: (settings: Settings) => void;
  saveReport: (report: Report) => void;
  demoStep: number | null;
  setDemoStep: (step: number | null) => void;
  setCurrencyLabel: (symbol: string) => void;
  setImpact: (impact: ImpactInputs) => void;
  /** Set when a load completes in this tab (never on reload), so the screen can fill in step by step. */
  fill: { at: number } | null;
  announceFill: () => void;
}

const Context = createContext<Store | null>(null);

export function useStore() {
  const store = useContext(Context);
  if (!store) throw new Error("StoreProvider missing");
  return store;
}

const DEMO_STEP_KEY = "supply-signal:demo-step";
const SESSION_KEY = "supply-signal:session";

/** The browser session this tab belongs to: kept across reloads, new for a fresh open. */
function sessionId(): string {
  try {
    const known = window.sessionStorage.getItem(SESSION_KEY);
    if (known) return known;
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    window.sessionStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return "";
  }
}

/** Holds this tab's session lock until the tab closes (Web Locks; nothing happens without them). */
function holdSessionLock(id: string) {
  if (!id || typeof navigator === "undefined" || !navigator.locks) return;
  void navigator.locks.request(sessionLock(id), () => new Promise<void>(() => undefined)).catch(() => undefined);
}

/** Sessions whose tab is open now, as far as the browser can tell. */
async function openSessions(): Promise<Set<string>> {
  if (typeof navigator === "undefined" || !navigator.locks) return new Set();
  const { held = [], pending = [] } = await navigator.locks.query();
  return new Set([...held, ...pending].map((l) => (l.name ? sessionOfLock(l.name) : null)).filter((s): s is string => s !== null));
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [saved, setSaved] = useState<Saved>(EMPTY);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState("");
  const [error, setError] = useState("");
  const [generation, setGeneration] = useState(0);
  const [filters, setFilterState] = useState<Filters>(NO_FILTERS);
  const [demoStep, setDemoStep] = useState<number | null>(null);
  const [fill, setFill] = useState<{ at: number } | null>(null);
  const session = useRef("");

  const track = useCallback((event: NewEvent) => {
    setSaved((s) => ({ ...s, events: [...s.events, { ...event, at: new Date().toISOString() } as HqEvent].slice(-MAX_EVENTS) }));
  }, []);

  useEffect(() => {
    const onError = (e: ErrorEvent) => track({ type: "error", module: "interface", message: e.message });
    const onReject = (e: PromiseRejectionEvent) => track({ type: "error", module: "interface", message: String(e.reason?.message ?? e.reason) });
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onReject);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onReject);
    };
  }, [track]);

  useEffect(() => {
    session.current = sessionId();
    const id = session.current;
    holdSessionLock(id);
    (async () => {
      let lasting = await loadState<Partial<Lasting>>(LASTING_KEY);
      if (!lasting) {
        // before 0.8.0 everything was kept under one key: only the log, reports and settings carry over
        const legacy = await loadState<Partial<Saved>>(LEGACY_KEY);
        if (legacy) lasting = { events: legacy.events, reports: legacy.reports, settings: legacy.settings };
      }
      const work = id ? await loadState<Work>(workKey(id)) : undefined;
      const { saved: restored, filters: kept } = restoreWorkspace(lasting, work, EMPTY);
      // older or partial saves get the defaults of what they lack
      setSaved({ ...restored, impact: { ...NO_IMPACT, ...restored.impact, assumptions: { ...DEFAULT_IMPACT, ...restored.impact?.assumptions } } });
      if (kept) setFilterState({ ...NO_FILTERS, ...kept });
      // an open guided demo survives a reload of the same tab
      const step = window.sessionStorage.getItem(DEMO_STEP_KEY);
      if (step !== null) setDemoStep(Number(step));
    })()
      .finally(() => setReady(true))
      .then(async () => {
        // housekeeping: the old single key, and work of sessions closed long ago
        await removeState(LEGACY_KEY);
        const keys = (await stateKeys()).filter((k) => k.startsWith(WORK_PREFIX));
        const stamps = await Promise.all(keys.map(async (key) => ({ key, savedAt: (await loadState<Work>(key))?.savedAt })));
        for (const key of staleWork(stamps, id, Date.now(), await openSessions())) await removeState(key);
      })
      .catch(() => undefined);
  }, []);

  // the files are large: they are written again only when the work itself changed, not on every log entry
  const lastWork = useRef<unknown[]>([]);
  useEffect(() => {
    if (!ready) return;
    const { lasting, work } = splitWorkspace(saved);
    void saveState(LASTING_KEY, lasting);
    const parts = [...Object.values(work), filters];
    if (!session.current || (parts.length === lastWork.current.length && parts.every((p, i) => p === lastWork.current[i]))) return;
    lastWork.current = parts;
    void saveState(workKey(session.current), { ...work, filters, savedAt: Date.now() } satisfies Work);
  }, [saved, filters, ready]);

  useEffect(() => {
    if (!ready) return;
    if (demoStep === null) window.sessionStorage.removeItem(DEMO_STEP_KEY);
    else window.sessionStorage.setItem(DEMO_STEP_KEY, String(demoStep));
  }, [demoStep, ready]);

  const results = useMemo(() => {
    const out: Partial<Record<DatasetKind, IngestResult>> = {};
    for (const kind of DATASET_KINDS) {
      const source = saved.sources[kind];
      if (source) out[kind] = ingestTable(source.table, kind, source.mapping);
    }
    return out;
  }, [saved.sources]);

  const analysis = useMemo(() => {
    if (!Object.values(results).some((r) => r.records.length)) return null;
    const data = Object.fromEntries(DATASET_KINDS.map((k) => [k, results[k]?.records ?? []])) as unknown as Datasets;
    return analyze(data, {
      confirmed: saved.confirmed,
      currencyLabel: saved.currency,
      stats: {
        duplicateFeedbackRows: results.feedback?.duplicates.length ?? 0,
        duplicateTransactionRows: results.transactions?.duplicates.length ?? 0,
        rejectedRows: Object.values(results).reduce((a, r) => a + r.rejected.length, 0),
      },
    });
  }, [results, saved.confirmed, saved.currency]);

  // one log entry per newly computed complete analysis (not on every reload)
  const logged = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !analysis?.findings.length) return;
    const records = analysis.feedback.length + analysis.transactions.length + analysis.products.length;
    const signature = `${records}:${analysis.findings.map((f) => f.id).join(",")}`;
    const last = window.localStorage.getItem("supply-signal:last-analysis");
    if (logged.current === signature || last === signature) return;
    logged.current = signature;
    window.localStorage.setItem("supply-signal:last-analysis", signature);
    track({ type: "analysis", ms: analysis.ms, records, findings: analysis.findings.length });
  }, [analysis, ready, track]);

  const view = useMemo(() => (analysis ? applyFilters(analysis, filters) : null), [analysis, filters]);
  // consumer feedback is enough to start; the other sources add what they can
  const complete = Boolean(results.feedback?.records.length);

  // the demo data and the example sets are read the same way an uploaded file is
  const loadSet = useCallback(async (folder: string, names: [DatasetKind, string][]) => {
    setError("");
    try {
      const sources: Sources = {};
      for (const [kind, name] of names) {
        setLoading(`Loading ${name}`);
        const response = await fetch(`${folder}/${name}`);
        if (!response.ok) throw new Error(`Could not read ${name} (${response.status}).`);
        sources[kind] = { table: await readFile(new File([await response.arrayBuffer()], name)) };
        // short pause so each source is visibly loaded during a demonstration
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
      setLoading("Linking sources and computing findings");
      await new Promise((resolve) => setTimeout(resolve, 60));
      setFilterState(NO_FILTERS);
      setSaved((s) => ({ ...cleared(s), sources, synthetic: true }));
      setFill({ at: Date.now() });
      track({ type: "demo" });
    } catch (e) {
      const message = e instanceof Error ? e.message : "The data could not be loaded.";
      setError(message);
      track({ type: "error", module: "demo", message });
    } finally {
      setLoading("");
    }
  }, [track]);
  const loadDemo = useCallback(() => loadSet("/demo", DATASET_KINDS.map((k) => [k, DATASET_FILES[k]])), [loadSet]);
  const loadExample = useCallback(
    (id: ExampleId) => {
      const { ext } = EXAMPLES.find((e) => e.id === id)!;
      return loadSet(`/examples/${id}`, DATASET_KINDS.map((k) => [k, DATASET_FILES[k].replace(/csv$/, ext)]));
    },
    [loadSet],
  );

  const setSource = useCallback((kind: DatasetKind, source: Source | null) => {
    setSaved((s) => {
      const sources = { ...s.sources };
      if (source) sources[kind] = source;
      else delete sources[kind];
      return { ...s, sources };
    });
  }, []);

  // uploading own data drops the demo files so the two are never mixed
  const setUploaded = useCallback((kind: DatasetKind, table: RawTable) => {
    setFilterState(NO_FILTERS);
    setSaved((s) =>
      s.synthetic
        ? { ...cleared(s), sources: { [kind]: { table } } }
        : { ...s, sources: { ...s.sources, [kind]: { table } } },
    );
    setFill({ at: Date.now() });
    const r = ingestTable(table, kind);
    track({ type: "import", source: kind, rows: r.records.length, rejected: r.rejected.length, duplicates: r.duplicates.length });
    for (const message of r.errors) track({ type: "error", module: "import", message });
  }, [track]);

  const store: Store = {
    ...saved,
    ready,
    loading,
    error,
    results,
    analysis,
    complete,
    filters,
    view,
    setFilters: (patch) => setFilterState((f) => ({ ...f, ...patch })),
    clearFilters: () => setFilterState(NO_FILTERS),
    loadDemo,
    loadExample,
    setSource,
    setUploaded,
    confirmMatch: (name, productId) => setSaved((s) => ({ ...s, confirmed: { ...s.confirmed, [name]: productId } })),
    review: (id, status, note) => {
      setSaved((s) => ({ ...s, reviews: { ...s.reviews, [id]: { status, note, updatedAt: new Date().toISOString() } } }));
      track({ type: "review", findingId: id, status });
    },
    track,
    setSettings: (settings) => setSaved((s) => ({ ...s, settings })),
    saveReport: (report) => setSaved((s) => ({ ...s, reports: [report, ...s.reports.filter((r) => r.id !== report.id)] })),
    generation,
    reset: () => {
      setGeneration((n) => n + 1);
      setFilterState(NO_FILTERS);
      setDemoStep(null);
      setFill(null);
      setSaved(cleared);
    },
    demoStep,
    setDemoStep,
    setCurrencyLabel: (currency) => setSaved((s) => ({ ...s, currency })),
    setImpact: (impact) => setSaved((s) => ({ ...s, impact })),
    fill,
    announceFill: () => setFill({ at: Date.now() }),
  };

  return <Context.Provider value={store}>{children}</Context.Provider>;
}
