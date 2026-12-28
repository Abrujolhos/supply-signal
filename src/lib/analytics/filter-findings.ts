import type { Finding, ReviewStatus, Review } from "../types";
import type { Filters } from "./aggregate";
import type { Analysis } from "./engine";
import { monthOf } from "./stats";

export interface FindingFilter {
  priority?: string;
  type?: string;
  status?: string;
}

/** A finding matches when its entities and evidence period overlap the filters. */
export function filterFindings(a: Analysis, filters: Filters, extra: FindingFilter = {}, reviews: Record<string, Review> = {}): Finding[] {
  const regionOf = new Map([...a.feedback, ...a.transactions].map((x) => [x.location, x.region]));
  return a.findings.filter((f) => {
    const status: ReviewStatus = reviews[f.id]?.status ?? "open";
    return (
      (!extra.priority || f.priority === extra.priority) &&
      (!extra.type || f.type === extra.type) &&
      (!extra.status || status === extra.status) &&
      (!filters.productId || f.productIds.includes(filters.productId)) &&
      (!filters.supplierId || f.supplierIds.includes(filters.supplierId)) &&
      (!filters.category || f.categories.includes(filters.category)) &&
      (!filters.location || f.locations.includes(filters.location)) &&
      (!filters.region || f.locations.some((l) => regionOf.get(l) === filters.region)) &&
      (!filters.from || monthOf(f.period.to) >= filters.from) &&
      (!filters.to || monthOf(f.period.from) <= filters.to)
    );
  });
}
