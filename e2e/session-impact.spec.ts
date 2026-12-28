import { expect, test, type Page } from "@playwright/test";

// SHOTS_DIR keeps the pictures out of test-results, which each run empties
const SHOTS = process.env.SHOTS_DIR ?? "test-results/v080";
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
/** Full page loads follow: wait until this session's work is written (the demo takes about a second). */
const saved = (page: Page) =>
  expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise<boolean>((done) => {
              const open = indexedDB.open("supply-signal");
              open.onsuccess = () => {
                const get = open.result.transaction("state").objectStore("state").get(`work:${sessionStorage.getItem("supply-signal:session")}`);
                get.onsuccess = () => done(Boolean(get.result?.sources?.feedback));
              };
            }),
        ),
      { timeout: 30_000 },
    )
    .toBe(true);
const nav = (page: Page, name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();

/** Feedback and purchases that name no currency anywhere. */
const months = [1, 2, 3, 4, 5, 6];
const feedbackCsv = ["date,location,product_code,product_name,rating,comment", ...months.flatMap((m) =>
  Array.from({ length: 12 }, (_, i) => `2026-0${m}-${String(i + 1).padStart(2, "0")},North,P-1,Tomato Soup,${i < (m > 3 ? 8 : 1) ? "1,Cold and tasteless" : "5,Very good"}`),
)].join("\n");
const purchasesCsv = ["transaction_id,date,product_code,product_name,supplier_id,location,quantity,unit_price,amount", ...months.map((m) => `T-${m},2026-0${m}-05,P-1,Tomato Soup,S-1,North,100,2,200`)].join("\n");
const csv = (name: string, text: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text, "utf8") });

test("a fresh open is empty, a reload keeps the work, and the screen fills in live", async ({ page, context }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "From consumer signals to procurement decisions." })).toBeVisible();
  const started = Date.now();
  await page.getByRole("button", { name: "Load demo dataset" }).click();
  // the real steps, with what each one found
  const steps = page.getByRole("region", { name: "Analysis steps" });
  await expect(steps).toBeVisible({ timeout: 30_000 });
  await expect(steps.getByText(/feedback records linked to a product/)).toBeVisible();
  await expect(steps.getByText(/findings?, \d+ high priority/)).toBeVisible();
  await shot(page, "fill-1-steps");
  await expect(page.getByText("Consumer comments")).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, "fill-2-reveal");
  await expect(steps).toHaveCount(0);
  const total = page.locator("p", { hasText: /^1,4\d\d$/ }).first();
  await expect(total).toBeVisible({ timeout: 6000 });
  const elapsed = Date.now() - started;
  console.log(`load to complete screen: ${elapsed} ms`);
  await shot(page, "fill-3-done");

  // a reload keeps the work and does not replay the fill
  await page.reload();
  await expect(page.getByText("Consumer comments")).toBeVisible();
  await expect(page.getByRole("region", { name: "Analysis steps" })).toHaveCount(0);

  // a fresh open (another tab, its own session) starts empty
  const fresh = await context.newPage();
  await fresh.goto("/");
  await expect(fresh.getByRole("heading", { name: "From consumer signals to procurement decisions." })).toBeVisible();
  await shot(fresh, "fresh-open-empty");
  await fresh.goto("/findings");
  await expect(fresh.getByText("No data loaded yet")).toBeVisible();
  await fresh.close();

  // ... and does not wipe the first tab's work
  await page.reload();
  await expect(page.getByText("Consumer comments")).toBeVisible();
  expect(problems).toEqual([]);
});

test("with reduced motion the result shows at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Load demo dataset" }).click();
  await expect(page.getByText("Consumer comments")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("region", { name: "Analysis steps" })).toHaveCount(0);
});

test("a currency label for files that name none, never over a currency they name", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/data");
  await page.getByLabel("Choose data files").setInputFiles([csv("consumer_feedback.csv", feedbackCsv), csv("procurement_transactions.csv", purchasesCsv)]);
  await expect(page.getByText(/imported as/)).toHaveCount(2);
  const select = page.getByLabel("Currency");
  await expect(select).toBeVisible();
  await expect(page.getByText("Label only: the files name no currency and nothing is converted.")).toBeVisible();
  await select.selectOption({ label: "CHF" });
  await nav(page, "Overview");
  await expect(page.getByText(/^CHF \d/).first()).toBeVisible();
  await expect(page.getByText(/as a label only; nothing is converted/).first()).toBeVisible();
  await shot(page, "currency-chf");
  // a reload keeps the choice
  await page.reload();
  await expect(page.getByLabel("Currency")).toHaveValue("CHF ");

  // files that name a currency: no selector
  await page.getByRole("button", { name: "New analysis" }).first().click();
  await page.getByRole("button", { name: "Load demo dataset" }).click();
  await expect(page.getByText(/1,4\d\d/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel("Currency")).toHaveCount(0);
});

