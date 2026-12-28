import { expect, test, type Page } from "@playwright/test";

// model answers are simulated: the routing itself is covered by tests/ai-router.test.ts
const answer = (data: unknown, source = "model") => ({ task: "x", data, source, provider: "openrouter", model: "test/model", cached: false, attempts: [{ provider: "openrouter", model: "test/model", outcome: "ok", detail: "", ms: 10 }], ms: 10, tokens: 1 });

async function load(page: Page) {
  await page.route("**/api/ai/run", async (route) => {
    const { task } = route.request().postDataJSON() as { task: string };
    const data = {
      interpret: { summary: "Simulated reading of the evidence.", hypotheses: ["A recipe may have changed."], actions: ["Quality: taste a sample."], questions_for_supplier: [] },
      brief: { headline: "Simulated headline.", paragraphs: ["Simulated paragraph."], decisions_needed: ["Decide who follows up."] },
      ask: { answer: "Simulated answer.", finding_ids: ["quality_signal:PRD-001"], cannot_answer: false },
    }[task];
    await route.fulfill({ json: answer(data ?? { items: [] }) });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Load demo dataset" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible({ timeout: 30_000 });
}
const nav = (page: Page, name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();

test("AI analysis, narrative and questions show the model and its trace", async ({ page }) => {
  await load(page);
  await nav(page, "Intelligence Findings");
  await expect(page.getByRole("heading", { level: 1, name: /Findings/ })).toBeVisible();
  await page.getByRole("main").getByRole("link").first().click();
  await page.getByRole("button", { name: "Analyse with AI" }).click();
  await expect(page.getByText("Simulated reading of the evidence.")).toBeVisible();
  await expect(page.getByText("Routing trace (1)")).toBeVisible();

  await nav(page, "Executive Brief");
  await page.getByRole("button", { name: "Add AI narrative" }).click();
  await expect(page.getByRole("heading", { name: "Narrative (written by AI, to be validated)" })).toBeVisible();

  await nav(page, "Ask the Data");
  await page.getByLabel("Your question").fill("Who first?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("Simulated answer.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: /Roasted Vegetable Lasagne/ })).toBeVisible();
});

test("without any key the real server answers with the deterministic text", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByText("No key")).toHaveCount(2);
  const result = await page.evaluate(async () => {
    await fetch("/api/ai/settings", { method: "POST", headers: { "content-type": "application/json", "x-supply-signal": "ui" }, body: JSON.stringify({ chain: [{ provider: "openai", model: "gpt-5.6-luna", enabled: true }] }) });
    const r = await fetch("/api/ai/run", { method: "POST", headers: { "content-type": "application/json", "x-supply-signal": "ui" }, body: JSON.stringify({ task: "review_comments", packet: [], synthetic: true }) });
    return r.json();
  });
  expect([result.source, result.attempts[0].outcome]).toEqual(["rules", "skipped"]);
});
