import { expect, test, type Page } from "@playwright/test";

const nav = (page: Page, name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();
const STORIES = [
  ["Quality drops", "Negative feedback rising for Vegetable Lasagne"],
  ["Keeps running out", "Recurring availability complaints for Barista Oat Drink"],
  ["Price up, ratings down", "Price up, satisfaction down: Chicken Wrap"],
  ["One site, messy files", "Garden Salad rated far worse at Riverside Campus"],
] as const;

for (const [button, finding] of STORIES)
  test(`example "${button}" loads, shows its finding, scenarios and brief`, async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(e.message));
    await page.goto("/");
    await page.getByRole("button", { name: button }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible({ timeout: 30_000 });
    await nav(page, "Intelligence Findings");
    await page.getByRole("main").getByRole("link", { name: finding }).click();
    await expect(page.getByRole("heading", { name: "What happens next" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Scenario comparison" })).toContainText("Do nothing");
    const early = page.getByRole("table", { name: "Scenario comparison" }).getByRole("row", { name: /Act now/ });
    const before = await early.innerText();
    await page.getByRole("slider", { name: /Gap closed/ }).fill("0.9");
    await expect.poll(() => early.innerText()).not.toBe(before);
    await nav(page, "Executive Brief");
    await expect(page.getByText("If nothing is done:")).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export PDF" }).click();
    expect((await download).suggestedFilename()).toContain(".pdf");
    expect(problems).toEqual([]);
  });

test("the four files of an example folder can be dropped on the Data Room", async ({ page }) => {
  await page.goto("/data");
  const names = ["consumer_feedback", "product_catalogue", "supplier_master", "procurement_transactions"];
  await page.getByLabel("Choose data files").setInputFiles(names.map((n) => `examples/example-4-one-site/${n}.xlsx`));
  await expect(page.getByText(/imported as/)).toHaveCount(4);
  await nav(page, "Intelligence Findings");
  await expect(page.getByRole("main").getByRole("link", { name: "Garden Salad rated far worse at Riverside Campus" })).toBeVisible();
});
