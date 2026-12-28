# Architecture

A static web app: the browser reads the files and computes everything. A small local server is used only for AI, API and MCP.

## Overview

```mermaid
flowchart TB
  subgraph Browser["Browser (static export, works without the server)"]
    direction TB
    F[Files: Excel, CSV, TSV, ODS, PDF, Word] --> I[ingest<br/>read, map columns, types,<br/>rejects, duplicates]
    I --> L[link<br/>identifiers, names, suggestions,<br/>categories, regions]
    L --> C[classify<br/>rule-based sentiment and topics]
    C --> D[detect<br/>findings, facts, observations,<br/>evidence rows]
    D --> N[narrate<br/>rule-based interpretation and next steps]
    N --> R[human review<br/>confirm, investigate, dismiss]
    R --> P[report<br/>brief, PDF, Excel]
    D --> X[impact and forecast<br/>scenarios, Financial Impact]
    DB[(IndexedDB<br/>files, reviews, settings)]
  end
  subgraph Server["Local server on 127.0.0.1 (optional)"]
    AI[AI routing and checks]
    API[REST API /api/v1]
    MCP[MCP server, stdio]
    E[Same analysis engine on the demo set<br/>or the folder in SUPPLY_DATA_DIR]
    K[(Keys, encrypted with DPAPI<br/>%LOCALAPPDATA%)]
  end
  D -- computed evidence and a few sample comments; own files only after consent --> AI
  AI --> M[(Model: OpenRouter, OpenAI,<br/>Ollama or OpenAI-compatible)]
  API --> E
  MCP --> E
  B[branding.json] -.build time.-> Browser
```

## The flow, step by step

| Step | Code | What happens |
|---|---|---|
| Check | `src/lib/ingest` | Reads each file in the browser (every Excel sheet; PDF and Word tables). Recognises columns from their headings in English, Portuguese, Spanish and French; detects types; rejects bad rows with a reason; counts exact duplicates and leaves them out. |
| Clean and standardise | `src/lib/ingest/values.ts` | Dates in ISO, day-first, month-first (detected), Excel serial and written forms; numbers such as `1.234,50 €` and `1,234.50`, with the currency read from the file; ratings on 0–10 or 0–100 rescaled to 1–5; a missing amount computed from unit price × quantity. |
| Enrich and link | `src/lib/match`, `analytics/link.ts` | Identifiers normalised (`P-0012` = `P12`) and matched first, then exact names; weak name matches only suggested. Duplicate catalogue records merged, category labels unified, regions filled in from the other source. |
| Classify | `src/lib/classify` | Rule-based sentiment and topics (rule set `rules-1.2`). An estimate, labelled as such. |
| Detect | `analytics/findings.ts` | Seven deterministic detectors plus data-quality findings. Each finding has facts, statistical observations, evidence rows, limitations and confidence factors. |
| Explain | `src/lib/ai/narrator.ts` | Template interpretation, implications and next steps (`templates-1.0`). The optional AI layer can replace the wording, never the numbers. |
| Decide | Findings pages | A person confirms, marks for investigation or dismisses, with a note. |
| Look ahead and price | `analytics/forecast.ts`, `analytics/impact.ts` | Scenarios (do nothing, act now, act late) and Financial Impact from procurement records and the reader's assumptions. |
| Report | `src/lib/report` | Executive brief, PDF, Excel with evidence. |


## Modules

```
Excel / CSV / PDF / Word
  └─ ingest      src/lib/ingest      read, map columns, detect types, reject with reasons, count duplicates
      └─ link    src/lib/match, analytics/link    identifiers first, then names; method + confidence
          └─ classify  src/lib/classify           sentiment and topics, rule set rules-1.2
              └─ detect    analytics/findings     deterministic detectors, facts + observations + evidence rows
                  └─ narrate   src/lib/ai          interpretation, implications, actions (templates-1.0)
                      └─ human review              confirm / investigate / dismiss + notes
                          └─ report  src/lib/report    brief, PDF, XLSX
gaps         analytics/gaps       what the files do not hold, and what follows
headline     analytics/headline   which periods and suppliers may be compared
price        analytics/price      a product's price change against the median of its category
forecast     analytics/forecast   do nothing / act now / act late series for a finding
impact       analytics/impact     Financial Impact: facts from purchases, the reader's assumptions, decisions
UI           src/app, src/components
Persistence  IndexedDB: the work (files, reviews, filters, currency label, impact inputs) under the
             browser session's key (components/session.ts); the activity log, reports and settings apart
```

`analyze(datasets)` in `analytics/engine.ts` is a pure function apart from timing. It is what the tests call, so the UI and the tests see the same results.

## Three layers kept apart

1. **Deterministic analytics** produces every number.
2. **Interpretation** words those numbers. It cannot add numbers.
3. **Human validation** decides what the finding is worth.

## Local server and language models

The pages are a static export. `scripts/server.ts` serves them on 127.0.0.1 and adds the AI, API and MCP surfaces. The server is optional: without it everything computed still works. Details in [AI_LAYER](AI_LAYER.md) and [ADR 0004](decisions/ADR-0004-models-interpret-code-computes.md).

## Why no database or DuckDB

About 6,600 rows analyse in well under a second in plain TypeScript. A query engine would add size and a second language without benefit at this volume. See [decisions/ADR-0002](decisions/ADR-0002-typescript-in-memory.md).

## Scaling path

Real volumes would move ingestion and aggregation to an organisation's data platform, keep the detector rules as versioned code, and leave the UI reading aggregates. Identity, roles and audit log become necessary at that point.

## Branding

`branding.json` is read at build time by `src/lib/branding.ts`. The layout sets the accent colour on `<html>`; every component reads the name and colour from there. See [BRANDING](BRANDING.md).
