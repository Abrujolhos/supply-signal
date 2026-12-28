import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { buildBrief } from "@/lib/report/brief";
import { briefToPdf } from "@/lib/report/pdf";
import { findingsWorkbook } from "@/lib/report/xlsx";
import { loadDemo } from "./helpers";

const { analysis } = loadDemo();
const brief = buildBrief(analysis, {}, true, new Date("2026-12-12T00:00:00Z"));

describe("executive brief", () => {
  it("has the ten required sections", () => {
    expect(brief.sections.map((s) => s.title.split(".")[0])).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
  });
  it("leaves dismissed findings out of the main table and says so", () => {
    const id = analysis.findings[0].id;
    const b = buildBrief(analysis, { [id]: { status: "dismissed", note: "checked", updatedAt: "" } }, true);
    expect(b.sections[2].table!.rows).toHaveLength(analysis.findings.length - 1);
    expect(b.sections[8].bullets!.join(" ")).toContain("Dismissed");
  });
  it("produces a PDF file", () => {
    const bytes = briefToPdf(brief).output("arraybuffer");
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.byteLength).toBeGreaterThan(5000);
  });
  it("produces a workbook that reads back with every finding", () => {
    const data = XLSX.write(findingsWorkbook(analysis, brief, {}), { type: "buffer", bookType: "xlsx" });
    const wb = XLSX.read(data);
    expect(wb.SheetNames).toEqual(["About", "Findings", "Feedback evidence", "Purchase evidence", "Catalogue evidence", "Data quality"]);
    expect(XLSX.utils.sheet_to_json(wb.Sheets.Findings)).toHaveLength(analysis.findings.length);
  });
});
