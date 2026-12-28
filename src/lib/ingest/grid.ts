import type { RawTable } from "./read";

/** Report exports often put a title, a date or a blank line above the table: how many rows to skip. */
export function titleRows(grid: unknown[][]) {
  const filled = grid.slice(0, 20).map((row) => row.filter((v) => String(v ?? "").trim() !== "").length);
  const widest = Math.max(0, ...filled);
  return Math.max(0, filled.findIndex((n) => n > 2 || n >= widest * 0.8));
}

/** Rows of cells, header included somewhere near the top, as a table. */
export function tableFromGrid(grid: unknown[][], fileName: string): RawTable {
  const from = grid.slice(titleRows(grid));
  const headers = (from[0] ?? []).map((h) => String(h).trim());
  const rows = from.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, String(r[i] ?? "")])));
  return { fileName, headers: headers.filter(Boolean), rows, warnings: [] };
}
