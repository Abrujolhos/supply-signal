import { defineConfig, devices } from "@playwright/test";

/** Runs against the production export: `npm run build` first. */
export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  workers: 1,
  use: { baseURL: "http://localhost:4173", ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
  // an empty home: no saved keys, so tests never call a paid or remote model
  webServer: { command: "node scripts/serve.mjs", env: { SUPPLY_HOME: "test-results/home", OPENAI_API_KEY: "", OPENROUTER_API_KEY: "" }, url: "http://localhost:4173", reuseExistingServer: true },
});
