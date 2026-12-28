# Validation

## Method

`scripts/generate-data.ts` (fixed seed) plants known patterns in otherwise random data. `validation/expected_scenarios.json` states what should be found. The engine never reads that file. `tests/engine.test.ts` compares the two and also caps the total number of findings, so the engine cannot pass by flagging everything.

This shows that the rules find what was planted. It does **not** show accuracy on real data: the same author wrote the data and the rules.

## Dataset

1,500 feedback rows (12 exact duplicates), 102 catalogue rows (2 duplicate records), 25 suppliers, 5,000 transactions (16 exact duplicates, 24 without a supplier, 6 with an unknown supplier), 12 sites in 3 regions, December 2025 to November 2026.

## Expected and actual (2026-12-12)

| Key | Planted | Found | Score, confidence |
|---|---|---|---|
| S1 | Lasagne negative feedback rises | 11% to 81%, 8 locations | 98 high, high confidence |
| S1b | Lasagne volume rises too | volume +50%, negative +70 points | 96 high, high |
| S2 | Oat drink availability | 19 complaints in 6 months, 3 alternatives | 86 medium, high |
| S3 | Wrap price up, rating down | price +16.0%, 15.7% above the median change of its category (0.8.0), rating 4.2 to 2.7 | 78 medium, medium |
| S4 | Yoghurt volume and complaints rise | volume +55%, negative +67 points | 87 medium, high |
| S5 | SUP-007 quality complaints across categories | 4 of 4 products, 4 categories | 95 high, high |
| S6 | Turkey supplier mismatch | 81% of purchases name another supplier | 70 medium, medium |
| S7 | Caesar salad worse at Riverside | 81% against 8% elsewhere | 74 medium, high |
| S8 | Duplicates | 2 catalogue records, 28 rows | 36 low, high |
| S9 | Missing or unknown suppliers | 2 products, 123 purchase records | 44 low, high |

Also reported: the Yoghurt quality signal (88, medium) that accompanies S4, and 12 feedback records that cannot be linked, 3 of them with a suggested product. Total: 12 findings (3 high, 6 medium, 3 low). Data quality score 99. Coverage 99%.

The 123 purchase records without a supplier are blank or unknown values planted in the file plus the purchases of the 2 products that have no supplier.

Since 0.8.0 the price rule compares a product's rise with the median price change of its category over the same months (of all products when the category has fewer than five), so a rise every product shares raises no signal (`tests/price.test.ts`).

Priority thresholds (high 90 or more, medium 65 or more) were set on this dataset so that the list actually ranks. They need tuning with domain owners.

## Public review data

To try real wording rather than generated phrases, the app was also run locally on a public research dataset of product reviews: Amazon Reviews 2023, Grocery category, published by the McAuley Lab (University of California San Diego). That data is not included in this repository and is never committed (`real-data/` is ignored by git). It has no procurement records, so it exercises import, classification and the consumer pages, not the cross-source rules.

## Limitations

- The classifier is keyword rules (English, with common Portuguese, Spanish and French words). Sarcasm, mixed opinions and other wording will be misread. Its agreement with ratings on the synthetic data is high because the comments were generated from a limited set of phrases.
- Thresholds were chosen on this dataset and need tuning with domain owners.
- Several tests are run without multiple-comparison correction, so some real-data signals would be chance.
- Feedback is voluntary and uneven between sites.
- No delivery, batch, inspection, stock, waste or contract data.
