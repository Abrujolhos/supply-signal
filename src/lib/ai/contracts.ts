/** Shapes shared by the browser, the local server, the API and the MCP server. */
export type AiTask = "interpret" | "brief" | "ask" | "review_comments" | "extract";
export type ProviderId = "openrouter" | "openai" | "ollama" | "custom";

export interface ChainStep {
  provider: ProviderId;
  model: string;
  enabled: boolean;
}

export interface Attempt {
  provider: ProviderId;
  model: string;
  outcome: "ok" | "skipped" | "auth" | "rate_limited" | "server_error" | "timeout" | "network" | "invalid_output" | "failed_checks";
  detail: string;
  ms: number;
}

export interface AiResult<T = unknown> {
  task: AiTask;
  data: T;
  /** "rules" when no model produced an answer that passed the checks. */
  source: "model" | "rules";
  provider: ProviderId | "rules";
  model: string;
  cached: boolean;
  attempts: Attempt[];
  ms: number;
  tokens: number;
}

export interface Interpretation {
  /** The model's own reasoning, free of the figures check and shown as such. */
  assumptions?: string[];
  outlook?: string;
  summary: string;
  hypotheses: string[];
  actions: string[];
  questions_for_supplier: string[];
}

export interface BriefNarrative {
  /** The model's own reasoning, free of the figures check and shown as such. */
  assumptions?: string[];
  outlook?: string;
  headline: string;
  paragraphs: string[];
  decisions_needed: string[];
}

export interface Answer {
  /** The model's own reasoning, free of the figures check and shown as such. */
  assumptions?: string[];
  outlook?: string;
  answer: string;
  finding_ids: string[];
  cannot_answer: boolean;
}

export interface CommentReview {
  items: { i: number; sentiment: "positive" | "neutral" | "negative"; topic: string; reason: string }[];
}

export interface Extraction {
  records: { date: string; product: string; comment: string; rating: number | null; location: string }[];
  /** Records the model wrote that are not in the document, and were left out. */
  dropped?: number;
}
