# Features

## Built
Excel, CSV, PDF and Word import with mapping and validation; data quality report; rule-based sentiment and topics; entity matching with suggestions; 7 detectors plus data-quality findings; evidence drill-down; human review with notes; filters and product comparison; charts; executive brief with PDF, Excel and print; "What happens next" scenarios; four example sets; a zip that runs without installing anything; guided demo; supplier list and profiles; search over the loaded files; HQ Control; bug reports; Financial Impact per open finding (0.8.0); empty start per browser session with the work kept across reloads; live fill after a load; currency label when the files name none; price signal measured against the category's own price change; white-label branding from `branding.json` (0.9.0).

## Planned
See [ROADMAP](ROADMAP.md).

## AI, API and MCP

- Interpretation of each finding, executive narrative, questions in natural language, second opinion on unclear comments.
- Any OpenAI-compatible service can be added in the app; comments can be read out of running text.
- Model routing with checks, fallbacks and deterministic last resort; keys and order set in the app.
- Local REST API (token) and MCP server; AI calls, failures and estimated cost in HQ Control.

## Left out on purpose
Accounts and organisations: a single-user local prototype. A hosted API would need sign-in first.
