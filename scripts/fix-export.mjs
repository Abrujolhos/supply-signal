// Next's static export on Windows writes segment prefetch files as folders
// (out/data/__next.data/__PAGE__.txt) while the client asks for a dotted name
// (out/data/__next.data.__PAGE__.txt). This copies them to the expected names.
import { copyFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

function flatten(folder, prefix, parent) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const name = `${prefix}.${entry.name}`;
    const path = join(folder, entry.name);
    if (entry.isDirectory()) flatten(path, name, parent);
    else copyFileSync(path, join(parent, name));
  }
}

function walk(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const path = join(folder, entry.name);
    if (entry.name.startsWith("__next.")) flatten(path, entry.name, folder);
    else walk(path);
  }
}

walk("out");
