/** Many exports have no separate product or supplier list. They are then read from the records themselves. */
import { normName } from "../match/matcher";
import type { Datasets, Product, Supplier } from "../types";

const mostCommon = (values: string[]) => {
  const count = new Map<string, number>();
  for (const v of values) if (v) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
};

export function withDerivedMasters(data: Datasets): { data: Datasets; derived: string[] } {
  const derived: string[] = [];
  let { products, suppliers } = data;

  if (!products.length && (data.feedback.length || data.transactions.length)) {
    const records = [...data.transactions, ...data.feedback];
    // a record that only names the product belongs to the identifier seen with that name
    const idOfName = new Map(records.filter((r) => r.productId && r.productName).map((r) => [normName(r.productName), r.productId]));
    const seen = new Map<string, { name: string; suppliers: string[]; source: Product["source"] }>();
    for (const r of records) {
      const id = r.productId || idOfName.get(normName(r.productName)) || r.productName;
      if (!id) continue;
      const item = seen.get(id) ?? { name: "", suppliers: [], source: r.source };
      item.name ||= r.productName;
      if ("supplierId" in r) item.suppliers.push(r.supplierId || r.supplierName);
      seen.set(id, item);
    }
    products = [...seen].map(([id, p]) => ({ id, name: p.name || id, category: "", subcategory: "", supplierId: mostCommon(p.suppliers), listPrice: null, status: "", source: p.source }));
    if (products.length) derived.push("Product Catalogue");
  }

  if (!suppliers.length && data.transactions.length) {
    const seen = new Map<string, Supplier>();
    for (const t of data.transactions) {
      const id = t.supplierId || t.supplierName;
      if (id && !seen.has(id)) seen.set(id, { id, name: t.supplierName || id, country: "", status: "", source: t.source });
    }
    suppliers = [...seen.values()];
    if (suppliers.length) derived.push("Supplier Master");
  }

  return { data: { ...data, products, suppliers }, derived };
}
