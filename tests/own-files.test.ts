/** Files nobody prepared for the app: other headings, one workbook, feedback alone. */
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { classify } from "@/lib/classify/classify";
import { analyze } from "@/lib/analytics/engine";
import { ingestTable } from "@/lib/ingest/ingest";
import { parseCsv, readTables } from "@/lib/ingest/read";
import { mergeTables } from "@/lib/ingest/merge";
import { autoMap, detectKind } from "@/lib/ingest/schema";
import { parseDate } from "@/lib/ingest/values";
import type { Datasets } from "@/lib/types";

/** Six months in which complaints about one product grow. */
const rows = (date: (m: number, d: number) => string) =>
  [1, 2, 3, 4, 5, 6].flatMap((m) =>
    Array.from({ length: 10 }, (_, i) => ({ date: date(m, i + 1), product: "Tomato Soup", rating: i < (m > 3 ? 7 : 1) ? 1 : 5, comment: i < (m > 3 ? 7 : 1) ? "Cold and tasteless" : "Very good", site: "North" })),
  );
const iso = (m: number, d: number) => `2026-0${m}-${String(d).padStart(2, "0")}`;
const csv = (head: string, list: ReturnType<typeof rows>) => [head, ...list.map((r) => `${r.date};${r.site};${r.product};${r.rating};${r.comment}`)].join("\n");

const empty: Datasets = { feedback: [], products: [], suppliers: [], transactions: [] };
function load(text: string): Datasets {
  const table = parseCsv(text, "export.csv");
  const kind = detectKind(table.headers, table.fileName)!;
  return { ...empty, [kind]: ingestTable(table, kind).records };
}

describe("own files", () => {
  it("finds the problem from a feedback export alone, with Portuguese headings", () => {
    const data = load(csv("Data;Loja;Produto;Nota;Comentário", rows(iso)));
    expect(data.feedback).toHaveLength(60);
    const result = analyze(data);
    expect(result.derived).toEqual(["Product Catalogue"]);
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].title).toContain("Tomato Soup");
  });

  it("reads two-digit years and month names", () => {
    expect(parseDate("05/03/26")).toBe("2026-03-05");
    expect(parseDate("5 Mar 2026")).toBe("2026-03-05");
    expect(parseDate("5-mar-26")).toBe("2026-03-05");
    expect(parseDate("Mar 5, 2026")).toBe("2026-03-05");
    expect(parseDate("5 foo 2026")).toBeNull();
  });

  it("takes every sheet of a workbook as its own table", async () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([{ "Feedback date": "2026-01-02", Product: "Tomato Soup", Rating: 5, Comment: "Good" }]), "Feedback");
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([{ "Supplier ID": "S1", "Supplier name": "Acme", Country: "PT" }]), "Suppliers");
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([]), "Empty");
    const tables = await readTables(new File([XLSX.write(book, { type: "array", bookType: "xlsx" })], "all.xlsx"));
    expect(tables.map((t) => t.fileName)).toEqual(["all.xlsx · Feedback", "all.xlsx · Suppliers"]);
    expect(tables.map((t) => detectKind(t.headers, t.fileName))).toEqual(["feedback", "suppliers"]);
  });

  it("reads an ANSI CSV and a workbook with a title above the table", async () => {
    const ansi = Uint8Array.from("Data;Produto;Comentário\n2026-01-02;Sopa;Péssima", (ch) => ch.charCodeAt(0));
    const [table] = await readTables(new File([ansi], "export.csv"));
    expect(table.headers).toEqual(["Data", "Produto", "Comentário"]);
    expect(table.rows[0]["Comentário"]).toBe("Péssima");

    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Monthly report"], [], ["Date", "Product", "Comment"], ["2026-01-02", "Soup", "Good"]]), "Sheet1");
    const [sheet] = await readTables(new File([XLSX.write(book, { type: "array", bookType: "xlsx" })], "report.xlsx"));
    expect(sheet.headers).toEqual(["Date", "Product", "Comment"]);
    expect(sheet.rows).toHaveLength(1);
  });

  it("recognises complaints written in Portuguese", () => {
    expect(classify("Sopa fria e sem sabor, péssima", null)).toMatchObject({ sentiment: "negative" });
    expect(classify("Sopa fria e sem sabor", null).topics).toEqual(expect.arrayContaining(["quality", "taste_texture"]));
    expect(classify("Esgotado outra vez", null).topics).toContain("availability");
  });

  it("does not read Portuguese \"no\" as a negation", () => {
    expect(classify("O arroz no prato estava frio", null).sentiment).toBe("negative");
    expect(classify("A sopa no almoço estava fria e sem sabor", null).sentiment).toBe("negative");
    expect(classify("O frango no forno estava bom", null).sentiment).toBe("positive");
    expect(classify("no good at all", null).sentiment).toBe("negative");
  });

  it("tells a supplier list from a catalogue", () => {
    expect(detectKind(["Código", "Nome", "NIF", "País", "Morada"], "fornecedores.csv")).toBe("suppliers");
    expect(detectKind(["Código", "Nombre", "País"], "lista.csv")).toBe("suppliers");
    expect(detectKind(["Código", "Nome", "Categoria"], "artigos.csv")).toBe("products");
  });

  it("maps the money and site columns, not tax, notes or units of measure", () => {
    const buy = autoMap(["Data", "Fornecedor", "Artigo", "Quantidade", "Unidade", "Valor Unitário", "Valor IVA", "Valor Líquido"], "transactions");
    expect([buy.location.column, buy.unitPrice.column, buy.amount.column]).toEqual(["", "Valor Unitário", "Valor Líquido"]);
    expect(autoMap(["Date", "Product", "Comment", "Notes"], "feedback").rating.column).toBe("");
    expect(autoMap(["Data", "Código Postal", "Comentário"], "feedback").productId.column).toBe("");
  });

  it("skips several title lines, in CSV too", () => {
    const table = parseCsv("Relatório de opiniões\nExportado em 2026-06-30\n\nData;Produto;Comentário\n2026-01-02;Sopa;Boa", "x.csv");
    expect(table.headers).toEqual(["Data", "Produto", "Comentário"]);
    expect(table.rows).toHaveLength(1);
  });

  it("joins sheets of the same source and says which one it cannot join", () => {
    const sheet = (fileName: string, headers: string[]) => ({ fileName, headers, rows: [{}, {}], warnings: [] });
    const { table, left } = mergeTables([sheet("Q1", ["Date", "Comment"]), sheet("Q2", ["Comment", "Date"]), sheet("Notes", ["Text"])]);
    expect(table.rows).toHaveLength(4);
    expect(left).toEqual(["Notes"]);
  });

  it("says what it cannot read", async () => {
    await expect(readTables(new File(["%PDF-1.7"], "report.key"))).rejects.toThrow(/supported files are/);
  });
});
