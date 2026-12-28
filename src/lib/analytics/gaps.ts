/** What the files do not say. Nothing below is assumed: each gap is reported with what it stops and what is done instead. */
import type { Datasets } from "../types";

export interface Gap {
  id: string;
  missing: string;
  effect: string;
  instead: string;
}

/** One symbol per source that holds money; "" for a source that never says which currency it is. */
export const currenciesIn = (data: Datasets) => {
  const sources = [data.transactions, data.products.filter((p) => p.listPrice !== null)].filter((rows) => rows.length);
  return [...new Set(sources.flatMap((rows) => {
    const stated = [...new Set(rows.map((r) => r.currency ?? "").filter(Boolean))];
    return stated.length ? stated : [""];
  }))];
};

export function dataGaps(data: Datasets, derived: string[], chosen = ""): Gap[] {
  const { feedback, transactions, products, suppliers } = data;
  const gaps: Gap[] = [];
  const gap = (id: string, missing: string, effect: string, instead: string) => gaps.push({ id, missing, effect, instead });
  const none = (rows: unknown[], filled: unknown[]) => rows.length > 0 && filled.length === 0;
  if (!feedback.length && !transactions.length) return gaps;

  if (!feedback.length) gap("feedback", "Consumer feedback", "Nothing can be said about what people think.", "Only the purchase records are described.");
  if (!transactions.length) gap("purchases", "Purchase records", "Spend, volumes, price changes and exposure cannot be calculated.", "Findings come from the feedback: trends, availability and repeated complaints.");

  const records = [...feedback, ...transactions];
  const located = records.filter((r) => r.location);
  if (!located.length) gap("locations", "Locations", "Sites cannot be compared, and a local problem cannot be told from a general one.", "All records are analysed together.");
  else if (located.length < records.length * 0.8) gap("locations_partial", `Location on ${records.length - located.length} of ${records.length} records`, "Site comparisons cover only part of the records.", "Those records still count in every other figure.");

  if (derived.includes("Product Catalogue")) gap("catalogue", "Product catalogue", "No categories or list prices, so no alternatives or category comparison.", "Products are taken from the names and codes in the records.");
  else if (none(products, products.filter((p) => p.category || p.subcategory))) gap("categories", "Product categories", "Alternatives within a category cannot be proposed.", "Each product is analysed on its own.");

  if (!suppliers.length || !products.some((p) => p.supplierId)) gap("suppliers", "Which supplier provides each product", "Findings cannot be attributed to a supplier.", "Findings stay at product level.");
  else if (derived.includes("Supplier Master")) gap("supplier_list", "Supplier list", "No country or approval status for suppliers.", "Supplier names are taken from the purchase records.");

  if (none(feedback, feedback.filter((f) => f.rating !== null))) gap("ratings", "Ratings", "Satisfaction cannot be measured on a scale.", "Sentiment is estimated from the words alone.");
  if (none(feedback, feedback.filter((f) => f.comment))) gap("comments", "Comment text", "The reasons behind a rating are unknown.", "Sentiment is taken from the rating alone.");

  const currencies = currenciesIn(data);
  const stated = currencies.filter(Boolean);
  // a symbol the reader chose is a label for files that name none; nothing is converted
  if (chosen && !stated.length) gap("currency", `Which currency the files use (labelled ${chosen.trim()} by you)`, "The files do not say which currency the figures are in.", `Amounts carry the symbol you chose (${chosen.trim()}) as a label only; nothing is converted.`);
  else if (currencies.includes("")) gap("currency", "Currency of the amounts", "It is not known which currency the figures are in.", "Amounts are shown without a symbol.");
  else if (stated.length > 1) gap("currency_mixed", "A single currency", `The files use ${stated.join(" and ")}. Totals that add them are not comparable.`, "Amounts are shown without a symbol and nothing is converted.");
  return gaps;
}
