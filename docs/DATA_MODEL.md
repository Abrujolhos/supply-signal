# Data model

Types are in `src/lib/types.ts`. Every record keeps `source {file, row}`.

| Entity | Key | Links |
|---|---|---|
| Product | product id | supplier id |
| Supplier | supplier id | |
| Transaction | transaction id | product, supplier |
| Feedback | feedback id | product (id or name) |

## Match

`{ targetId, method, confidence, suggestion? }`

| Method | Confidence | Rule |
|---|---|---|
| exact_id | 1.00 | identical identifier |
| normalised_id | 0.97 | identical after removing formatting |
| user_confirmed | 0.95 | a person accepted a suggestion |
| exact_name | 0.90 | identical normalised name, no identifier |
| none | | a similar name is suggested from 0.62 and never linked automatically; names with different numbers (pack sizes) are not suggested |

## Finding

`id` (stable for the same data), type, title, description, priority and score, confidence and its factors, products, suppliers, locations, categories, period, `facts`, `observations`, `interpretation`, `actions`, `implications`, `limitations`, `evidence` (row indexes into feedback, transactions, products), spend in scope, alternatives, and for price findings `price` (unit price before and after, change, median change of the category or of all products, excess over it, amount paid above it per unit, peers compared).

## Financial Impact

Computed on the page, never stored as a fact: `analytics/impact.ts` takes a finding, the analysis and the reader's assumptions (`loss`, `costAct`, `costInvestigate`, `monthsInvestigate`, `monthsDefer`, `switching`, `probability` by confidence, `horizon`, `actionLag`, `recovery`) and returns facts from purchases, one figure per decision with its formula, and the inputs any figure is missing. The inputs are kept with the session's work.

## Review

`{ status: open | confirmed | dismissed | investigating, note, updatedAt }`, keyed by finding id.

## Data quality score

Completeness of key fields 30%, valid rows 20%, uniqueness 20%, feedback linked to a product 15%, purchases linked to a supplier 15%.
