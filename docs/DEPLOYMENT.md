# Deployment

The project ships no hosted instance. If you deploy it, remember that the URL is reachable by anyone who has it, and that AI, API and MCP need the local server (they do not run on a static host).

**Vercel:** import the repository; framework Next.js; no environment variables. `vercel.json` adds clean URLs, security headers and `noindex`. Check after deploy: load the demo, open a finding, export a PDF, confirm no console errors.

**Any static host:** publish `out/` after `npm run build` and reproduce the headers.

**Rollback:** redeploy the previous commit. There are no migrations. Data lives in each visitor's browser.
