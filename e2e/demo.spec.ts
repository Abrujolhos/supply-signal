import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import * as XLSX from "xlsx";

const SHOTS = process.env.SHOTS_DIR ?? "test-results/shots";
mkdirSync(SHOTS, { recursive: true });

function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && problems.push(`${m.type()}: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("request", (r) => !r.url().startsWith("http://localhost") && !r.url().startsWith("blob:") && !r.url().startsWith("data:") && problems.push(`external request: ${r.url()}`));
  return problems;
}
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const nav = (page: Page, name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();

test("full demonstration journey", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/");
  await shot(page, "01-welcome");
  await page.getByRole("button", { name: "Load demo dataset" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Synthetic demonstration data.")).toBeVisible();
  // 0.8.0: the screen fills in after the analysis steps; the picture shows it complete
  await expect(page.getByRole("region", { name: "Analysis steps" })).toHaveCount(0, { timeout: 10_000 });
  await page.waitForTimeout(2600);
  await shot(page, "02-overview");

  // selecting a chart element updates the rest of the page
  await page.getByText("Ready Meals").first().click();
  await expect(page.getByText("Charts filtered to")).toBeVisible();
  await page.getByRole("button", { name: "Clear selection" }).click();

  await nav(page, "Data Room");
  await expect(page.getByText("Data quality score:")).toBeVisible();
  await shot(page, "03-data-room");

  await nav(page, "Consumer Intelligence");
  await expect(page.getByRole("heading", { name: "Consumer Intelligence" })).toBeVisible();
  await page.getByLabel("Region").selectOption("Southern Europe");
  await page.waitForTimeout(900);
  await shot(page, "04-consumer");
  await page.getByRole("button", { name: "Clear filters" }).click();

  await nav(page, "Cross-Source Links");
  await expect(page.getByRole("group", { name: /Relationships for/ })).toBeVisible();
  // long product names end inside their box instead of running over the bars
  await expect(page.getByTestId("graph-product").first()).toHaveCSS("text-overflow", "ellipsis");
  await page.getByRole("button", { name: /Roasted Vegetable Lasagne/ }).click();
  await page.waitForTimeout(900);
  await shot(page, "05-cross-source");

  await nav(page, "Intelligence Findings");
  await expect(page.getByText(/\d+ of \d+ findings/)).toBeVisible();
  await shot(page, "06-findings");
  await page.getByLabel("Priority").selectOption("high");
  await page.getByRole("link", { name: /Negative feedback rising for Roasted Vegetable Lasagne/ }).click();
  await expect(page.getByRole("heading", { name: "1. Verified facts" })).toBeVisible();
  await page.getByLabel("Notes").fill("Checked with the category team (demo).");
  await page.getByRole("button", { name: "Needs investigation" }).click();
  await expect(page.getByText("Saved: Investigating")).toBeVisible();
  await page.getByRole("button", { name: /Purchases \(/ }).click();
  await expect(page.getByText("procurement_transactions.csv · row").first()).toBeVisible();
  await page.waitForTimeout(900);
  await shot(page, "07-finding-detail");

  await nav(page, "Decision Workspace");
  await expect(page.getByRole("heading", { name: "Compare products" })).toBeVisible();
  await page.getByLabel("Supplier").first().selectOption({ label: "Marrowby Fresh Foods" });
  await page.waitForTimeout(900);
  await shot(page, "08-decisions");

  await nav(page, "Executive Brief");
  await expect(page.getByRole("heading", { name: "10. Recommended next steps" })).toBeVisible();
  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export PDF" }).click()]);
  const pdfBytes = readFileSync((await pdf.path())!);
  expect(pdfBytes.subarray(0, 5).toString()).toBe("%PDF-");
  await pdf.saveAs(`${SHOTS}/brief.pdf`);
  const [xlsx] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Export findings and evidence/ }).click()]);
  const wb = XLSX.read(readFileSync((await xlsx.path())!));
  expect(wb.SheetNames).toContain("Findings");
  await shot(page, "09-brief");

  await nav(page, "HQ Control");
  await expect(page.getByRole("heading", { name: "HQ Control" })).toBeVisible();
  await page.getByLabel("Description").fill("Demo report");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("My reports (1)")).toBeVisible();
  await shot(page, "11-hq");

  // a reload keeps the workspace
  await page.reload();
  await expect(page.getByText("My reports (1)")).toBeVisible();

  expect(problems).toEqual([]);
});

test("guided demo walks through six steps", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Start guided demo" }).click();
  const panel = page.getByRole("complementary", { name: "Guided demonstration" });
  await expect(panel.getByText("Step 1 of 6")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Data Room" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Next step" })).toBeEnabled({ timeout: 30_000 });
  const headings = ["Data Room", "Consumer Intelligence", "Cross-Source Links", /Negative feedback|Purchases of|Quality complaints/, "Executive Decision Brief"];
  for (let i = 0; i < headings.length; i++) {
    await panel.getByRole("button", { name: "Next step" }).click();
    await expect(panel.getByText(`Step ${i + 2} of 6`)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: headings[i] })).toBeVisible();
  }
  await shot(page, "12-guided-demo");
  await panel.getByRole("button", { name: "Finish" }).click();
  await expect(panel).toBeHidden();
  expect(problems).toEqual([]);
});

test("own files: uncommon column names, bad rows and XLSX are handled", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/data");
  const csv = ["Vendor Code,SKU,Item Description,Purchase Date,Units,Price", "V1,A1,Soup,05/01/2026,10,\"2,50\"", "V1,A1,Soup,05/01/2026,10,\"2,50\"", "V1,A1,Soup,someday,10,2", "V1,,,06/01/2026,3,2"].join("\n");
  await page.getByLabel("Choose data files").setInputFiles({ name: "purchases.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByText("purchases.csv imported as Procurement Transactions.")).toBeVisible();
  await expect(page.getByText("1 imported · 2 rejected · 1 duplicates")).toBeVisible();
  await expect(page.getByText('Unreadable date "someday"')).toBeVisible();

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["vendor_id", "vendor_name", "country"], ["V1", "Test Supplier", "Portugal"]]), "Suppliers");
  await page.getByLabel("Choose data files").setInputFiles({ name: "vendors.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) });
  await expect(page.getByText("vendors.xlsx imported as Supplier Master.")).toBeVisible();
  await shot(page, "13-own-files");
  expect(problems).toEqual([]);
});

test("small screens have no horizontal page scroll", async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Load demo dataset" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible({ timeout: 30_000 });
  for (const route of ["/", "/data", "/consumer", "/intelligence", "/findings", "/decisions", "/brief", "/hq", "/ask", "/settings", "/suppliers", "/impact"]) {
    await page.goto(route);
    await page.waitForLoadState("networkidle"); // leaving mid-load logs a warning in Firefox
    await page.waitForTimeout(700);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on ${route}`).toBeLessThanOrEqual(1);
    if (route === "/" || route === "/findings") await shot(page, `14-mobile${route.replace("/", "-")}`);
  }
  expect(problems).toEqual([]);
});

