import type { Finding, FindingType } from "../types";

/**
 * AI interpretation layer. It only words what the deterministic engine has
 * already established: it receives a computed draft and returns text.
 *
 * The bundled implementation uses fixed templates, so no model, key or network
 * is needed. A future LLM adapter implements the same interface and must receive
 * aggregated facts only, never raw uploaded records.
 */
export interface Narration {
  interpretation: string;
  implications: string[];
  actions: string[];
}

export type Draft = Omit<Finding, "interpretation" | "implications" | "actions">;

export interface Narrator {
  id: string;
  narrate(draft: Draft): Narration;
}

const TEMPLATES: Record<FindingType, Narration> = {
  quality_signal: {
    interpretation:
      "Potential product quality issue. The data does not identify a cause.",
    implications: [
      "Consumer experience may continue to deteriorate if the underlying cause persists.",
      "Current procurement commitments for this product may warrant review.",
    ],
    actions: [
      "Read the recent comments and check for a common batch, recipe or delivery window.",
      "Ask the site teams to run a tasting and receiving check.",
      "Raise the pattern with the linked supplier as a question to investigate, not a conclusion.",
    ],
  },
  availability_substitution: {
    interpretation:
      "Recurring availability complaints suggest demand is not being met. This could stem from supply, ordering levels or site replenishment; the data cannot separate these.",
    implications: [
      "Unmet demand may lower satisfaction and shift purchases elsewhere.",
      "An alternative in the same subcategory could reduce exposure, subject to specification and contract checks.",
    ],
    actions: [
      "Compare order quantities with deliveries for the affected locations.",
      "Confirm fill rate with the linked supplier.",
      "Assess the listed alternatives for nutrition, allergen, price and contract fit.",
    ],
  },
  price_value: {
    interpretation:
      "Purchase price and consumer satisfaction moved in opposite directions. This is a correlation: the data does not show that consumers saw or reacted to the purchase price.",
    implications: [
      "Value perception may be at risk if price changes reach the shelf.",
      "The product may be a candidate for price review or renegotiation.",
    ],
    actions: [
      "Check whether the shelf price changed over the same period.",
      "Review the price history and contract indexation with the supplier.",
      "Compare unit price with alternatives in the same subcategory.",
    ],
  },
  procurement_exposure: {
    interpretation:
      "Purchase volume is growing while consumer feedback worsens. If the signal is confirmed, the amount of spend exposed to it is increasing.",
    implications: [
      "A larger share of spend is tied to a product with deteriorating feedback.",
      "Waste or returns may increase if demand falls after orders are placed.",
    ],
    actions: [
      "Review forward orders before the next ordering cycle.",
      "Confirm whether the volume increase was planned (promotion, menu change).",
      "Monitor feedback weekly until the signal is resolved.",
    ],
  },
  supplier_signal: {
    interpretation:
      "Potential association: several products linked to this supplier show recurring quality complaints. The products could also share sites, handling or storage, so this is a signal requiring investigation.",
    implications: [
      "If a common factor exists, it could affect other products from the same source.",
      "Supplier performance conversations should be based on verified checks, not feedback alone.",
    ],
    actions: [
      "Request delivery, temperature and non-conformance records for the affected products.",
      "Compare the same products across sites to rule out local handling.",
      "Agree a joint quality review with the supplier before any commercial action.",
    ],
  },
  location_issue: {
    interpretation:
      "The same product is rated very differently at one location. Local preparation, storage or service are possible contributing factors; insufficient evidence to choose between them.",
    implications: [
      "A local operational issue may be affecting experience without affecting other sites.",
      "Supplier-level action would be premature until local causes are checked.",
    ],
    actions: [
      "Ask the site manager to review storage, preparation and serving routines.",
      "Compare delivery records for this location with the others.",
      "Re-check feedback for this location after corrective steps.",
    ],
  },
  supplier_link_conflict: {
    interpretation:
      "The catalogue and the purchase records name different suppliers. Any supplier attribution for this product requires validation before it is used.",
    implications: [
      "Supplier-level analysis for this product may point at the wrong party.",
      "Catalogue master data may be out of date, or off-contract buying may be occurring.",
    ],
    actions: [
      "Confirm the contracted supplier for this product.",
      "Correct the catalogue or review the procurement route.",
    ],
  },
  data_quality: {
    interpretation: "Master data gaps reduce how much of the activity can be traced, and therefore how far other findings can be relied on.",
    implications: ["Findings may understate the true scale where records cannot be linked."],
    actions: ["Fix the records at source and re-import.", "Add validation rules to the upstream system."],
  },
};

export const templateNarrator: Narrator = {
  id: "templates-1.0",
  // no sentence may mention a purchase, a site or a supplier that the records do not hold
  narrate: (draft) => {
    const has = { purchases: draft.evidence.transactionRows.length > 0, sites: draft.locations.length > 0, supplier: draft.supplierIds.length > 0, alternatives: Boolean(draft.alternatives?.length) };
    const base = TEMPLATES[draft.type];
    if (draft.type === "quality_signal")
      return {
        interpretation: draft.locations.length > 1 ? "Potential product quality issue. The rise is visible in several locations, which makes a purely local explanation less likely, but the data does not identify a cause." : base.interpretation,
        implications: [base.implications[0], ...(has.purchases ? [base.implications[1]] : [])],
        actions: [
          base.actions[0],
          has.sites ? base.actions[1] : "Run a tasting and receiving check on current stock.",
          ...(has.supplier ? [base.actions[2]] : []),
        ],
      };
    if (draft.type === "availability_substitution")
      return {
        interpretation: "Recurring availability complaints suggest demand is not being met. This could stem from supply, ordering or replenishment; the data cannot separate these.",
        implications: [base.implications[0], ...(has.alternatives ? [base.implications[1]] : [])],
        actions: [
          has.purchases ? (has.sites ? base.actions[0] : "Compare order quantities with deliveries.") : "Obtain order and delivery records, which are not in this data.",
          ...(has.supplier ? [base.actions[1]] : []),
          ...(has.alternatives ? [base.actions[2]] : ["Check which alternative products could cover the demand."]),
        ],
      };
    if (draft.type === "supplier_signal" && !has.sites)
      return {
        interpretation: "Potential association: several products linked to this supplier show recurring quality complaints. The products could also share handling or storage, so this is a signal requiring investigation.",
        implications: base.implications,
        actions: base.actions.filter((a) => !a.includes("across sites")),
      };
    return base;
  },
};
