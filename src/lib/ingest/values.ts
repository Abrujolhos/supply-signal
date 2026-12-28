/** Tolerant parsers for the formats found in real procurement exports. */

const CURRENCIES: [string, RegExp][] = [["€", /€|(?<![a-z])eur(o|os)?(?![a-z])/i], ["$", /\$|(?<![a-z])usd(?![a-z])/i], ["£", /£|(?<![a-z])gbp(?![a-z])/i]];
/** The currency a cell or heading names, "" when it names none. "total_usd" and "USD" both count. */
export const currencyOf = (text: string) => CURRENCIES.find(([, pattern]) => pattern.test(text.replace(/_/g, " ")))?.[0] ?? "";

export function parseNumber(raw: string): number | null {
  let s = String(raw ?? "").replace(/[\s€$£]|EUR|USD|GBP/gi, "");
  if (!s) return null;
  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    // the right-most separator is the decimal one
    s = comma > dot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (comma >= 0) {
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

// English and Portuguese abbreviations
const MONTHS: Record<string, number> = { jan: 1, feb: 2, fev: 2, mar: 3, apr: 4, abr: 4, may: 5, mai: 5, jun: 6, jul: 7, aug: 8, ago: 8, sep: 9, set: 9, oct: 10, out: 10, nov: 11, dec: 12, dez: 12 };

function iso(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return t.toISOString().slice(0, 10);
}

/** ISO, dd/mm/yyyy (day first unless impossible) and Excel serial numbers. */
export function parseDate(raw: string, monthFirst = false): string | null {
  const s = String(raw ?? "").trim();
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) {
    const [a, b] = [+m[1], +m[2]];
    return b > 12 || (monthFirst && a <= 12) ? iso(+m[3], a, b) : iso(+m[3], b, a);
  }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})(?!\d)/);
  if (m) return parseDate(`${m[1]}/${m[2]}/20${m[3]}`, monthFirst);
  // "5 Jan 2026", "5-jan-26", "Jan 5, 2026"
  m = s.match(/^(\d{1,2})[- ]([A-Za-z]{3})[a-z]*[- ,]+(\d{2,4})/);
  if (m) return MONTHS[m[2].toLowerCase()] ? iso(+m[3] < 100 ? 2000 + +m[3] : +m[3], MONTHS[m[2].toLowerCase()], +m[1]) : null;
  m = s.match(/^([A-Za-z]{3})[a-z]*[- ](\d{1,2})[- ,]+(\d{4})/);
  if (m) return MONTHS[m[1].toLowerCase()] ? iso(+m[3], MONTHS[m[1].toLowerCase()], +m[2]) : null;
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const days = Math.floor(Number(s));
    if (days > 30000 && days < 70000) return new Date(Date.UTC(1899, 11, 30) + days * 86400000).toISOString().slice(0, 10);
  }
  return null;
}

/** One value such as 01/25/2026 shows that the whole column is written month first. */
export function writtenMonthFirst(values: string[]) {
  const parts = values.map((v) => String(v).trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/));
  return parts.some((m) => m && +m[2] > 12 && +m[1] <= 12) && !parts.some((m) => m && +m[1] > 12);
}

export type ColumnType = "empty" | "date" | "number" | "identifier" | "text";

export function detectType(values: string[]): ColumnType {
  const sample = values.filter((v) => v !== "").slice(0, 200);
  if (!sample.length) return "empty";
  const share = (fn: (v: string) => boolean) => sample.filter(fn).length / sample.length;
  if (share((v) => /[-/.]/.test(v) && parseDate(v) !== null) > 0.9) return "date";
  if (share((v) => parseNumber(v) !== null) > 0.9) return "number";
  if (share((v) => /^[A-Za-z]{1,6}[-_ ]?\d+$/.test(v)) > 0.9) return "identifier";
  return "text";
}
