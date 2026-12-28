// Entry point for MCP clients: node <project>/scripts/mcp.mjs
import { resolve } from "node:path";
import { register as cjs } from "tsx/cjs/api";
import { register } from "tsx/esm/api";

process.chdir(resolve(import.meta.dirname, ".."));
// the sources are loaded as CommonJS, so both loaders are needed for the "@/" paths
cjs();
register();
await import("../src/mcp/server.ts");
