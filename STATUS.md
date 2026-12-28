# Status (2026-12-28, version 0.9.0)

This file is the source of truth for what works. It takes precedence over roadmap documents.

## Verified

| Area | Evidence |
|---|---|
| Ingestion, matching, classification, detectors, brief, Excel/PDF builders, HQ metrics | `npm test`: 155 unit tests, plus the MCP test (0.9.0) |
| Planted demo scenarios are computed by the engine | `tests/engine.test.ts` against `validation/expected_scenarios.json` |
| Full demo journey, PDF and XLSX download, review saved across reload | `npm run e2e` |
| Visible filters, dismissed findings left out of counts, suggested links need confirmation | `npm run e2e` |
| Guided demo (6 steps), own files with unusual column names and bad rows, XLSX import | `npm run e2e` |
| No console errors, no external requests from the pages, with the production security headers | `npm run e2e` |
| The four example sets show exactly their story, loaded by button or dropped as files | `tests/examples.test.ts`, `e2e/examples.spec.ts` |
| Scenarios: order, limits, assumptions | `tests/forecast.test.ts` |
| Model routing, fallbacks and answer checks | `tests/ai-router.test.ts` |
| MCP server with a real client | `tests/mcp.test.ts` |
| AI pages, and deterministic text when there is no key | `e2e/ai.spec.ts` |
| Own files: feedback alone, other headings, clear and load another set, consent before cloud AI | `tests/own-files.test.ts`, `e2e/own-files.spec.ts` |
| Own CSV files in another language (ANSI, no catalogue) summarised by a live free model | Manual browser run, 2026-12-12 |
| PDF and Word tables, wrapped cells in three alignments, PDFs printed by a browser | `tests/documents.test.ts`, `e2e/documents.spec.ts`, manual run |
| A PDF of running text read by a live model; a service typed in by hand answering | Manual browser run, 2026-12-13 |
| Real models on the demo data (2026-12-12; raw answers not kept, re-run with `npm run ai:eval`) | [docs/AI_EVALUATION.md](docs/AI_EVALUATION.md) |
| No horizontal page scroll at 390 px | `npm run e2e` |
| Guided demo survives a reload and follows the browser back button | `npm run e2e` |
| No WCAG A/AA violation detected by axe on any page | `e2e/a11y.spec.ts` (automated rules only) |
| Fresh open is empty; a reload keeps files, reviews, filters and currency label; a second tab does not wipe the first; other sessions' work removed after 12 hours, never that of a tab still open (Web Locks) | `tests/session.test.ts`, `e2e/session-impact.spec.ts` |
| Live fill after a load: real steps, then sections and counting figures; about 3.3 s from click to complete screen (measured); none with reduced motion | `e2e/session-impact.spec.ts` |
| Currency label only when no file names a currency; never over a named one; mixed unchanged | `tests/currency.test.ts`, `e2e/session-impact.spec.ts` |
| Financial Impact: facts from purchases, decisions from the scenario series, no figure without its inputs, typed spend labelled, no total; switch priced only against a vetted alternative; out-of-range values flagged, reset clears all fields; amounts up to 1e9 never overlap | `tests/impact.test.ts`, `e2e/session-impact.spec.ts` |
| Price signal against the category's median price change; a shared rise, or a price that fell, raises no signal | `tests/price.test.ts` |
| Five local folders of public review data (and one with simulated procurement records) loaded through the interface: no console error. The data is not in the repository | Manual Playwright run, 2026-12-13 (0.8.0) |
| What the files do not hold is reported, never filled in | `tests/gaps.test.ts`, `tests/invented.test.ts` |
| Changes and supplier order only where comparable | `tests/headline.test.ts` |
| Chromium: 24 browser tests (0.9.0). Firefox and WebKit: 19 each on 0.6.0 | `npx playwright test --browser=firefox` (or `webkit`) |
| Desktop icon: opens the app window, closing it stops the server | Manual launch on Windows 10, 2026-12-12 |
| Types and lint | `npm run typecheck`, `npm run lint` |
| Production build (static export) | `npm run build` |
| Branding read from `branding.json`, invalid values fall back to the default | `tests/branding.test.ts`; screenshots of the default build in `docs/images` |

Version 0.9.0. `npm run e2e` runs Chromium. The 0.9.0 release zip was extracted, started and answered on `/api/health` on 2026-12-28; the 0.8.0 zip was also driven in a browser on 2026-12-13.

## Not verified

- Firefox and WebKit with the 0.7.0 design, the 0.8.0 changes and the 0.9.0 palette.
- A brand other than the default, beyond the unit test: change `branding.json`, rebuild and look before relying on it.
- Financial Impact formulas are shown on the page and described in [USAGE](USAGE.md); the loss factor, costs and probabilities are the reader's assumptions and were never checked against real outcomes.
- A tab the browser discarded to save memory holds no lock; if its work is older than 12 hours, another tab's cleanup removes it and it reopens empty. Browsers without Web Locks rely on the 12-hour rule alone.
- The local public review data was not rerun through the interface after the 0.8.0 review fixes (the price change only removes findings; the 0.8.0 run had none from the simulated purchases).
- The currency label lives in the browser; the local API and MCP analyse the folder's files without it.
- Mixed currencies are only kept apart on the Overview and Suppliers pages.

- The zip on a second computer, in particular a company laptop that may block scripts or unsigned downloads.
- Whether the scenarios match what really happens: the method and its speed of recovery are assumptions, never tested on real history.
- Safari on Apple hardware (only the WebKit engine on Windows) and real phones.
- Screen reader pass. Only automated accessibility rules were run.
- Vercel deployment (never deployed; `vercel.json` is exercised only by the local server).
- Behaviour with real company data. Tried with synthetic files and public review data, never with a company's own.
- Whether a model's reading is right. The automatic checks only catch some errors; the evaluation set is small and written by the author.
- Files near the 25 MB limit.
- PDFs from other sources than a browser and jsPDF; merged cells, side-by-side tables and two-column page layouts.
- Anthropic, Google, Mistral, Groq and LM Studio with a real key (their addresses answer; the call shape was tested with OpenRouter).
- `npm run ai:eval` was not rerun after the classifier changes of 0.5.0.

## Not built (deliberate)

- Accounts, organisations, database, hosted or public API.
- AI, API and MCP on a static host such as Vercel: they need the local server.
