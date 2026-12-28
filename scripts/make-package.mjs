// Builds release/SupplySignal and its zip: a folder that runs on a Windows PC with nothing installed.
// Run `npm run package`. Only what is listed here goes in: no keys, no notes, no git history.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { build } from "esbuild";
import { thirdPartyNotices } from "./third-party-notices.mjs";

process.chdir(resolve(import.meta.dirname, ".."));
const brand = JSON.parse(readFileSync("branding.json", "utf8"));
const NAME = (brand.name || "Supply Signal").trim();
const TAGLINE = (brand.tagline || "").trim();
const START = `Start ${NAME.replace(/[\\/:*?"<>|]/g, "")}.cmd`;
if (process.platform !== "win32") throw new Error("The package is built on Windows: it carries this computer's node.exe.");
const keyAt = process.argv.indexOf("--key-file");
const keyFile = keyAt > 0 ? resolve(process.argv[keyAt + 1] ?? "") : "";
for (const needed of ["out/index.html", "examples", ...(keyFile ? [keyFile] : [])]) if (!existsSync(needed)) throw new Error(`Missing ${needed}. Run the build first.`);

const dir = "release/SupplySignal";
const app = join(dir, "app");
rmSync("release", { recursive: true, force: true });
mkdirSync(join(dir, "runtime"), { recursive: true });
cpSync(process.execPath, join(dir, "runtime", "node.exe"));
cpSync("out", join(app, "out"), { recursive: true });
cpSync("vercel.json", join(app, "vercel.json"));
cpSync("branding.json", join(app, "branding.json"));
// anyone who has the zip can read this key: it must be a separate one, with a spending limit
if (keyFile) writeFileSync(join(app, "openrouter.key"), readFileSync(keyFile, "utf8").trim());
cpSync("scripts/launch.mjs", join(app, "scripts", "launch.mjs"));
cpSync("examples", join(dir, "examples"), { recursive: true });
cpSync("LICENSE", join(dir, "LICENSE.txt"));
// licence notices: this project, the fonts, the Node.js runtime and the npm packages inside the build
mkdirSync(join(dir, "licences"), { recursive: true });
cpSync("NOTICE.md", join(dir, "licences", "NOTICE.md"));
cpSync("src/app/fonts/OFL-inter.txt", join(dir, "licences", "OFL-inter.txt"));
cpSync("src/app/fonts/OFL-literata.txt", join(dir, "licences", "OFL-literata.txt"));
const nodeLicence = join(dirname(process.execPath), "LICENSE");
if (existsSync(nodeLicence)) cpSync(nodeLicence, join(dir, "licences", "NODE-LICENSE.txt"));
else {
  // the Windows installer does not keep the file: take the one published for this exact version
  const response = await fetch(`https://raw.githubusercontent.com/nodejs/node/${process.version}/LICENSE`);
  if (!response.ok) throw new Error(`Could not get the Node.js ${process.version} licence (HTTP ${response.status}). Put it next to node.exe and run again.`);
  writeFileSync(join(dir, "licences", "NODE-LICENSE.txt"), await response.text());
}
const packages = thirdPartyNotices(join(dir, "licences", "THIRD-PARTY-NOTICES.txt"));
cpSync("launcher/supply-signal.ico", join(dir, "supply-signal.ico"));

// one file, so that no node_modules folder is needed
await build({
  entryPoints: ["scripts/server.ts"],
  outfile: join(app, "scripts", "serve.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  logLevel: "warning",
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
});

const crlf = (lines) => lines.join("\r\n") + "\r\n";
writeFileSync(
  join(dir, START),
  crlf(["@echo off", `start "${NAME.replace(/["%^&|<>]/g, "")}" /min "%~dp0runtime\\node.exe" "%~dp0app\\scripts\\launch.mjs"`]),
);
writeFileSync(
  join(dir, "START HERE.txt"),
  crlf([
    TAGLINE ? `${NAME} - ${TAGLINE}` : NAME,
    "Open-source software (MIT licence, see LICENSE.txt). All data included is fictional.",
    "",
    "START",
    "1. Extract the whole zip to a folder (do not run it from inside the zip).",
    `2. Double-click "${START}". Nothing needs to be installed.`,
    "   If Windows asks, choose \"More info\" and \"Run anyway\". A small minimised window stays open while the app runs.",
    "3. The app opens in its own Chrome or Edge window. Closing that window stops it.",
    "",
    "USE IT",
    "1. In \"Data Room\", drop your files (Excel, CSV, PDF or Word; a workbook may hold several sheets).",
    "   Needed: consumer feedback. Add procurement records, product catalogue and supplier list to see more.",
    "2. Look at \"Overview\" and \"Intelligence Findings\". Each finding shows its evidence and what happens",
    "   next if nothing is done, if you act now, or if you act late.",
    "3. Export \"Executive Brief\" as PDF or Excel.",
    "4. Press \"New analysis\" to clear everything and load other files.",
    "",
    "The folders under \"examples\" are small fictional data sets to try and to copy the column names from.",
    "",
    "AI ANALYSIS",
    ...(keyFile
      ? ["Works as soon as the app opens. The included key uses free models, which may keep what they receive."]
      : [
          "Open \"AI & Integrations\" and add your own key: OpenRouter (free models exist), OpenAI, or any other",
          "service under \"Use your own model\" (Claude, Gemini, Mistral, Groq, LM Studio...). Press \"Save and test\".",
          "Without a key the findings, scenarios and reports still work; only the AI texts are missing.",
        ]),
    "Your files are read on this computer. Only computed evidence and a few sample comments go to the model,",
    "and for your own files only after you allow it (one button, asked again after \"New analysis\").",
    "\"Read it with AI\", offered for a document without a table, sends its whole text.",
    "",
    "LICENCES",
    "This app is MIT-licensed (LICENSE.txt). The folder \"licences\" holds the notices of everything it carries:",
    "NOTICE.md, the font licences (OFL-inter.txt, OFL-literata.txt), the Node.js licence for runtime\\node.exe",
    "(NODE-LICENSE.txt) and the npm packages inside the build (THIRD-PARTY-NOTICES.txt).",
    "",
    "PROBLEMS",
    "- Nothing opens: Google Chrome or Microsoft Edge must be installed.",
    "- \"Port 4173 is being used\": close the other program, or an earlier copy of this app.",
  ]),
);

execFileSync(join(process.env.SystemRoot, "System32", "tar.exe"), ["-a", "-c", "-f", "SupplySignal.zip", "SupplySignal"], { cwd: "release" });
console.log(`release/SupplySignal.zip ${(statSync("release/SupplySignal.zip").size / 1048576).toFixed(1)} MB, notices for ${packages} packages`);
