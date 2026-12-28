# Changelog

## 0.9.0 (2026-12-28)
- **Open source and white-label.** Product name, tagline, accent colour, logo and footer come from `branding.json` ([BRANDING](BRANDING.md)). The side bar, page titles, welcome screen, Executive Brief, PDF and Excel reports, local API title, desktop shortcut and release zip all read it. A missing or invalid value falls back to the default.
- **Neutral design.** A slate and grey ramp with one accent colour (default `#2d5f8b`); every accent shade is mixed from it in `globals.css`, and charts and drawings use the token instead of fixed blues. Red, green, amber and violet keep their meaning. New neutral product mark and icons.
- **Launcher.** It recognises its own server by a fixed id on `/api/health` (`{"ok": true, "app": "supply-signal", "name": ...}`), so a renamed product still starts. The root start file is now `start.cmd`; the release zip names it `Start <name>.cmd`.
- **Wording.** "Procurement" for the function: the finding is now titled "Purchases of X grow as feedback worsens", the Decision Workspace panel is "Spend exposure", and the rule-based text speaks of procurement commitments, the ordering cycle and the procurement route.
- **Documentation** for a public repository: README with screenshots, code of conduct, security policy, issue and pull request templates, branding guide, architecture diagram, usage walkthrough with the examples.
- Licence holder: "Supply Signal contributors".

## 0.8.0 (2026-12-13)
- **Opens empty.** A fresh open of the app (a new browser session or tab) shows no earlier files, findings, reviews, filters or chosen currency; a reload keeps them. The HQ activity log, bug reports and settings stay; AI settings, keys and the usage log stay with the local server as before. The work is saved under the session's own key, so a second tab never wipes the first; work of other sessions not saved for 12 hours is removed, except that of a tab still open (told by a browser lock; where the browser has no locks, the 12-hour rule alone applies).
- **Fills live.** After files or the demo set are loaded, the real steps (read, match, classify, detect) are listed with what each one found, then the Overview's figures and panels appear one after another and the headline figures count up to their value: about 3 seconds in all. With reduced motion the result shows at once. A reload never replays it.
- **Currency label.** When no file names a currency, a selector in the top bar (None, EUR, USD, GBP, CHF, BRL) sets the symbol. It is a label only: nothing is converted, and the screen says so. A currency named by the files is shown and never overridden; mixed currencies keep the earlier behaviour.
- **Financial Impact** (new page, Decisions group). One block per open finding that is not about data quality. Facts come only from purchase records: recent monthly spend and quantity, what was paid above the category's own price change, and the price of an alternative in the same subcategory that has purchases. Editable assumptions sit beside the results (loss factor, blank by default; costs of acting, investigating and switching; months to investigate and deferred; probability by confidence, 80/60/40%; the scenario recovery settings). Act now, investigate first, defer, dismiss and change supplier or product are compared over the horizon from the scenario series, each figure with its formula. A figure whose input is missing is not shown and names what is missing. Without purchase records no amount comes from the files; a monthly spend typed in is labelled "your assumption". No total is given: findings on the same product are never added together.
- **Price signal.** A product's price rise is measured against the median price change of its category over the same months (of all products when the category has fewer than five with prices in both periods), so a general price rise raises no signal. The finding states the comparison and what was paid above it.
- The welcome cover no longer scrolls sideways on phones (its wave drawing took the width of its viewBox). It matters now that every fresh open starts there.
- A filter list holding very long product names no longer widens the page (found with the public review data in the Findings, Consumer Intelligence and Decision Workspace filters).
- After an independent review of the Financial Impact page:
  - "Change supplier or product" is priced only against an alternative the finding itself vetted on feedback. Other products of the subcategory show their price as a fact, with no amount, marked "Price difference only; not like-for-like, fit and quality not assessed". The cheapest is never put forward.
  - A value out of range is no longer ignored in silence: the field says "Not used: must be between X and Y" with the value in use, and leaving it shows that value again. "Reset assumptions" clears every field. Costs and a typed monthly spend are capped at 1,000,000,000; long amounts wrap and never overlap.
  - "Dismiss" adds the price paid above the category's change over the horizon, as a separate part of the cost left in place.
  - "Investigate first" weighs the price excess avoided by P, like the cost of acting.
  - The page says the excess share of negative comments is treated as the share of the affected spend lost, an upper bound because feedback is voluntary; formulas name Σ as the sum of the monthly excess shares.
