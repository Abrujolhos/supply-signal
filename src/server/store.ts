/**
 * Local state of the server, kept outside the repository (%LOCALAPPDATA%\SupplySignal):
 * API keys encrypted for the current Windows user (DPAPI), settings, cached answers and a usage log.
 */
import { spawnSync } from "node:child_process";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { AiResult, ChainStep, ProviderId } from "@/lib/ai/contracts";

export const HOME = process.env.SUPPLY_HOME || join(process.env.LOCALAPPDATA || join(homedir(), ".local", "share"), "SupplySignal");
const file = (name: string) => join(HOME, name);
const ENV_NAMES: Record<ProviderId, string> = { openrouter: "OPENROUTER_API_KEY", openai: "OPENAI_API_KEY", ollama: "", custom: "SUPPLY_CUSTOM_API_KEY" };

export const DEFAULT_CHAIN: ChainStep[] = [
  { provider: "openrouter", model: "meta/muse-ember-1.1:free", enabled: true },
  { provider: "openrouter", model: "nvidia/nemotron-3.5-super-vl:free", enabled: true },
  { provider: "openai", model: "gpt-5.6-luna", enabled: true },
  { provider: "ollama", model: "qwen2.5:3b", enabled: true },
];

export interface Settings {
  chain: ChainStep[];
  /** Off: only synthetic data may be sent to cloud models. */
  allowRealData: boolean;
  openaiDailyLimit: number;
  /** Address of the reader's own OpenAI-compatible service. */
  customUrl: string;
}

function read<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file(name), "utf8")) as T;
  } catch {
    return fallback;
  }
}

function write(name: string, value: unknown) {
  mkdirSync(HOME, { recursive: true });
  writeFileSync(file(name), JSON.stringify(value, null, 1));
}

export const settings = (): Settings => ({ chain: DEFAULT_CHAIN, allowRealData: false, openaiDailyLimit: 200, customUrl: "", ...read<Partial<Settings>>("settings.json", {}) });
export const saveSettings = (patch: Partial<Settings>) => write("settings.json", { ...settings(), ...patch });

function dpapi(mode: "protect" | "open", value: string): string {
  if (process.platform !== "win32") throw new Error("Saving keys needs Windows. Set the environment variable instead.");
  const script =
    mode === "protect"
      ? "ConvertTo-SecureString $env:SS_VALUE -AsPlainText -Force | ConvertFrom-SecureString"
      : "[System.Net.NetworkCredential]::new('', (ConvertTo-SecureString $env:SS_VALUE)).Password";
  const run = spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], { env: { ...process.env, SS_VALUE: value }, encoding: "utf8", windowsHide: true, timeout: 15_000 });
  if (run.status !== 0) throw new Error("Windows could not protect or read the key.");
  return run.stdout.trim();
}

const opened = new Map<string, string>();

/** A limited key placed next to the app by `npm run package -- --key-file`. A key typed in the app wins. */
function includedKey(provider: ProviderId): string | null {
  if (provider !== "openrouter") return null;
  try {
    return readFileSync(join(process.cwd(), "openrouter.key"), "utf8").trim() || null;
  } catch {
    return null;
  }
}

/** A model server on this computer usually asks for no key. */
export const isLocalUrl = (url: string) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url);

export function keyFor(provider: ProviderId): string | null {
  if (provider === "ollama") return "local";
  const fromEnv = process.env[ENV_NAMES[provider]];
  if (fromEnv) return fromEnv;
  const sealed = read<Record<string, string>>("keys.json", {})[provider];
  if (!sealed) return provider === "custom" && isLocalUrl(settings().customUrl) ? "local" : includedKey(provider);
  if (!opened.has(sealed)) opened.set(sealed, dpapi("open", sealed));
  return opened.get(sealed)!;
}

export function keySource(provider: ProviderId): "environment" | "saved" | "included" | "local" | "missing" {
  if (provider === "ollama" || (provider === "custom" && isLocalUrl(settings().customUrl) && !read<Record<string, string>>("keys.json", {}).custom)) return "local";
  if (process.env[ENV_NAMES[provider]]) return "environment";
  if (read<Record<string, string>>("keys.json", {})[provider]) return "saved";
  return includedKey(provider) ? "included" : "missing";
}

export function saveKey(provider: "openrouter" | "openai" | "custom", key: string) {
  const keys = read<Record<string, string>>("keys.json", {});
  if (key) keys[provider] = dpapi("protect", key);
  else delete keys[provider];
  write("keys.json", keys);
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** The token is shown once; only its hash is kept. */
export function newApiToken(): string {
  const token = `ss_${randomBytes(24).toString("base64url")}`;
  write("token.json", { hash: sha(token), createdAt: new Date().toISOString() });
  return token;
}

export function checkApiToken(token: string): boolean {
  const stored = read<{ hash?: string }>("token.json", {}).hash;
  return Boolean(stored && token) && timingSafeEqual(Buffer.from(stored!), Buffer.from(sha(token)));
}

export const cacheKey = (parts: unknown) => sha(JSON.stringify(parts));
export const cached = (key: string) => read<Record<string, AiResult>>("cache.json", {})[key];

/** Forgets earlier answers, together with the data they were about. */
export const clearCache = () => write("cache.json", {});

export function cache(key: string, result: AiResult) {
  const all = Object.entries(read<Record<string, AiResult>>("cache.json", {})).filter(([k]) => k !== key);
  write("cache.json", Object.fromEntries([...all.slice(-199), [key, result]]));
}

export interface UsageEntry {
  at: string;
  task: string;
  provider: string;
  model: string;
  source: string;
  ms: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  attempts: { model: string; provider: string; outcome: string; detail: string }[];
}

export function logUsage(entry: UsageEntry) {
  mkdirSync(HOME, { recursive: true });
  appendFileSync(file("usage.jsonl"), `${JSON.stringify(entry)}\n`);
}

export function usage(limit = 200): UsageEntry[] {
  if (!existsSync(file("usage.jsonl"))) return [];
  return readFileSync(file("usage.jsonl"), "utf8")
    .trim()
    .split("\n")
    .slice(-limit)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as UsageEntry];
      } catch {
        return [];
      }
    });
}
