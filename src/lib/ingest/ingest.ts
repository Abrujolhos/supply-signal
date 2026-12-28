import type { DatasetKind, Feedback, Product, Supplier, Transaction } from "../types";
import { autoMap, SCHEMAS, type ColumnMap } from "./schema";
import { detectType, parseDate, currencyOf, parseNumber, writtenMonthFirst, type ColumnType } from "./values";
import type { RawTable } from "./read";

type AnyRecord = Feedback | Product | Supplier | Transaction;

export interface IngestResult {
  kind: DatasetKind;
  fileName: string;
  headers: string[];
  types: Record<string, ColumnType>;
  mapping: ColumnMap;
  totalRows: number;
  records: AnyRecord[];
  rejected: { row: number; reason: string; values: Record<string, string> }[];
  /** 1-based row numbers of exact duplicates, excluded from analysis. */
  duplicates: number[];
  missing: Record<string, number>;
  warnings: string[];
  errors: string[];
  preview: Record<string, string>[];
}

export function ingestTable(table: RawTable, kind: DatasetKind, override?: ColumnMap): IngestResult {
  const mapping = override ?? autoMap(table.headers, kind);
  const result: IngestResult = {
    kind,
    fileName: table.fileName,
    headers: table.headers,
    types: Object.fromEntries(table.headers.map((h) => [h, detectType(table.rows.map((r) => r[h] ?? ""))])),
    mapping,
    totalRows: table.rows.length,
    records: [],
    rejected: [],
    duplicates: [],
    missing: {},
    warnings: [...table.warnings],
    errors: [],
    preview: table.rows.slice(0, 8),
  };
  const has = (key: string) => Boolean(mapping[key]?.column);
  const fail = (message: string) => {
    result.errors.push(message);
    return result;
  };

  const unmapped = SCHEMAS[kind].filter((s) => s.required && !has(s.key));
  if (unmapped.length) return fail(`Required columns not mapped: ${unmapped.map((s) => s.label).join(", ")}.`);
  if ((kind === "transactions" || kind === "feedback") && !has("productId") && !has("productName"))
    return fail("Required: map a Product ID or a Product name column.");
  if (kind === "transactions" && !has("unitPrice") && !has("amount"))
    return fail("Required: map a Unit price or a Total amount column.");
  if (kind === "feedback" && !has("comment") && !has("rating")) return fail("Required: map a Comment or a Rating column.");

  // ratings on a 0-10 or 0-100 scale are brought back to 1-5
  let ratingMax = 5;
  if (kind === "feedback" && has("rating")) {
    for (const r of table.rows) ratingMax = Math.max(ratingMax, parseNumber(r[mapping.rating.column] ?? "") ?? 0);
    if (ratingMax > 5) result.warnings.push(`Ratings go up to ${ratingMax}; rescaled to 1-5.`);
  }
  const ratingScale = ratingMax > 10 ? 100 : ratingMax > 5 ? 10 : 5;

  const monthFirst = has("date") && writtenMonthFirst(table.rows.map((r) => r[mapping.date.column] ?? ""));
  if (monthFirst) result.warnings.push("Dates are read as month/day/year, as some of them can only be read that way.");

  const seenRows = new Set<string>();
  const seenIds = new Set<string>();
  let badNumbers = 0;

  // the currency is named by its own column, by the cell or by the heading of the money column
  const currencyColumn = table.headers.findIndex((h) => /^(currency|moeda|devise|moneda)$/i.test(h.trim()));
  const currencyIn = (row: Record<string, string>, ...columns: string[]) =>
    currencyOf(row[table.headers[currencyColumn]] ?? "") || columns.map((c) => currencyOf(row[c] ?? "") || currencyOf(c)).find(Boolean) || "";

  table.rows.forEach((raw, i) => {
    const row = i + 1;
    const get = (key: string) => String((mapping[key]?.column && raw[mapping[key].column]) || "").trim();
    const reject = (reason: string) => {
      result.rejected.push({ row, reason, values: raw });
    };

    const signature = table.headers.map((h) => String(raw[h] ?? "").trim()).join("\u0001");
    if (seenRows.has(signature)) {
      result.duplicates.push(row);
      return;
    }
    seenRows.add(signature);

    const source = { file: table.fileName, row };
    let record: AnyRecord;

    if (kind === "products" || kind === "suppliers") {
      if (!get("id")) return reject("Missing identifier");
      if (!get("name")) return reject("Missing name");
      if (seenIds.has(get("id"))) return reject(`Identifier ${get("id")} already used by an earlier row`);
      seenIds.add(get("id"));
      record =
        kind === "products"
          ? {
              id: get("id"),
              name: get("name"),
              category: get("category"),
              subcategory: get("subcategory"),
              supplierId: get("supplierId"),
              listPrice: parseNumber(get("listPrice")),
              currency: currencyIn(raw, mapping.listPrice?.column ?? ""),
              status: get("status"),
              source,
            }
          : { id: get("id"), name: get("name"), country: get("country"), status: get("status"), source };
    } else {
      const date = parseDate(get("date"), monthFirst);
      if (!date) return reject(get("date") ? `Unreadable date "${get("date")}"` : "Missing date");
      const productId = get("productId");
      const productName = get("productName");
      if (kind === "transactions") {
        if (!productId && !productName) return reject("Missing product reference");
        const quantity = parseNumber(get("quantity"));
        if (quantity === null || quantity <= 0) return reject("Missing or non-positive quantity");
        let unitPrice = parseNumber(get("unitPrice"));
        let amount = parseNumber(get("amount"));
        if (unitPrice === null && amount !== null) unitPrice = amount / quantity;
        if (amount === null && unitPrice !== null) amount = unitPrice * quantity;
        if (unitPrice === null || amount === null || unitPrice < 0) return reject("Missing or invalid price");
        record = {
          id: get("id") || `row-${row}`,
          date,
          productId,
          productName,
          supplierId: get("supplierId"),
          supplierName: get("supplierName"),
          location: get("location"),
          region: get("region"),
          quantity,
          unitPrice,
          amount: Math.round(amount * 100) / 100,
          currency: currencyIn(raw, mapping.amount?.column ?? "", mapping.unitPrice?.column ?? ""),
          source,
        };
      } else {
        const comment = get("comment");
        let rating = parseNumber(get("rating"));
        if (get("rating") && rating === null) badNumbers++;
        if (rating !== null && ratingScale !== 5) rating = Math.max(1, (rating / ratingScale) * 5);
        if (rating !== null && (rating < 0 || rating > 5)) rating = null;
        if (!comment && rating === null) return reject("No comment and no rating");
        record = {
          id: get("id") || `row-${row}`,
          date,
          location: get("location"),
          region: get("region"),
          productId,
          productName,
          rating,
          comment,
          channel: get("channel"),
          source,
        };
      }
    }

    for (const spec of SCHEMAS[kind]) {
      if (has(spec.key) && !get(spec.key)) result.missing[spec.key] = (result.missing[spec.key] ?? 0) + 1;
    }
    result.records.push(record);
  });

  // a table read from page positions can go wrong: better nothing than wrong figures
  if (/\.pdf( · table \d+)?$/i.test(table.fileName) && result.rejected.length > table.rows.length * 0.2) {
    result.records = [];
    return fail(`The table in this PDF could not be read reliably (${result.rejected.length} of ${table.rows.length} rows failed). Export the data as Excel or CSV.`);
  }
  if (badNumbers) result.warnings.push(`${badNumbers} ratings were not numbers and were ignored.`);
  if (result.duplicates.length) result.warnings.push(`${result.duplicates.length} exact duplicate rows excluded from analysis.`);
  if (result.rejected.length) result.warnings.push(`${result.rejected.length} rows rejected; see the reasons below.`);
  return result;
}
