import { expect, test } from "@playwright/test";

/** A feedback export as someone might have it: other headings, no other files. */
const feedback = (product: string) =>
  ["Data;Loja;Produto;Nota;Comentário", ...[1, 2, 3, 4, 5, 6].flatMap((m) =>
    Array.from({ length: 10 }, (_, i) => `2026-0${m}-${String(i + 1).padStart(2, "0")};North;${product};${i < (m > 3 ? 7 : 1) ? "1;Cold and tasteless" : "5;Very good"}`),
  )].join("\n");
const file = (product: string) => ({ name: "export.csv", mimeType: "text/csv", buffer: Buffer.from(feedback(product), "utf8") });

test("own file in, answers out, cleared, another file in", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("dialog", (d) => void d.accept());
  const main = page.getByRole("main");
  const nav = (name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();

  await page.goto("/");
  await main.getByRole("link", { name: "Upload your files" }).click();
  await page.getByLabel("Choose data files").setInputFiles(file("Tomato Soup"));
  await expect(page.getByText(/imported as Consumer/i)).toBeVisible();
  await nav("Intelligence Findings");
  await expect(main.getByRole("link", { name: /Tomato Soup/ }).first()).toBeVisible();

  const cleared = page.waitForResponse("**/api/ai/clear");
  await page.getByRole("button", { name: "New analysis" }).first().click();
  expect((await cleared).status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Data Room" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New analysis" })).toHaveCount(0);

  await page.getByLabel("Choose data files").setInputFiles(file("Lentil Salad"));
  await nav("Intelligence Findings");
  await expect(main.getByRole("link", { name: /Lentil Salad/ }).first()).toBeVisible();
  await expect(main.getByText(/Tomato Soup/)).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("with a cloud key, own files are only sent after one click", async ({ page }) => {
  let allowed = false;
  const sent: string[] = [];
  await page.route("**/api/ai/status", (route) =>
    route.fulfill({ json: { providers: { openrouter: "included", openai: "missing", ollama: "local" }, chain: [], allowRealData: allowed, openaiDailyLimit: 0 } }),
  );
  await page.route("**/api/ai/settings", (route) => {
    allowed = true;
    return route.fulfill({ json: {} });
  });
  await page.route("**/api/ai/run", (route) => {
    sent.push(route.request().postDataJSON().task);
    return route.fulfill({ status: 503, json: { error: "No model available in this test." } });
  });
  await page.goto("/data");
  await page.getByLabel("Choose data files").setInputFiles(file("Tomato Soup"));
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Overview" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Allow AI analysis" })).toBeVisible();
  expect(sent).toEqual([]);
  await page.getByRole("button", { name: "Allow AI analysis" }).click();
  await expect.poll(() => sent).toContain("brief");
  await expect(page.getByRole("button", { name: "Allow AI analysis" })).toHaveCount(0);
  // coming back to the page does not call the models a second time
  const nav = (name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();
  await nav("Intelligence Findings");
  await nav("Overview");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  expect(sent.filter((t) => t === "brief")).toHaveLength(1);
});
