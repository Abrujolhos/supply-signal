/** Text PDFs: the position of each word on the page says which row and column it belongs to. */
import { tableFromGrid } from "./grid";
import type { RawTable } from "./read";
import { normHeader, SCHEMAS } from "./schema";
import { parseDate } from "./values";

interface Item {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Cell {
  x: number;
  end: number;
  text: string;
}
interface Line {
  y: number;
  h: number;
  cells: Cell[];
  items: Item[];
}

const KNOWN = new Set(Object.values(SCHEMAS).flatMap((specs) => specs.flatMap((s) => s.synonyms)));
const PAGE_NUMBER = /^(page|p[aá]gina)\s*\d+/i;
// how a date starts, even when the rest of it went to the next line
const DATE_START = /^\s*(\d{1,4}[-/.]\s?\d{1,2}|\d{1,2}[- ][A-Za-z]{3}|[A-Za-z]{3}[a-z]*[- ]\d{1,2}|\d{5}$)/;

/** Pieces of one line, joined where they are closer than `gap` text heights. */
function join(items: Item[], h: number, gap: number): Cell[] {
  const cells: Cell[] = [];
  for (const item of items) {
    const last = cells[cells.length - 1];
    const space = last ? item.x - last.end : Infinity;
    if (last && space < h * gap) {
      last.text += (space > h * 0.15 ? " " : "") + item.str.trim();
      last.end = item.x + item.w;
    } else cells.push({ x: item.x, end: item.x + item.w, text: item.str.trim() });
  }
  return cells;
}

function toLines(items: Item[]): Line[] {
  const lines: { y: number; h: number; items: Item[] }[] = [];
  for (const item of items.filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - item.y) < Math.max(last.h, item.h) * 0.5) last.items.push(item);
    else lines.push({ y: item.y, h: item.h, items: [item] });
  }
  // words of one sentence sit a space apart; columns sit further apart
  return lines.map((l) => {
    const sorted = l.items.sort((a, b) => a.x - b.x);
    return { y: l.y, h: l.h, items: sorted, cells: join(sorted, l.h, 0.6) };
  });
}

/** A heading line names at least two fields the analysis knows. */
const isHeader = (line: Line) => line.cells.length >= 2 && line.cells.filter((c) => KNOWN.has(normHeader(c.text))).length >= 2;
const titles = (line: Line) => line.cells.map((c) => c.text).join("|");

interface Placed {
  page: number;
  y: number;
  h: number;
  row: string[];
  /** Height of the date when it was written over two lines. */
  mid?: number;
}

/**
 * Where one column ends and the next begins: the widest strip that the fewest lines write on, between the
 * middles of two headings. Headings may be centred or right-aligned, so their own edges say little.
 */
function boundaries(head: Cell[], lines: Line[]): number[] {
  const spans = lines.map((l) => join(l.items, l.h, 0.5)).filter((cells) => cells.length >= 2).flat();
  return head.slice(1).map((next, i) => {
    const from = (head[i].x + head[i].end) / 2;
    const to = (next.x + next.end) / 2;
    let best = { at: (head[i].end + next.x) / 2, cover: Infinity, width: 0 };
    let start = from;
    let cover = -1;
    for (let x = from; x <= to + 0.5; x += 0.5) {
      const here = x > to ? -2 : spans.reduce((n, c) => n + (c.x < x && c.end > x ? 1 : 0), 0);
      if (here === cover) continue;
      const width = x - start;
      if (cover >= 0 && (cover < best.cover || (cover === best.cover && width > best.width))) best = { at: start + width / 2, cover, width };
      start = x;
      cover = here;
    }
    return best.at;
  });
}

/** Which column each piece of a line belongs to. */
function place(line: Line, edges: number[], columns: number) {
  const parts: Item[][] = Array.from({ length: columns }, () => []);
  for (const item of line.items) {
    const centre = item.x + item.w / 2;
    parts[edges.filter((edge) => centre > edge).length].push(item);
  }
  return parts.map((items) => join(items, line.h, Infinity)[0]?.text ?? "");
}

// a word cut at a hyphen or slash continues without a space
const glue = (pieces: string[]) => pieces.reduce((all, next) => (!all ? next : /[-/]$/.test(all) ? all + next : `${all} ${next}`), "");

/**
 * A cell with several lines spills above or below the line that holds the date, depending on whether the
 * document aligns cells to the top, middle or bottom. Each loose line joins the nearest row, closest first.
 */
