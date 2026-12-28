/** Word documents: tables are read as tables, the rest is handed over as text. */
import { tableFromGrid } from "./grid";
import type { RawTable } from "./read";

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const plain = (html: string) =>
  html
    .replace(/<\/(p|li|h\d|tr)>|<br\s*\/?>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e])
    .trim();

export async function readDocx(data: ArrayBuffer, fileName: string): Promise<{ tables: RawTable[]; text: string }> {
  const mammoth = (await import("mammoth")).default;
  // the Node build of the library reads a Buffer, the browser build an ArrayBuffer
  const input = typeof window === "undefined" ? { buffer: Buffer.from(data) } : { arrayBuffer: data };
  const html = (await mammoth.convertToHtml(input).catch(() => Promise.reject(new Error(`${fileName} is not a readable Word document.`)))).value;
  const grids = [...html.matchAll(/<table>([\s\S]*?)<\/table>/g)].map((t) =>
    [...t[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => plain(c[1]).replace(/\s+/g, " "))),
  );
  const tables = grids
    .map((grid, i) => tableFromGrid(grid, grids.length > 1 ? `${fileName} · table ${i + 1}` : fileName))
    .filter((t) => t.rows.length && t.headers.length > 1);
  return { tables, text: plain(html) };
}
