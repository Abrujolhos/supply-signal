import Papa from "papaparse";
import { tableFromGrid, titleRows } from "./grid";

export interface RawTable {
  fileName: string;
  headers: string[];
  rows: Record<string, string>[];
  warnings: string[];
}

export function parseCsv(text: string, fileName: string): RawTable {
  const clean = text.replace(/^﻿/, "");
  // the separator is the one present on most lines; a title above the table would mislead a guess from the top
  const lines = clean.split(/\r?\n/, 20);
  const used = [";", "\t", ",", "|"].map((d) => ({ d, on: lines.filter((l) => l.includes(d)).length })).sort((x, y) => y.on - x.on)[0];
  const delimiter = used.on ? used.d : "";
  const skip = titleRows(Papa.parse<string[]>(clean, { delimiter, preview: 20 }).data);
  const out = Papa.parse<Record<string, string>>(clean, {
    header: true,
    delimiter,
    skipFirstNLines: skip,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
  });
  const warnings = out.errors.slice(0, 5).map((e) => `Row ${(e.row ?? 0) + 1}: ${e.message}`);
  return { fileName, headers: (out.meta.fields ?? []).filter(Boolean), rows: out.data, warnings };
}

/** Excel on a Portuguese, Spanish or French machine saves "CSV" in ANSI, not UTF-8. */
export function decodeText(bytes: ArrayBuffer) {
  const [a, b] = new Uint8Array(bytes);
  if (a === 0xff && b === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (a === 0xfe && b === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** A readable document with no table in it: its text can still be given to a model. */
export class NoTableError extends Error {
  constructor(
    public fileName: string,
    public text: string,
  ) {
    super(`${fileName} has no table.`);
  }
}

/** Reads a file in the browser. A workbook or document gives one table per sheet or table that has rows. */
export async function readTables(file: File): Promise<RawTable[]> {
  if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} is larger than 25 MB.`);
  if (/\.(csv|tsv|txt)$/i.test(file.name)) return [parseCsv(decodeText(await file.arrayBuffer()), file.name)];
  if (/\.(pdf|docx)$/i.test(file.name)) {
    const data = await file.arrayBuffer();
    const { tables, text } = /\.pdf$/i.test(file.name) ? await (await import("./pdf")).readPdf(data, file.name) : await (await import("./docx")).readDocx(data, file.name);
    if (tables.length) return tables;
    if (text.replace(/\s/g, "").length < 10) throw new Error(`${file.name} has no readable text. A scanned page is a picture: save the data as a table instead.`);
    throw new NoTableError(file.name, text);
  }
  if (!/\.(xlsx|xlsm|xls|ods)$/i.test(file.name)) throw new Error(`${file.name}: supported files are Excel, CSV, TSV, ODS, PDF and Word (.docx).`);
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
  const tables = wb.SheetNames.map((sheet) => {
    // raw values keep dates as serial numbers, which parseDate understands
    const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheet], { header: 1, raw: true, defval: "", blankrows: false });
    return tableFromGrid(grid, wb.SheetNames.length > 1 ? `${file.name} · ${sheet}` : file.name);
  }).filter((t) => t.rows.length);
  if (!tables.length) throw new Error(`${file.name} has no data rows.`);
  return tables;
}

export const readFile = async (file: File) => (await readTables(file))[0];
