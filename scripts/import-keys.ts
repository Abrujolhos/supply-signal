// Stores an API key, encrypted for this Windows user: npm run keys:import -- <openrouter|openai> <file containing the key>
import { readFileSync } from "node:fs";
import { keySource, saveKey } from "@/server/store";

const [provider, path] = process.argv.slice(2);
if ((provider !== "openrouter" && provider !== "openai") || !path) {
  console.error("Usage: npm run keys:import -- <openrouter|openai> <file containing the key>");
  process.exit(1);
}
const text = readFileSync(path, "utf8");
saveKey(provider, (text.match(/sk-[\w-]{20,}/) ?? [text.trim()])[0]);
console.log(`${provider}: ${keySource(provider)} (stored encrypted, never shown)`);
