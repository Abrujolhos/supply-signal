// One-click start: builds if needed, serves the app and opens it in its own window.
// Closing the window stops the server. Used by the desktop shortcut (npm run shortcut).
import { execSync, spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const PORT = 4173;
const URL_ = `http://localhost:${PORT}`;
process.chdir(resolve(import.meta.dirname, ".."));
process.env.PORT = String(PORT);

// the product name from branding.json (next to package.json, or next to app/ in the release zip)
let NAME = "Supply Signal";
try {
  NAME = JSON.parse(readFileSync("branding.json", "utf8")).name?.trim() || NAME;
} catch {
  // no branding file: keep the default name
}

function fail(message) {
  console.error(message);
  if (process.platform === "win32") {
    spawnSync("powershell", ["-NoProfile", "-Command", "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.MessageBox]::Show($env:SS_MESSAGE, $env:SS_TITLE) | Out-Null"], {
      env: { ...process.env, SS_MESSAGE: message, SS_TITLE: NAME },
      windowsHide: true,
    });
  }
  process.exit(1);
}

/** "ours", "other" (another program holds the port) or "free". */
async function portState() {
  try {
    const response = await fetch(`http://127.0.0.1:${PORT}/api/health`, { signal: AbortSignal.timeout(2000) });
    const body = await response.json().catch(() => null);
    return body?.app === "supply-signal" ? "ours" : "other";
  } catch (error) {
    return error.cause?.code === "ECONNREFUSED" ? "free" : "other";
  }
}

// the shortcut has no console: without this a late error would end the program silently
process.on("uncaughtException", (error) => fail(`${NAME} stopped: ${error.message}`));

const browser = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA]
  .filter(Boolean)
  .flatMap((base) => [join(base, "Google/Chrome/Application/chrome.exe"), join(base, "Microsoft/Edge/Application/msedge.exe")])
  .find((path) => existsSync(path));
if (!browser) fail("Google Chrome or Microsoft Edge is required.");

const state = await portState();
if (state === "other") fail(`Port ${PORT} is being used by another program. Close it and try again.`);
if (state === "free") {
  if (!existsSync("out/index.html")) {
    try {
      execSync("npm run build", { stdio: "ignore", windowsHide: true });
    } catch {
      fail("The application could not be built. Run `npm install` and `npm run build` in the project folder to see the error.");
    }
  }
  await import("./serve.mjs");
}

// a dedicated profile: no extensions or personal tabs, and the process lasts as long as the window
const profile = join(process.env.LOCALAPPDATA ?? ".", "SupplySignal", "browser");
const window_ = spawn(browser, [`--app=${URL_}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-background-mode", "--disable-features=Translate", "--start-maximized"], { stdio: "ignore" });
window_.on("error", () => fail("The browser window could not be opened."));
window_.on("exit", () => process.exit(0));