function assemble(head: Cell[], lines: Placed[]): { rows: string[][]; outside: number } {
  const dated = head.findIndex((c) => /date|data|fecha/.test(normHeader(c.text)));
  // the column every real row fills: the date, or the first one in a list without dates
  const anchor = Math.max(0, dated);
  const count = (row: string[]) => row.filter(Boolean).length;
  // a date cut in two ("2023-" above "03-01") is one date, sitting halfway between its pieces
  if (dated >= 0) {
    lines.forEach((l, i) => {
      if (!/^(\d{4}[-/.]|\d{1,2}[-/.]\d{1,2}[-/.])$/.test(l.row[dated])) return;
      const rest = lines.slice(i + 1, i + 5).find((n) => n.page === l.page && l.y - n.y < l.h * 2.6 && /^(\d{1,2}([-/.]\d{1,2})?|\d{2}|\d{4})$/.test(n.row[dated]));
      if (!rest) return;
      l.row[dated] += rest.row[dated];
      rest.row[dated] = "";
      // the piece that stays gives up its place to the middle of the two
      l.mid = (l.y + rest.y) / 2;
    });
  }
  const starts = lines.map((l, i) => {
    if (count(l.row) < 2 || !l.row[anchor]) return false;
    if (dated >= 0) return DATE_START.test(l.row[anchor]);
    // without dates, a word left open by a hyphen on the line above shows that this one continues it
    const above = lines[i - 1];
    return !(above && above.page === l.page && above.y - l.y < l.h * 1.6 && above.row.some((text, c) => /\w-$/.test(text) && l.row[c]));
  });
  const groups = lines.filter((_, i) => starts[i]).map((l) => [l]);
  let loose = lines.filter((_, i) => !starts[i]);
  const bareFigure = (row: string[]) => row.some((text, i) => i !== anchor && /^[\d.,]+$/.test(text));
  const wrapped = (l: Placed) => (count(l.row) < head.length || Boolean(l.row[anchor])) && !bareFigure(l.row);

  for (;;) {
    let best: { line: Placed; group: Placed[]; score: number } | null = null;
    for (const line of loose) {
      for (const group of groups) {
        for (const member of group) {
          const gap = Math.abs((member.mid ?? member.y) - line.y);
          if (member.page !== line.page || gap >= line.h * 1.8) continue;
          // half a line away is inside the same row: single values centred beside a cell of two lines
          if (gap >= line.h * 0.9 && !wrapped(line)) continue;
          // at equal distance the row above wins: top alignment is the most common
          const score = gap + (group[0].y > line.y ? 0 : 0.01);
          if (!best || score < best.score) best = { line, group, score };
        }
      }
    }
    if (!best) break;
    best.group.push(best.line);
    loose = loose.filter((l) => l !== best.line);
  }

  // what is left and still looks like a row is kept, so that the import lists why it was rejected
  const orphans = loose.filter((l) => count(l.row) >= 2);
  const rows = [...groups, ...orphans.map((l) => [l])]
    .sort((x, y) => x[0].page - y[0].page || y[0].y - x[0].y)
    .map((group) => {
      const ordered = [...group].sort((x, y) => y.y - x.y);
      return head.map((_, i) => glue(ordered.map((l) => l.row[i]).filter(Boolean)));
    });
  return { rows, outside: loose.length - orphans.length };
}

/** Signs that rows or columns were mixed up: two dates in one cell, no date at all, or an identifier in pieces. */
function unreliable(head: string[], rows: string[][]) {
  const date = head.findIndex((h) => /date|data|fecha/.test(normHeader(h)));
  const broken = rows.filter((row) =>
    date >= 0
      ? parseDate(row[date]) === null || (row[date].match(/\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}/g)?.length ?? 0) > 1
      : row.some((text, i) => /(^|[^a-z])(id|code|codigo)$|id$/i.test(head[i].trim()) && /\S-\s|\s\S+-$|-$/.test(text)),
  ).length;
  return rows.length > 0 && broken > (date >= 0 ? rows.length * 0.1 : 0);
}

function toTables(lines: (Line & { page: number })[], fileName: string): { tables: RawTable[]; outside: number } {
  const found: { header: Line; lines: (Line & { page: number })[] }[] = [];
  for (const line of lines) {
    const current = found[found.length - 1];
    if (isHeader(line)) {
      // the heading repeats on every page
      if (!current || titles(current.header) !== titles(line)) found.push({ header: line, lines: [] });
      continue;
    }
    if (!current || (line.cells.length === 1 && PAGE_NUMBER.test(line.cells[0].text))) continue;
    current.lines.push(line);
  }
  let outside = 0;
  const full = found
    .map((t) => {
      const head = t.header.cells;
      const edges = boundaries(head, [t.header, ...t.lines]);
      const table = assemble(head, t.lines.map((l) => ({ page: l.page, y: l.y, h: l.h, row: place(l, edges, head.length) })));
      outside += table.outside;
      if (unreliable(head.map((c) => c.text), table.rows))
        throw new Error(`The table in ${fileName} could not be read reliably: cells of neighbouring rows run into each other. Export the data as Excel, CSV or Word.`);
      return { head: head.map((c) => c.text), rows: table.rows };
    })
    .filter((t) => t.rows.length);
  return { outside, tables: full.map((t, i) => tableFromGrid([t.head, ...t.rows], full.length > 1 ? `${fileName} · table ${i + 1}` : fileName)) };
}

export async function readPdf(data: ArrayBuffer, fileName: string): Promise<{ tables: RawTable[]; text: string }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (typeof window !== "undefined") pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: new Uint8Array(data), verbosity: 0 });
  const doc = await task.promise.catch((e: Error) => {
    throw new Error(e.name === "PasswordException" ? `${fileName} is protected by a password.` : `${fileName} is not a readable PDF.`);
  });
  const lines: (Line & { page: number })[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    const items = content.items.flatMap((i) => ("str" in i ? [{ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: i.height || Math.abs(i.transform[3]) }] : []));
    lines.push(...toLines(items).map((line) => ({ ...line, page: n })));
  }
  await task.destroy();
  const text = lines.map((l) => l.cells.map((c) => c.text).join("  ")).join("\n");
  const { tables, outside } = toTables(lines, fileName);
  if (tables.length && outside) tables[0].warnings.push(`${outside} lines of text outside the table were not read.`);
  return { tables, text };
}
