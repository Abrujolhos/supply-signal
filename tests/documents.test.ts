/** PDF and Word documents, documents without a table, and a model of the reader's own choice. */
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { ingestTable } from "@/lib/ingest/ingest";
import { NoTableError, readTables } from "@/lib/ingest/read";
import { detectKind } from "@/lib/ingest/schema";
import { makeCall } from "@/server/ai/providers";
import { buildJob } from "@/server/ai/tasks";

const HEAD = ["Data", "Loja", "Produto", "Nota", "Comentário"];
const ROWS = Array.from({ length: 60 }, (_, i) => [
  `2026-0${1 + (i % 6)}-${String(1 + (i % 28)).padStart(2, "0")}`,
  "Porto Norte",
  "Sopa de Tomate",
  i % 5 === 0 ? "" : String(1 + (i % 5)),
  i % 7 === 0 ? "Fria e sem sabor, a textura também não estava bem e demorou demasiado tempo a chegar à mesa do cliente" : "Muito boa",
]);

const file = (data: ArrayBuffer | Uint8Array, name: string) => new File([data as BlobPart], name);
const load = async (f: File) => {
  const [table] = await readTables(f);
  const kind = detectKind(table.headers, table.fileName)!;
  return { table, kind, result: ingestTable(table, kind) };
};

describe("PDF", () => {
  it("reads a table over several pages, with wrapped cells and empty ones", async () => {
    const doc = new jsPDF();
    doc.text("Relatório de reclamações — primeiro semestre", 14, 14);
    autoTable(doc, { head: [HEAD], body: ROWS, startY: 20 });
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    const { table, kind, result } = await load(file(doc.output("arraybuffer"), "reclamacoes.pdf"));
    expect(table.headers).toEqual(HEAD);
    expect(kind).toBe("feedback");
    expect(result.records).toHaveLength(60);
    expect(table.rows[0]["Comentário"]).toBe(ROWS[0][4]);
    expect(table.rows[5]["Nota"]).toBe("");
  }, 30_000);

  // browsers centre cells vertically and spreadsheets put them at the bottom: text then starts above the date
  it.each(["middle", "bottom"] as const)("keeps wrapped cells in their own row when aligned to the %s", async (valign) => {
    const doc = new jsPDF();
    const body = Array.from({ length: 12 }, (_, i) => [`2026-03-${String(i + 1).padStart(2, "0")}`, "Cantina Universitaria do Porto Norte", "Sopa de Legumes da Estacao", "2", ROWS[0][4].repeat(i % 3 === 0 ? 2 : 1)]);
    autoTable(doc, { head: [HEAD], body, styles: { valign }, columnStyles: { 1: { cellWidth: 25 }, 2: { cellWidth: 25 } } });
    const [table] = await readTables(file(doc.output("arraybuffer"), "printed.pdf"));
    expect(table.rows).toHaveLength(12);
    table.rows.forEach((row, i) => expect([row.Data, row.Loja, row.Produto, row.Nota, row["Comentário"]]).toEqual(body[i]));
  });

  it("copes with centred headings and a date cut at its hyphen", async () => {
    const doc = new jsPDF();
    const body = Array.from({ length: 10 }, (_, i) => [`2026-03-\n${String(i + 1).padStart(2, "0")}`, "Porto", "Sopa", "4", ROWS[0][4]]);
    autoTable(doc, { head: [HEAD], body, headStyles: { halign: "center" }, styles: { valign: "middle" } });
    const [table] = await readTables(file(doc.output("arraybuffer"), "word-export.pdf"));
    expect(table.rows.map((r) => [r.Data, r.Loja, r.Produto, r.Nota, r["Comentário"]])).toEqual(body.map((r, i) => [`2026-03-${String(i + 1).padStart(2, "0")}`, ...r.slice(1)]));
  });

  it("joins an identifier cut at a hyphen in a list without dates", async () => {
    const doc = new jsPDF();
    autoTable(doc, { head: [["Supplier ID", "Supplier name", "Country"]], body: [["SUP-\nNORTH", "North Foods", "Portugal"], ["SUP-\nSOUTH", "South Foods", "Spain"]] });
    const [table] = await readTables(file(doc.output("arraybuffer"), "suppliers.pdf"));
    expect(table.rows.map((r) => r["Supplier ID"])).toEqual(["SUP-NORTH", "SUP-SOUTH"]);
  });

  it("refuses a table whose rows ran into each other", async () => {
    const doc = new jsPDF();
    autoTable(doc, { head: [HEAD], body: ROWS.slice(0, 10).map((r, i) => (i % 3 ? r : [`${r[0]} ${r[0]}`, ...r.slice(1)])), columnStyles: { 0: { cellWidth: 55 } } });
    await expect(readTables(file(doc.output("arraybuffer"), "mixed.pdf"))).rejects.toThrow(/could not be read reliably/);
  });

  it("hands over the text when there is no table", async () => {
    const doc = new jsPDF();
    doc.text("On 3 March 2026 a guest said the Tomato Soup was cold.", 14, 20);
    const failed = await readTables(file(doc.output("arraybuffer"), "letter.pdf")).catch((e) => e);
    expect(failed).toBeInstanceOf(NoTableError);
    expect((failed as NoTableError).text).toContain("Tomato Soup was cold");
  });

  it("says so when a PDF is only pictures", async () => {
    const doc = new jsPDF();
    await expect(readTables(file(doc.output("arraybuffer"), "scan.pdf"))).rejects.toThrow(/no readable text/i);
  });
});

