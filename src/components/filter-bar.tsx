"use client";

import { productMap } from "@/lib/analytics/aggregate";
import type { Analysis } from "@/lib/analytics/engine";
import { useStore } from "./store";
import { Button, monthLabel, Select } from "./ui";

const unique = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort().map((v) => ({ value: v, label: v }));

/** One row of filters shared by the analytical pages. */
export function FilterBar({ analysis, show }: { analysis: Analysis; show: ("period" | "region" | "location" | "category" | "supplier" | "product")[] }) {
  const { filters, setFilters, clearFilters } = useStore();
  const months = analysis.months.map((m) => ({ value: m, label: monthLabel(m) }));
  const places = [...analysis.feedback, ...analysis.transactions];
  const products = [...productMap(analysis).values()];
  const has = (k: (typeof show)[number]) => show.includes(k);
  return (
    <div className="no-print flex flex-wrap items-end gap-3 rounded-xl border border-line bg-white px-4 py-3">
      {has("period") && (
        <>
          <Select label="From" all="Start" value={filters.from} options={months} onChange={(from) => setFilters({ from, to: filters.to && from > filters.to ? from : filters.to })} />
          <Select label="To" all="End" value={filters.to} options={months} onChange={(to) => setFilters({ to, from: filters.from && to && to < filters.from ? to : filters.from })} />
        </>
      )}
      {has("region") && unique(places.map((x) => x.region)).length > 0 && <Select label="Region" value={filters.region} options={unique(places.map((x) => x.region))} onChange={(region) => setFilters({ region, location: "" })} />}
      {has("location") && unique(places.map((x) => x.location)).length > 0 && (
        <Select label="Location" value={filters.location} options={unique(places.filter((x) => !filters.region || x.region === filters.region).map((x) => x.location))} onChange={(location) => setFilters({ location })} />
      )}
      {has("category") && unique(products.map((p) => p.category)).length > 0 && <Select label="Category" value={filters.category} options={unique(products.map((p) => p.category))} onChange={(category) => setFilters({ category, productId: "" })} />}
      {has("supplier") && analysis.suppliers.length > 0 && (
        <Select label="Supplier" value={filters.supplierId} options={analysis.suppliers.map((s) => ({ value: s.id, label: s.name })).sort((a, b) => a.label.localeCompare(b.label))} onChange={(supplierId) => setFilters({ supplierId, productId: "" })} />
      )}
      {has("product") && (
        <Select
          label="Product"
          value={filters.productId}
          options={products
            .filter((p) => (!filters.category || p.category === filters.category) && (!filters.supplierId || p.supplierMatch.targetId === filters.supplierId))
            .map((p) => ({ value: p.id, label: p.name }))
            .sort((a, b) => a.label.localeCompare(b.label))}
          onChange={(productId) => setFilters({ productId })}
        />
      )}
      {Object.values(filters).some(Boolean) && <Button variant="ghost" onClick={clearFilters}>Clear filters</Button>}
    </div>
  );
}
