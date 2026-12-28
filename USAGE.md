# Using Supply Signal

## A five-minute walkthrough with the examples

The folder `examples/` holds four small fictional sets, one story each. Start with the first.

| Set | Story | What you should see |
|---|---|---|
| `example-1-quality-drop` | Complaints about a Vegetable Lasagne jump from September to November while purchases keep growing | A rising-complaints signal for the lasagne; a warning that purchases grow as feedback worsens |
| `example-2-stock-outs` | Visitors keep finding the Oat Drink sold out; a comparable Soy Drink is well rated | Recurring availability complaints, with an alternative product |
| `example-3-price-up` | The Chicken Wrap's purchase price rises while ratings fall | Price up, satisfaction down |
| `example-4-one-site` | A salad is rated far worse at one campus; Excel files with other column names, repeated rows and missing supplier codes | A location issue; data quality findings |

1. **Data Room.** Drop the four files of `examples/example-1-quality-drop`, or press the **Quality drops** button (on the welcome screen, or in the Data Room while nothing is loaded). Each source shows imported, rejected and duplicate counts.
2. **Overview.** The headline figures, what people feel, the top insights and the trend.
3. **Intelligence Findings.** Open the lasagne finding: facts, statistical observations, interpretation, next steps, limits, confidence factors and the source rows. **What happens next** compares doing nothing, acting now and acting late.
4. **Decide.** Confirm finding, Needs investigation or Dismiss, with a note.
5. **Financial Impact.** What each decision could be worth, from the procurement records and the assumptions you set.
6. **Executive Brief.** Export as PDF or Excel, or print.
7. **New analysis** in the side bar clears everything; try the next example.

## Every step in detail

1. **Load data.** "Load demo dataset", or drop your own Excel, CSV, PDF or Word files in the Data Room. Each fresh open of the app starts empty; a reload keeps your work. After a load the steps (read, match, classify, detect) are shown with what they found, then the Overview fills in.
2. **Check the import.** Each source shows imported, rejected and duplicate counts. Open a source to see column mapping, detected types, missing values, a preview and excluded row numbers. Change a mapping and the analysis is recomputed.
3. **Resolve suggestions.** A weak name match is only suggested. Link it or leave it unmatched.
4. **Read consumer signals.** Filter by period, region, location, category, supplier or product. Click a month, topic, product or location to narrow every panel.
5. **Connect sources.** In Cross-Source Links choose a supplier, then select a product to see feedback share and spend over time.
6. **Investigate findings.** Open a finding, read the four layers, the limitations and the confidence factors, then open the underlying rows.
7. **Look ahead.** "What happens next" on a finding compares doing nothing, acting now and acting late. Move the three sliders to test your own assumptions. It is a scenario from the recent trend, not a prediction.
8. **Record your judgement.** Confirm, Needs investigation or Dismiss, with a note. Dismissed findings leave the brief's narrative and are listed separately.
9. **Compare and decide.** The Decision Workspace compares up to four products and shows exposure (spend on flagged products, not a saving or a loss).
   **Financial Impact** puts an amount on each decision for every open finding: act now, investigate first, defer, dismiss, or change supplier or product. Facts come from purchase records; set the loss factor and the costs yourself on the right. A figure with a missing input says what it needs. Without purchase records you may type a monthly spend; every figure from it is marked "your assumption". Findings on the same product are not added together.
10. **Suppliers.** Each supplier's comments, negative share over time, complaint themes and open findings. Use the search box at the top to jump to a product, supplier or finding.
11. **Report.** Executive Brief: export PDF, export Excel with evidence, or print.
12. **New analysis.** The button in the side bar deletes the loaded files, decisions and earlier AI answers, ready for another set. HQ Control keeps its activity log, settings and reports.

## Expected columns

Names are matched flexibly and can be remapped.

| Source | Fields |
|---|---|
| Consumer feedback | feedback id, date, location, region, product id, product name, rating, comment, channel |
| Product catalogue | product id, product name, category, subcategory, supplier id, list price, status |
| Supplier master | supplier id, name, country, status |
| Procurement transactions | transaction id, date, product id, product name, supplier id, supplier name, location, region, quantity, unit price, amount |

## Currency

When the files name a currency (a currency column, a symbol in the cells or "EUR", "USD", "GBP" in a heading), it is shown. When none does, a **Currency** selector appears in the top bar: None, EUR, USD, GBP, CHF or BRL. It is a label only and converts nothing. Files with more than one currency show amounts without a symbol.

## Your own files
Only consumer feedback is required. A product catalogue, supplier master and purchase records add categories, suppliers and spend; when they are missing, products and suppliers are read from the other records and the screen says so.

Accepted: Excel (every sheet), CSV, TSV, ODS, PDF and Word (.docx), up to 25 MB, including titles above the table and ANSI-encoded CSV. Column headings and comment keywords in English are recognised, with common Portuguese, Spanish and French equivalents.

**PDF and Word.** Tables are read directly on this computer, with the headings in the first row of the table. A document written as running text shows **Read it with AI**: a model copies the comments out of it (each needs a date and a product). Scanned pages cannot be read.

**Your own model.** AI & Integrations, **Use your own model**: choose the service or type its address, give the model id and the key, press **Save and test**.

Before your own data is sent to a cloud model the application asks ("Allow AI analysis"), and asks again after "New analysis". Several files or sheets of one source with the same headings are read as one table.
