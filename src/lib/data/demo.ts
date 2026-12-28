import type { DatasetKind } from "../types";

export const DATASET_FILES: Record<DatasetKind, string> = {
  feedback: "consumer_feedback.csv",
  products: "product_catalogue.csv",
  suppliers: "supplier_master.csv",
  transactions: "procurement_transactions.csv",
};

/** The small sets in ./examples, one story each. */
export const EXAMPLES = [
  { id: "example-1-quality-drop", title: "Quality drops", story: "Complaints about one dish jump while purchases grow.", ext: "csv" },
  { id: "example-2-stock-outs", title: "Keeps running out", story: "Visitors find a drink sold out again and again.", ext: "csv" },
  { id: "example-3-price-up", title: "Price up, ratings down", story: "A wrap costs more and is liked less.", ext: "csv" },
  { id: "example-4-one-site", title: "One site, messy files", story: "A salad fails at one campus. Excel files with other column names.", ext: "xlsx" },
] as const;
export type ExampleId = (typeof EXAMPLES)[number]["id"];
