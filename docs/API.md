# API and MCP

Both exist only when the app runs with its local server (desktop icon or `npm run preview`), on `127.0.0.1`.
They work on the demo dataset, or on the folder in `SUPPLY_DATA_DIR` holding the four CSV files with the demo file names.

## REST

Create a token in **AI & Integrations**, send `Authorization: Bearer <token>`. Description: `/api/openapi.json`.

| Method and path | Returns |
|---|---|
| GET `/api/v1/findings` | Findings with priority and evidence strength |
| GET `/api/v1/findings/{id}` | Facts, observations, interpretation, actions, limitations |
| POST `/api/v1/findings/{id}/interpretation` | AI interpretation with routing trace |
| GET `/api/v1/overview` | Totals, findings, products, suppliers |
| GET `/api/v1/data-quality` | Score, components, coverage |
| GET `/api/v1/feedback?product=&sentiment=&text=&limit=` | Comments |
| POST `/api/v1/ask` `{"question": "..."}` | Answer with finding ids |

The `/api/ai/*` endpoints serve the app's own pages and refuse other origins.

## MCP (stdio)

```json
{ "mcpServers": { "supply-signal": { "command": "node", "args": ["<project folder>/scripts/mcp.mjs"] } } }
```

Tools: `list_findings`, `get_finding`, `get_overview`, `get_data_quality`, `search_feedback`, `interpret_finding`, `ask`.
