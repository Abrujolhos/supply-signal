# Instructions for agents

Read first: [STATUS.md](STATUS.md) (what really works), then [docs/INDEX.md](docs/INDEX.md).

## Commands

| Task | Command |
|---|---|
| Install | `npm install` |
| Build (static export) | `npm run build` |
| Run | `npm run preview` (http://localhost:4173) |
| Types, lint | `npm run typecheck`, `npm run lint` |
| Unit tests | `npm test` |
| Browser tests | `npm run build`, then `npm run e2e` |
| Real-model evaluation | `npm run ai:eval` (needs keys, spends quota) |
| Zip for another PC (Windows) | `npm run package` |
| Icons from `src/app/icon.svg` | `npm run icon` |

## Where things are

| Folder | Content |
|---|---|
| `src/lib` | ingest, matching, classification, detectors, report builders (no UI) |
| `src/lib/analytics/gaps.ts` | what the files do not hold, and what follows |
| `src/lib/analytics/headline.ts` | when two periods or suppliers may be compared |
| `src/app`, `src/components` | pages and components |
| `src/server`, `scripts/server.ts` | local server: AI routing, API, MCP |
| `branding.json`, `src/lib/branding.ts` | product name, tagline, accent, logo, footer ([docs/BRANDING.md](docs/BRANDING.md)) |
| `src/app/globals.css` | every colour token ([DESIGN.md](DESIGN.md)) |
| `tests`, `e2e` | unit and browser tests |

## Rules

1. **Never assume what is not in the loaded files.** No default currency, site, supplier, price or zero standing in for a missing source. Say what is missing.
2. Numbers come from code. A model words them; its own hypotheses are shown apart and labelled.
3. A test for every new rule or fix.
4. Update the affected documents and [docs/CHANGELOG.md](docs/CHANGELOG.md) in the same change.
5. Never commit keys, real data (`real-data/`) or `release/`.
6. Work on a branch; `main` changes through a reviewed pull request.
7. UI text is English. Design rules: [DESIGN.md](DESIGN.md). No product name or brand colour in a component: use `BRAND` and the tokens.

On a slow machine `tests/mcp.test.ts` can exceed its 30 s limit; run it alone with a longer timeout before calling it broken.
