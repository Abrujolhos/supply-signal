// Writes THIRD-PARTY-NOTICES.txt: every production dependency installed on this machine
// (name, version, licence, URL), then the licence text each package ships. Used by make-package.mjs.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function thirdPartyNotices(outFile) {
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  const rows = [];
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (!path || entry.dev || entry.devOptional) continue;
    // optional packages for other platforms are not installed here, and not shipped
    if (!existsSync(join(path, "package.json"))) continue;
    const pkg = JSON.parse(readFileSync(join(path, "package.json"), "utf8"));
    const repo = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url;
    const url = (pkg.homepage || repo || `https://www.npmjs.com/package/${pkg.name}`).replace(/^git\+/, "").replace(/\.git$/, "");
    const licenceFile = readdirSync(path).find((f) => /^(licen[cs]e|copying|notice)(\.|$)/i.test(f));
    rows.push({ name: pkg.name, version: pkg.version, licence: entry.license ?? pkg.license ?? "see package", url, text: licenceFile ? readFileSync(join(path, licenceFile), "utf8").trim() : "" });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
  const unique = rows.filter((r, i) => i === 0 || r.name !== rows[i - 1].name || r.version !== rows[i - 1].version);
  const lines = [
    "THIRD-PARTY NOTICES",
    "",
    "Production dependencies of this application, as installed when the release was built.",
    "The release ships the built web app (app/out) and one bundled server file (app/scripts/serve.mjs),",
    "which contain parts of these packages. Each keeps its own licence.",
    "The fonts (SIL Open Font License 1.1) and the Node.js runtime have their own files in this folder.",
    "",
    "NAME | VERSION | LICENCE | URL",
    ...unique.map((r) => `${r.name} | ${r.version} | ${r.licence} | ${r.url}`),
    "",
    "LICENCE TEXTS",
  ];
  for (const r of unique) {
    lines.push("", "-".repeat(72), `${r.name} ${r.version} (${r.licence})`, "-".repeat(72), r.text || `No licence file in the package. Licence: ${r.licence}. See ${r.url}`);
  }
  writeFileSync(outFile, lines.join("\r\n") + "\r\n");
  return unique.length;
}