test("Financial Impact: facts from purchases, assumptions beside the result, nothing without its inputs", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await page.getByRole("button", { name: "Load demo dataset" }).click();
  await expect(page.getByText("Consumer comments")).toBeVisible({ timeout: 30_000 });
  await nav(page, "Financial Impact");
  await expect(page.getByRole("heading", { name: "Financial Impact" })).toBeVisible();
  const lasagne = page.locator("section", { has: page.getByRole("heading", { name: "Negative feedback rising for Roasted Vegetable Lasagne" }) });
  await expect(lasagne.getByText(/Recent monthly spend/)).toBeVisible();
  await expect(lasagne.getByText(/Not shown\. Needs loss factor, cost of acting/).first()).toBeVisible();
  await shot(page, "impact-1-demo-blank");

  await page.getByLabel("Loss factor").fill("30");
  await page.getByLabel("Cost of acting").fill("500");
  await page.getByLabel("Cost of investigating").fill("200");
  await page.getByLabel("Switching cost").fill("1000");
  await expect(lasagne.getByText(/^net, avoided loss − costs = /).first()).toBeVisible();
  await expect(page.getByText(/paid above the category's change/).first()).toBeVisible();
  await shot(page, "impact-2-demo-assumptions");
  // the finding vetted no alternative: other prices are facts, never a priced switch
  await expect(lasagne.getByText("Price difference only; not like-for-like, fit and quality not assessed").first()).toBeVisible();

  // a value out of range is not used in silence, and leaving the field shows the value in use
  const loss = page.getByLabel("Loss factor");
  await loss.fill("150");
  await expect(page.getByText("Not used: must be between 0 and 100. In use: 30.")).toBeVisible();
  await loss.press("Tab");
  await expect(loss).toHaveValue("30");
  await expect(page.getByText(/^Not used:/)).toHaveCount(0);
  await page.getByLabel("Cost of acting").fill("2000000000");
  await expect(page.getByText("Not used: must be between 0 and 1,000,000,000. In use: 500.")).toBeVisible();

  // the largest amounts allowed never overlap their neighbours
  await page.getByLabel("Cost of acting").fill("999999999");
  await page.getByLabel("Switching cost").fill("1000000000");
  await page.getByLabel("Cost of investigating").fill("987654321.55");
  await expect(lasagne.getByText(/^−\D*\d{3},\d{3},\d{3}/).first()).toBeVisible();
  const spill = await page.evaluate(() =>
    [...document.querySelectorAll("main section li > div, main section li > ul, main section li li")]
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => (el.textContent ?? "").slice(0, 60)),
  );
  expect(spill).toEqual([]);
  await shot(page, "impact-4-large-values");

  // reset puts back every field, a value that was not used included
  await loss.fill("150");
  await page.getByRole("button", { name: "Reset assumptions" }).click();
  await expect(page.getByLabel("Loss factor")).toHaveValue("");
  await expect(page.getByLabel("Cost of acting")).toHaveValue("");
  await expect(page.getByLabel("Months deferred")).toHaveValue("3");
  await expect(page.getByText(/^Not used:/)).toHaveCount(0);

  // without purchase records no amount comes from the files; a typed spend is the reader's assumption
  await page.getByRole("button", { name: "New analysis" }).first().click();
  await page.getByLabel("Choose data files").setInputFiles([csv("consumer_feedback.csv", feedbackCsv)]);
  await expect(page.getByText(/imported as/)).toHaveCount(1);
  await nav(page, "Financial Impact");
  await expect(page.getByText(/No amount can be computed from the files: they hold no purchase records/)).toBeVisible();
  await page.getByLabel("Loss factor").fill("25");
  await page.getByLabel("Cost of acting").fill("100");
  await page.getByLabel(/Monthly spend on these products/).first().fill("1500");
  await expect(page.getByText("your assumption", { exact: true }).first()).toBeVisible();
  await shot(page, "impact-3-typed-spend");
  expect(problems).toEqual([]);
});

test("on a phone: no horizontal scroll on the cover, the Overview and Financial Impact", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  // a fresh open lands on the cover, so it must fit too
  await page.waitForLoadState("networkidle");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), "cover").toBeLessThanOrEqual(1);
  await shot(page, "cover-phone-390");
  await page.getByRole("button", { name: "Load demo dataset" }).click();
  await expect(page.getByText("Consumer comments")).toBeVisible({ timeout: 30_000 });
  await saved(page);
  for (const path of ["/", "/impact", "/data"]) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible({ timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(700); // charts measure their box after the first paint
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
  await page.goto("/impact");
  await shot(page, "impact-phone-390");
});
