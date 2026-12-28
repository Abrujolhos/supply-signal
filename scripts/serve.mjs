// Starts scripts/server.ts (TypeScript, with the "@/" paths) without a build step.
import { register as cjs } from "tsx/cjs/api";
import { register } from "tsx/esm/api";

// the sources are loaded as CommonJS, so both loaders are needed for the "@/" paths
cjs();
register();
await import("./server.ts");
