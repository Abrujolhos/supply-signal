// Local server: the exported app in ./out plus the /api endpoints. Loaded through serve.mjs.
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { handleApi } from "@/server/api";
import { BRAND } from "@/lib/branding";

const project = resolve(import.meta.dirname, "..");
const root = join(project, "out");
const port = Number(process.env.PORT || 4173);
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".png": "image/png", ".csv": "text/csv; charset=utf-8", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
};

if (!existsSync(root)) {
  console.error("No build found. Run `npm run build` first.");
  process.exit(1);
}

// the same security headers as production, so the browser tests exercise them
const HEADERS = Object.fromEntries(JSON.parse(readFileSync(join(project, "vercel.json"), "utf8")).headers[0].headers.map((h: { key: string; value: string }) => [h.key, h.value]));

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname.startsWith("/api/")) return void handleApi(req, res, url);
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return res.writeHead(400).end();
  }
  let file = resolve(join(root, path));
  if (file !== root && !file.startsWith(root + sep)) return res.writeHead(403).end();
  // a route can be both a folder (/data) and a page (data.html)
  const candidates = [file, join(file, "index.html"), `${file.replace(/[\\/]$/, "")}.html`];
  file = candidates.find((f) => existsSync(f) && statSync(f).isFile()) ?? join(root, "404.html");
  res.writeHead(file.endsWith("404.html") ? 404 : 200, { ...HEADERS, "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  createReadStream(file)
    .on("error", () => res.destroy())
    .pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`${BRAND.name} on http://localhost:${port}`));
