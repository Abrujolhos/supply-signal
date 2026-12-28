import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/data", "/consumer", "/intelligence", "/findings", "/decisions", "/brief", "/hq", "/ask", "/settings", "/suppliers", "/impact"];

test("no WCAG A/AA violations found by axe on any page", async ({ page }) => {
  // entrance animations would be measured half faded
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Load demo dataset" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible({ timeout: 30_000 });
  // full page loads follow, so wait until the workspace is written (WebKit is slower at this)
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise<boolean>((done) => {
              const open = indexedDB.open("supply-signal");
              open.onsuccess = () => {
                // the work is saved under this browser session's own key
                const get = open.result.transaction("state").objectStore("state").get(`work:${sessionStorage.getItem("supply-signal:session")}`);
                get.onsuccess = () => done(Boolean(get.result?.sources?.feedback));
              };
            }),
        ),
      { timeout: 30_000 },
    )
    .toBe(true);
  const found: string[] = [];
  const scan = async (path: string) => {
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    found.push(...violations.map((v) => `${path} ${v.id}: ${v.help} [${v.nodes.length}] ${v.nodes[0].target.join(" ")}`));
  };
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    await scan(path);
  }
  await page.goto("/findings");
  await page.getByRole("main").getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "1. Verified facts" })).toBeVisible();
  await scan("/findings/view");
  if (found.length) console.log(found.join("\n"));
  expect(found).toEqual([]);
});
