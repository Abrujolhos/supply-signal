# Supply Signal

**From consumer signals to procurement decisions.**

Supply Signal is an open-source web app that reads consumer feedback next to procurement, product and supplier records. It checks and cleans the files, links the records, runs transparent rules that look for patterns worth a closer look, and shows the rows behind every finding. A person then confirms, investigates or dismisses each one, and the app turns the result into an executive brief.

It is meant for category managers, supply and quality teams, and analysts who have these exports in separate files and want to know where to look first. It runs on one computer, in the browser. The analysis needs no account, database, network or AI key.

Status: working prototype, version 0.9.0. All demo and example data is fictional. What is verified and what is not: [STATUS.md](STATUS.md).

![Overview of the demo data](docs/images/overview.png)

## How it works

```mermaid
flowchart LR
  A[Your files<br/>Excel, CSV, PDF, Word] --> B[Check<br/>types, rejects, duplicates]
  B --> C[Clean and standardise<br/>headings, dates, numbers, ratings]
  C --> D[Enrich and link<br/>identifiers first, names suggested]
  D --> E[Detect<br/>deterministic rules]
  E --> F[Evidence<br/>facts, observations, source rows]
  F -.optional.-> G[AI wording<br/>checked against the evidence]
  F --> H[A person decides<br/>confirm, investigate, dismiss]
  G -.-> H
  H --> I[Financial Impact<br/>your assumptions, every formula shown]
  H --> J[Executive brief<br/>PDF, Excel, print]
```

1. **Check.** Each file is read in the browser. Columns are recognised by their headings (English, with common Portuguese, Spanish and French names), types are detected, bad rows are rejected with a reason, exact duplicates are counted and left out.
2. **Clean and standardise.** Dates in several formats, numbers such as `1.234,50 €` or `1,234.50`, ratings on 0–10 or 0–100 scales rescaled to 1–5, a missing amount computed from unit price × quantity.
3. **Enrich and link.** Records are linked by identifier first (`P-0012` and `P12` are the same product), then by exact name. Similar names are only suggested; a person links them. Category labels are unified and regions filled in from the other source. Sentiment and topics are estimated by a published rule set.
4. **Detect.** Seven deterministic detectors plus data-quality checks: product quality, substitution, price and value, procurement exposure, supplier, location, supplier link conflicts.
5. **Evidence.** Every finding keeps facts, statistical observations, interpretation and suggested next steps apart, with its limits, its confidence factors and the source rows it came from. "What happens next" compares doing nothing, acting now and acting late as a scenario, not a prediction.
6. **Optional AI.** A language model can word the findings, write a narrative or answer questions. It only sees computed evidence and a few sample comments, and for your own files only after you allow it. Its numbers are checked against the evidence and its text is always marked "AI-written · not validated".
7. **A person decides.** Confirm finding, Needs investigation or Dismiss, with a note.
8. **Financial Impact.** For each open finding, what each decision could be worth, from the procurement records and your own stated assumptions. A figure without its inputs is not shown.
9. **Executive brief.** Exported as PDF, as Excel with the evidence, or printed.

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quick start

From source (Node.js 24):

```bash
npm install
npm run build
npm run preview      # http://localhost:4173
```

In the app, press **Load demo dataset**, one of the four example buttons, or **Upload your files** (consumer feedback alone is enough to start). **New analysis** clears everything.

On Windows without Node.js: download the latest zip from the [Releases page](https://github.com/Abrujolhos/supply-signal/releases), extract it and double-click the `Start … .cmd` file. See [INSTALL.md](INSTALL.md).

## Screenshots

| | |
|---|---|
| ![Welcome screen](docs/images/welcome.png) | ![Data Room](docs/images/data-room.png) |
| Welcome screen | Data Room: import counts and data quality |
| ![A finding with its evidence](docs/images/finding.png) | ![Financial Impact](docs/images/financial-impact.png) |
| A finding: facts, observations, interpretation, next steps | Financial Impact: decisions priced from your assumptions |
| ![Intelligence Findings](docs/images/findings.png) | ![Executive brief](docs/images/executive-brief.png) |
| Intelligence Findings: every signal, ranked, with filters | Executive brief |
| ![Suppliers](docs/images/suppliers.png) | |
| Supplier profiles | |

All screenshots use the fictional demo data.

## Features

Built and tested:

- Import of Excel (every sheet), CSV, TSV, ODS, PDF tables and Word tables, up to 25 MB per file, with column mapping you can change and a data quality report.
- Rule-based sentiment and topics; entity matching with suggested links.
- Seven detectors plus data-quality findings, each with evidence rows, limits and confidence factors.
- "What happens next" scenarios with adjustable assumptions.
- Human review with notes; filters; product comparison in the Decision Workspace.
- Financial Impact per open finding, with every formula shown.
- Supplier list and profiles; search over products, suppliers and findings.
- Executive brief: PDF, Excel with evidence, print.
- Says what the files do not hold, and never fills it in (no default currency, site, supplier or price).
- Optional AI layer: OpenRouter, OpenAI, a local Ollama model, or any OpenAI-compatible service, with checks and fallbacks.
- Local REST API and MCP server (with the local server).
- HQ Control: local usage, quality, AI calls and bug reports.
- A Windows release zip that runs with nothing installed.
- White-label: name, tagline, accent colour, logo and footer in one file ([docs/BRANDING.md](docs/BRANDING.md)).

Planned and not built: accounts, roles, audit log, server-side storage, connectors to company systems. See [docs/FEATURES.md](docs/FEATURES.md) and [docs/ROADMAP.md](docs/ROADMAP.md).

## Rebrand it

Edit `branding.json` and rebuild:

```json
{
  "name": "Supply Signal",
  "tagline": "From consumer signals to procurement decisions",
  "accent": "#2d5f8b",
  "logo": "",
  "footer": "Open-source software. Demo and example data are fictional."
}
```

No component needs to change. Details and contrast advice: [docs/BRANDING.md](docs/BRANDING.md).

## Limits

- A prototype for one person on one computer: no accounts, roles or shared workspace.
- Findings are signals to investigate, not proof of cause.
- The rules were validated on synthetic data with planted patterns and tried on public review data, not on a company's own data.
- Scanned PDF pages cannot be read. The release zip is for Windows.

Security and privacy model: [docs/SECURITY.md](docs/SECURITY.md). To report a vulnerability: [SECURITY.md](SECURITY.md).

## Documentation

Start at [docs/INDEX.md](docs/INDEX.md). Install: [INSTALL.md](INSTALL.md). Usage: [USAGE.md](USAGE.md). Contributing: [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md). Code of conduct: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Agents working on the code: [AGENTS.md](AGENTS.md).

## Licence

[MIT](LICENSE). Third-party packages and the bundled fonts keep their own licences: see [NOTICE.md](NOTICE.md).