- The price signal also needs the product's own price to have risen: a price that fell less than the others raises nothing.
- Browser tests: the accessibility test reads the work from the session's key (behaviour changed by this version) and, with the phone test, covers `/impact`.

## 0.7.1 (2026-12-13)
- Long product names no longer run over the bars on Cross-Source Links, and are no longer cut off at the edge of ranking charts: the middle is shortened with an ellipsis and the full name shows on hover.

## 0.7.0 (2026-12-13)
- Licence changed to MIT; documentation set completed (AGENTS, plan, TODO, work log, audit); decisions moved to `docs/decisions/`.
- New visual design: navy navigation, search over your own files, open-findings bell, four headline figures, sentiment donut, top insights, quick actions, and a bottom bar on phones. Inter replaces Archivo.
- New Suppliers page: every supplier ordered by share of negative comments, with a profile of figures, sentiment over time, complaint themes, open findings and latest negative comments.
- Ask the Data is laid out as a conversation.
- A figure the files cannot support reads "Not in your data"; no number is filled in to complete the layout.
- Charts: wider value axis, no repeated ticks.
- After an independent review: changes compare calendar months and only when both periods have enough records; a supplier figure with no link behind it is not shown as zero; a filter that empties a figure says so; mixed currencies are not added on the Overview or the supplier profile; small samples are ranked last; dismissed findings are not listed as open.

## 0.6.2 (2026-12-13)
- Nothing missing from the files is assumed. A "What is not in your data" panel (Overview, Data Room, finding, Executive Brief) says what is absent, what therefore cannot be computed and what is done instead: purchases, locations, catalogue, categories, suppliers, ratings, comments, currency.
- Currency is read from the files; without one, amounts carry no symbol and nothing is converted.
- Spend, location and supplier columns, charts, filters and sentences appear only when the records hold them.
- After an independent review: from running text, a site, rating or date the document does not give is never kept; model facts may not bring a currency, sites or suppliers the files do not hold; data quality no longer counts columns that were never there; the API and MCP analyse whatever files the folder has; a currency is shown only when every file with money states it.
- The AI is told what is not provided. Its facts are still checked against the evidence; hypotheses, assumptions and outlook are free reasoning, set apart and labelled as the model's own.

## 0.6.1

- Removed the Architecture & Governance page from the app: architecture is described in the documentation instead.

## 0.6.0 (2026-12-13)
- PDF and Word (.docx) files: tables are read on this computer, over several pages and with wrapped cells.
- A document written as running text can be read by a model, after one click; every comment it returns must be in the document.
- "Use your own model": any OpenAI-compatible service, with presets for Anthropic, Google, Mistral, Groq and LM Studio.
- After an independent end-to-end review with public data: PDF columns read from the whitespace between data, and a table that cannot be read reliably is refused; long comments survive AI reading; a supplier signal now needs the supplier's whole range to be worse; quality score ignores files that were not loaded; dates written month first are recognised; keys are never echoed back.

## 0.5.0 (2026-12-12)
- Every AI answer is produced live; no stored answers are shipped.
- "New analysis" removes files, decisions and earlier answers.
- Own files: consumer feedback alone is enough; every sheet of a workbook; titles above the table; ANSI and UTF-16 CSV; more date formats; Portuguese, Spanish and French headings and keywords.
- One-click consent before your own data reaches a cloud model; the AI summary on the overview is then written automatically.
- Sites with a single location can raise a quality signal; files without a supplier column no longer report missing supplier references.

## 0.4.0 (2026-12-12)
- "What happens next": do nothing, act now, act late, with adjustable assumptions; also in the executive brief and in what the model is given.
- Four small example sets, buttons to load them and tests of what each must show.
- `npm run package`: a zip that runs on a Windows PC with nothing installed, with no answers prepared in advance.

## 0.3.0 (2026-12-12)
- AI layer: interpretation, narrative, questions, second opinion on comments; routing across OpenRouter, OpenAI and Ollama with automatic checks and fallbacks.
- Local REST API, MCP server, AI settings page with encrypted keys, AI usage in HQ Control.
- New visual design.
- After an independent security review: stricter answer checks, daily cap counts every paid attempt, longer limit for the local model.

## 0.2.0 (2026-12-12)
- Product logo and one-click desktop launcher (Windows).
- Guided demo survives a reload and follows the browser back button.
- Round axis ticks on ranking charts; keyboard-scrollable tables; valid definition list on the architecture page.

## 0.1.0 (2026-12-12)
First working prototype.