const cell = (text: string) => `<w:tc><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:tc>`;
async function docx(body: string) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`);
  return file(await zip.generateAsync({ type: "uint8array" }), "feedback.docx");
}

describe("Word", () => {
  it("reads a table", async () => {
    const rows = [HEAD, ["2026-03-05", "Porto", "Sopa &amp; Pão", "2", "Fria"]];
    const { table, result } = await load(await docx(`<w:tbl>${rows.map((r) => `<w:tr>${r.map(cell).join("")}</w:tr>`).join("")}</w:tbl>`));
    expect(table.rows[0].Produto).toBe("Sopa & Pão");
    expect(result.records).toHaveLength(1);
  });

  it("hands over the text when there is no table", async () => {
    const failed = await readTables(await docx("<w:p><w:r><w:t>The soup was cold.</w:t></w:r></w:p>")).catch((e) => e);
    expect((failed as NoTableError).text).toContain("The soup was cold.");
  });
});

describe("records pulled out of prose", () => {
  const job = buildJob("extract", { text: "On 3 March 2026 a guest in Porto said the Tomato Soup\nwas cold." });
  const answer = (comment: string, product = "Tomato Soup") => job.parse({ records: [{ date: "2026-03-03", product, comment, rating: null, location: "Porto" }] });

  it("accepts words that are in the document", () => expect(job.check(answer("the Tomato Soup was cold"))).toEqual([]));
  it("keeps a long comment and drops only the invented record", () => {
    const long = "cold ".repeat(200).trim();
    const made = buildJob("extract", { text: `On 3 March 2026 the Soup was ${long}.` }).parse({ records: [{ date: "2026-03-03", product: "Soup", comment: long }, { date: "2026-03-03", product: "Soup", comment: "made up" }] });
    expect((made as { records: unknown[] }).records).toHaveLength(1);
  });
  it("rejects a comment or product the model made up", () => {
    expect(job.check(answer("the soup was disgusting"))).not.toEqual([]);
    expect(job.check(answer("the Tomato Soup was cold", "Lentil Curry"))).not.toEqual([]);
  });
});

describe("month-first dates", () => {
  it("are recognised from the whole column", () => {
    const table = { fileName: "us.csv", headers: ["date", "product", "comment"], rows: [{ date: "03/04/2026", product: "Soup", comment: "Cold" }, { date: "01/25/2026", product: "Soup", comment: "Fine" }], warnings: [] };
    expect(ingestTable(table, "feedback").records.map((r) => (r as { date: string }).date)).toEqual(["2026-03-04", "2026-01-25"]);
  });
});

describe("a model of the reader's choice", () => {
  it("is called at the given address with the given key", async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const fetcher = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }));
    }) as unknown as typeof fetch;
    await makeCall(() => "k".repeat(24), fetcher, () => "https://llm.example.com/v1/")("custom", "any-model", [], AbortSignal.timeout(1000));
    expect(seen!.url).toBe("https://llm.example.com/v1/chat/completions");
    expect((seen!.init.headers as Record<string, string>).authorization).toBe(`Bearer ${"k".repeat(24)}`);
    expect(JSON.parse(seen!.init.body as string).model).toBe("any-model");
  });
});
