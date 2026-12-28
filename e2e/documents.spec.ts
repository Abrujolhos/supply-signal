import { expect, test } from "@playwright/test";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import JSZip from "jszip";

const HEAD = ["Date", "Site", "Product", "Rating", "Comment"];
const ROWS = [1, 2, 3, 4, 5, 6].flatMap((m) =>
  Array.from({ length: 10 }, (_, i) => [`2026-0${m}-${String(i + 1).padStart(2, "0")}`, "North", "Tomato Soup", i < (m > 3 ? 7 : 1) ? "1" : "5", i < (m > 3 ? 7 : 1) ? "Cold and tasteless" : "Very good"]),
);

const pdf = () => {
  const doc = new jsPDF();
  autoTable(doc, { head: [HEAD], body: ROWS });
  return { name: "complaints.pdf", mimeType: "application/pdf", buffer: Buffer.from(doc.output("arraybuffer")) };
};

async function word() {
  const zip = new JSZip();
  const cell = (t: string) => `<w:tc><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`;
  zip.file("[Content_Types].xml", `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  const table = `<w:tbl>${[HEAD, ...ROWS].map((r) => `<w:tr>${r.map(cell).join("")}</w:tr>`).join("")}</w:tbl>`;
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${table}</w:body></w:document>`);
  return { name: "complaints.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: await zip.generateAsync({ type: "nodebuffer" }) };
}

for (const [kind, make] of [["PDF", pdf], ["Word", word]] as const) {
  test(`a ${kind} document is read and analysed in the browser`, async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(e.message));
    // the Word library probes for eval, which the security policy refuses; it then does without
    page.on("console", (m) => m.type() === "error" && !/blocked a JavaScript eval/.test(m.text()) && problems.push(m.text()));
    await page.goto("/data");
    await page.getByLabel("Choose data files").setInputFiles(await make());
    await expect(page.getByText(/imported as Consumer/i)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: /Consumer Feedback/ })).toContainText("60");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Intelligence Findings" }).click();
    await expect(page.getByRole("main").getByRole("link", { name: /Tomato Soup/ }).first()).toBeVisible();
    expect(problems).toEqual([]);
  });
}

test("a service of the reader's choice can be added and removed", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("textbox", { name: "Address" }).fill("http://127.0.0.1:9/v1");
  await page.getByPlaceholder("As written by the provider").fill("my-model");
  await page.getByRole("button", { name: "Save and test" }).click();
  // nothing listens there: the app keeps the setting and says why it failed
  await expect(page.getByText(/Saved, but my-model did not answer/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("listitem").first()).toContainText("my-model");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText("my-model", { exact: true })).toHaveCount(0);
});
