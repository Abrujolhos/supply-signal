import type { PriceBenchmark } from "./analytics/price";

export type DatasetKind = "feedback" | "products" | "suppliers" | "transactions";

export const DATASET_KINDS: DatasetKind[] = ["feedback", "products", "suppliers", "transactions"];

export const DATASET_LABELS: Record<DatasetKind, string> = {
  feedback: "Consumer Feedback",
  products: "Product Catalogue",
  suppliers: "Supplier Master",
  transactions: "Procurement Transactions",
};

/** Where a record came from. Every record keeps this so findings stay traceable. */
export interface SourceRef {
  file: string;
  row: number; // 1-based data row, header excluded
}

export interface Product {
  /** Symbol named by the file for its amounts; empty or absent when it names none. */
  currency?: string;
  id: string;
  name: string;
  category: string;
  subcategory: string;
  supplierId: string;
  listPrice: number | null;
  status: string;
  source: SourceRef;
}

export interface Supplier {
  id: string;
  name: string;
  country: string;
  status: string;
  source: SourceRef;
}

export interface Transaction {
  /** Symbol named by the file for its amounts; empty or absent when it names none. */
  currency?: string;
  id: string;
  date: string; // ISO yyyy-mm-dd
  productId: string;
  productName: string;
  supplierId: string;
  supplierName: string;
  location: string;
  region: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  source: SourceRef;
}

export interface Feedback {
  id: string;
  date: string;
  location: string;
  region: string;
  productId: string;
  productName: string;
  rating: number | null; // normalised to 1..5
  comment: string;
  channel: string;
  source: SourceRef;
}

export interface Datasets {
  feedback: Feedback[];
  products: Product[];
  suppliers: Supplier[];
  transactions: Transaction[];
}

export type Sentiment = "positive" | "neutral" | "negative";

export type Topic =
  | "quality"
  | "taste_texture"
  | "availability"
  | "price_value"
  | "service"
  | "other";

export const TOPIC_LABELS: Record<Topic, string> = {
  quality: "Quality & freshness",
  taste_texture: "Taste & texture",
  availability: "Availability",
  price_value: "Price & value",
  service: "Service",
  other: "Other",
};

export type MatchMethod =
  | "exact_id"
  | "normalised_id"
  | "exact_name"
  | "user_confirmed"
  | "none";

export interface Match {
  targetId: string; // "" when unmatched
  method: MatchMethod;
  confidence: number; // 0..1
  /** Best candidate that was too weak to link automatically. */
  suggestion?: { targetId: string; score: number };
}

export interface LinkedFeedback extends Feedback {
  match: Match;
  sentiment: Sentiment;
  sentimentBasis: "text" | "rating" | "text+rating" | "none";
  topics: Topic[];
  matchedTerms: string[];
}

export interface LinkedTransaction extends Transaction {
  productMatch: Match;
  supplierMatch: Match;
}

export interface LinkedProduct extends Product {
  supplierMatch: Match;
  /** Set when this record duplicates another catalogue record. */
  duplicateOf: string;
}

export type Level = "high" | "medium" | "low";

export type FindingType =
  | "quality_signal"
  | "availability_substitution"
  | "price_value"
  | "procurement_exposure"
  | "supplier_signal"
  | "location_issue"
  | "supplier_link_conflict"
  | "data_quality";

export const FINDING_TYPE_LABELS: Record<FindingType, string> = {
  quality_signal: "Product quality signal",
  availability_substitution: "Substitution opportunity",
  price_value: "Price and value signal",
  procurement_exposure: "Procurement exposure",
  supplier_signal: "Supplier-related signal",
  location_issue: "Location-specific issue",
  supplier_link_conflict: "Supplier link to validate",
  data_quality: "Data quality issue",
};

export interface Finding {
  id: string; // stable across runs on the same data
  type: FindingType;
  title: string;
  description: string;
  priority: Level;
  priorityScore: number;
  confidence: Level;
  confidenceFactors: string[];
  productIds: string[];
  supplierIds: string[];
  locations: string[];
  categories: string[];
  period: { from: string; to: string };
  facts: string[];
  observations: string[];
  interpretation: string;
  actions: string[];
  implications: string[];
  limitations: string[];
  evidence: {
    feedbackRows: number[]; // indexes into linked feedback
    transactionRows: number[]; // indexes into linked transactions
    productRows: number[]; // indexes into linked products
  };
  exposureSpend: number; // spend in the finding's window, in the currency of the files
  alternatives?: Alternative[];
  /** Price findings: the rise set against the median change of comparable products. */
  price?: PriceBenchmark;
}

export interface Alternative {
  productId: string;
  name: string;
  supplierId: string;
  feedbackCount: number;
  negativeShare: number;
  avgRating: number | null;
  avgUnitPrice: number | null;
}

export type ReviewStatus = "open" | "confirmed" | "dismissed" | "investigating";

export interface Review {
  status: ReviewStatus;
  note: string;
  updatedAt: string;
}
