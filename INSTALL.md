# Install

Two ways to run Supply Signal: from source (any system with Node.js), or from a release zip (Windows, nothing to install).

## From source

### Requirements

- Node.js 24 (developed on 24.14.0) and npm.
- The `xlsx` package installs from the official SheetJS CDN, so the first install needs access to `cdn.sheetjs.com`.
- For the browser tests and the icon script: Playwright's Chromium (`npx playwright install chromium`).

### Run

```bash
npm install
npm run dev          # development, http://localhost:3000
npm run build        # static export to ./out
npm run preview      # serve ./out with the local server and security headers, http://localhost:4173
```

Another port: `PORT=5000 npm run preview`.

`npm run dev` and any static host give you everything computed. The AI layer, the REST API and the MCP server need the local server, which `npm run preview` (and the desktop shortcut and release zip) start.

### Desktop shortcut (Windows)

`npm run shortcut` creates a desktop shortcut named after `branding.json`. It builds the app if there is no build, serves it on port 4173 and opens it in a Chrome or Edge window with its own profile. Closing the window stops the server, if that launch started it. The first launch without a build takes longer and shows nothing while it builds. After changing code, run `npm run build`; after moving the folder, run `npm run shortcut` again. `start.cmd` in the project folder does the same without a shortcut.

## From a release zip (Windows)

```bash
npm run package      # on Windows: builds, then writes release/SupplySignal.zip
```

The zip holds the built app, the four example sets, a copy of Node.js and a start file named `Start <name>.cmd` after `branding.json`. It holds no keys and no answers prepared in advance. Its `licences` folder carries NOTICE.md, the font licences, the Node.js licence and THIRD-PARTY-NOTICES.txt for the npm packages in the build. On the other PC:

1. Extract the whole zip to a folder. Do not run it from inside the zip.
2. Double-click the `Start ... .cmd` file. If Windows asks, choose "More info" and "Run anyway".
3. The app opens in its own Chrome or Edge window. Closing that window stops it.

Chrome or Microsoft Edge must be installed. A managed work laptop may block the start file.

`npm run package -- --key-file <file>` puts an OpenRouter key inside the zip so AI works at once. Anyone with the zip can read that key: use a separate key with a low spending limit and revoke it afterwards.

## Test

```bash
npm run typecheck && npm run lint
npm test                          # unit tests, including the MCP test
npx playwright install chromium   # once
npm run build && npm run e2e      # browser tests (Chromium)
```

## Demo data

The files in `public/demo` are committed. `npm run data` regenerates them from a fixed seed, so the output is identical. `npm run examples` regenerates the four sets in `examples/`.

## Environment variables

None are required. See `.env.example`. Optional: `PORT`, `SUPPLY_DATA_DIR` (folder the API and MCP analyse), `SUPPLY_HOME` (where the local server keeps settings), `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, `SUPPLY_CUSTOM_API_KEY` (key for the service under "Use your own model").

**AI keys on macOS and Linux.** Saving a key inside the app (AI & Integrations) works only on Windows, where it is encrypted for the current user. On macOS and Linux, set the keys as environment variables before `npm run preview` instead.

## Branding

Change the name, tagline, accent colour, logo or footer in `branding.json`, then rebuild. See [docs/BRANDING.md](docs/BRANDING.md).
