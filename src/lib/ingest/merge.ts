import type { RawTable } from "./read";

/** Tables of the same source with the same columns become one; any other is reported, never silently dropped. */
export function mergeTables(tables: RawTable[]): { table: RawTable; left: string[] } {
  const columns = (t: RawTable) => [...t.headers].sort().join("|");
  const rows = (t: RawTable) => t.rows.length;
  // the largest set of columns in common wins
  const main = [...tables].sort((a, b) => tables.filter((t) => columns(t) === columns(b)).reduce((n, t) => n + rows(t), 0) - tables.filter((t) => columns(t) === columns(a)).reduce((n, t) => n + rows(t), 0))[0];
  const same = tables.filter((t) => columns(t) === columns(main));
  return {
    table: same.length === 1 ? main : { fileName: same.map((t) => t.fileName).join(" + "), headers: main.headers, rows: same.flatMap((t) => t.rows), warnings: same.flatMap((t) => t.warnings) },
    left: tables.filter((t) => !same.includes(t)).map((t) => t.fileName),
  };
}
