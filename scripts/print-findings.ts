/** Prints what the engine finds on the demo data: `npx tsx scripts/print-findings.ts`. */
import { loadDemo } from "../tests/helpers";

const { analysis } = loadDemo();
for (const f of analysis.findings)
  console.log(`${f.priority.padEnd(6)} ${String(f.priorityScore).padStart(3)} ${f.confidence.padEnd(6)} ${f.id} | ${f.description}`);
console.log("quality", analysis.quality.score, "coverage", analysis.coverage);