test("numbers stay consistent: visible filters, dismissed findings, suggested links", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Load demo dataset" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible({ timeout: 30_000 });

  // a filter set elsewhere is announced on the Overview
  await page.getByRole("button", { name: "Garden Caesar Salad" }).click();
  await expect(page.getByRole("heading", { name: "Decision Workspace" })).toBeVisible();
  await page.goBack();
  await expect(page.getByText("Charts filtered to")).toContainText("Garden Caesar Salad");
  await page.getByRole("button", { name: "Clear selection" }).click();

  // dismissing a finding removes it from the counts
  const active = page.locator("dl > div", { hasText: "Active findings" }).locator("dd").first();
  await expect(active).toHaveText("12");
  await page.getByRole("link", { name: /Negative feedback rising for Roasted/ }).click();
  await page.getByRole("button", { name: "Dismiss" }).click();
  await nav(page, "Overview");
  await expect(active).toHaveText("11");

  // near names are suggested and only linked once a person confirms
  await nav(page, "Data Room");
  const confirm = page.getByRole("button", { name: "Confirm link" });
  await expect(confirm).toHaveCount(3);
  await confirm.first().click();
  await expect(confirm).toHaveCount(2);
  expect(problems).toEqual([]);
});

test("guided demo survives a reload and follows the browser back button", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start guided demo" }).click();
  const tour = page.getByRole("complementary", { name: "Guided demonstration" });
  const next = tour.getByRole("button", { name: "Next step" });
  await expect(next).toBeEnabled({ timeout: 30_000 });
  await next.click();
  await next.click();
  await expect(tour.getByText("Step 3 of 6")).toBeVisible();
  await expect(page).toHaveURL(/consumer/);
  await page.reload();
  await expect(tour.getByText("Step 3 of 6")).toBeVisible();
  await page.goBack();
  await expect(tour.getByText("Step 2 of 6")).toBeVisible();
});
