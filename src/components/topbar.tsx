"use client";

import { Bell, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { productMap } from "@/lib/analytics/aggregate";
import { CURRENCY_LABELS } from "@/lib/analytics/engine";
import { useStore } from "./store";

interface Hit {
  kind: string;
  label: string;
  href: string;
}

/** Search over what the files hold, and the number of findings still open. */
export function TopBar() {
  const { analysis, reviews, currency, setCurrencyLabel } = useStore();
  const path = usePathname();
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(path);
  // a chosen result changes page: the list closes with it
  if (at !== path) {
    setAt(path);
    setQuery("");
  }
  if (!analysis) return null;
  const needle = query.trim().toLowerCase();
  const match = (label: string, kind: string, href: string): Hit[] => (label.toLowerCase().includes(needle) ? [{ kind, label, href }] : []);
  const hits = needle.length < 2 ? [] : [
    ...analysis.suppliers.flatMap((s) => match(s.name, "Supplier", `/suppliers?id=${encodeURIComponent(s.id)}`)).slice(0, 4),
    ...[...productMap(analysis).values()].flatMap((p) => match(p.name, "Product", `/decisions?product=${encodeURIComponent(p.id)}`)).slice(0, 5),
    ...analysis.findings.flatMap((f) => match(f.title, "Finding", `/findings/view?id=${encodeURIComponent(f.id)}`)).slice(0, 4),
  ];
  const open = analysis.findings.filter((f) => (reviews[f.id]?.status ?? "open") === "open").length;

  return (
    <header className="no-print flex items-center gap-4 border-b border-line bg-white px-4 py-2.5 sm:px-8">
      <search className="relative max-w-xl flex-1" onKeyDown={(e) => e.key === "Escape" && setQuery("")}>
        <label className="flex h-10 items-center gap-2 rounded-lg border border-transparent bg-canvas px-3 focus-within:border-brand">
          <Search className="size-4 text-muted" aria-hidden />
          <span className="sr-only">Search your files</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Products, suppliers, findings" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" />
        </label>
        {needle.length >= 2 && (
          <ul aria-label="Search results" className="absolute inset-x-0 top-12 z-40 max-h-96 overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-panel">
            {hits.map((h) => (
              <li key={`${h.kind}${h.href}`}>
                <Link href={h.href} onClick={() => setQuery("")} className="flex items-baseline justify-between gap-3 rounded-lg px-3 py-2 text-sm hover:bg-brand-soft">
                  <span className="min-w-0 truncate">{h.label}</span>
                  <span className="text-xs text-muted">{h.kind}</span>
                </Link>
              </li>
            ))}
            {!hits.length && <li className="px-3 py-2 text-sm text-muted">No supplier, product or finding matches.</li>}
          </ul>
        )}
      </search>
      {analysis.currency.mode === "none" && (
        // the files name no currency: the reader may choose a symbol, which is a label and converts nothing
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <label htmlFor="currency-label" className="text-sm font-medium text-navy">
            <span className="sr-only sm:not-sr-only">Currency</span>
            <span className="sm:hidden" aria-hidden>Cur.</span>
          </label>
          <select
            id="currency-label"
            value={currency}
            onChange={(e) => setCurrencyLabel(e.target.value)}
            aria-describedby="currency-note"
            className="h-10 rounded-lg border border-line bg-white px-2 text-sm text-ink focus:border-brand"
          >
            {CURRENCY_LABELS.map((c) => (
              <option key={c.code || "none"} value={c.symbol}>{c.label}</option>
            ))}
          </select>
          <span id="currency-note" className="hidden max-w-[11rem] text-xs leading-tight text-muted md:block">Label only: the files name no currency and nothing is converted.</span>
        </div>
      )}
      <Link href="/findings" aria-label={`${open} findings not yet reviewed`} className={`relative rounded-lg p-2 text-navy hover:bg-brand-soft ${analysis.currency.mode === "none" ? "" : "ml-auto"}`}>
        <Bell className="size-5" aria-hidden />
        {open > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-accent px-1 text-center text-[0.625rem] font-bold leading-4 text-white">{open}</span>}
      </Link>
    </header>
  );
}
