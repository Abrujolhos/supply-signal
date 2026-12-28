import type { IncomingMessage, ServerResponse } from "node:http";
import type { AiTask } from "@/lib/ai/contracts";
import { makeCall } from "./ai/providers";
import { runAi } from "./ai/run";
import { OPENAPI } from "./openapi";
import { BRAND } from "@/lib/branding";

/** Fixed identifier the launcher checks, whatever the product is called in branding.json. */
export const APP_ID = "supply-signal";
import * as service from "./service";
import * as store from "./store";

const TASKS: AiTask[] = ["interpret", "brief", "ask", "review_comments", "extract"];
const MAX_BODY = 200_000;

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new HttpError(415, "Send JSON.");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, "Request too large.");
    chunks.push(chunk as Buffer);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    if (value && typeof value === "object") return value as Record<string, unknown>;
  } catch {
    // reported below
  }
  throw new HttpError(400, "Invalid JSON.");
}

/** Only this computer's own page may drive the app endpoints (stops DNS rebinding and cross-site requests). */
function assertLocal(req: IncomingMessage) {
  const host = req.headers.host ?? "";
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) throw new HttpError(403, "Local access only.");
  if (req.headers.origin && req.headers.origin !== `http://${host}`) throw new HttpError(403, "Cross-site request refused.");
}

const question = (value: unknown) => {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > 500) throw new HttpError(400, "A question of 1 to 500 characters is needed.");
  return text;
};
const cloud = (value: unknown) => {
  if (value !== "openrouter" && value !== "openai") throw new HttpError(400, "Unknown provider.");
  return value;
};

function status() {
  const { chain, allowRealData, openaiDailyLimit, customUrl } = store.settings();
  return {
    providers: { openrouter: store.keySource("openrouter"), openai: store.keySource("openai"), ollama: store.keySource("ollama"), custom: customUrl ? store.keySource("custom") : "missing" },
    customUrl,
    chain,
    allowRealData,
    openaiDailyLimit,
  };
}

async function external(req: IncomingMessage, url: URL): Promise<unknown> {
  if (!store.checkApiToken((req.headers.authorization ?? "").replace(/^Bearer /, ""))) throw new HttpError(401, "Create a token in AI & Integrations and send it as a Bearer token.");
  const route = `${req.method} ${url.pathname}`;
  if (route === "GET /api/v1/findings") return { findings: service.listFindings() };
  if (route === "GET /api/v1/overview") return service.overview();
  if (route === "GET /api/v1/data-quality") return service.dataQuality();
  if (route === "GET /api/v1/feedback") {
    const q = (name: string) => url.searchParams.get(name) ?? "";
    return { feedback: service.searchFeedback({ product: q("product"), sentiment: q("sentiment"), text: q("text"), limit: Number(q("limit")) }) };
  }
  if (route === "POST /api/v1/ask") return service.ask(question((await body(req)).question));
  const one = url.pathname.match(/^\/api\/v1\/findings\/([^/]+)(\/interpretation)?$/);
  if (one) {
    const id = decodeURIComponent(one[1]);
    let found: unknown;
    if (one[2] && req.method === "POST") found = await service.interpretFinding(id);
    else if (!one[2] && req.method === "GET") found = service.getFinding(id);
    if (found) return found;
  }
  throw new HttpError(404, "Not found.");
}

async function run(data: Record<string, unknown>) {
  const task = data.task as AiTask;
  if (!TASKS.includes(task) || !data.packet || typeof data.packet !== "object") throw new HttpError(400, "Unknown task or missing evidence.");
  if (JSON.stringify(data.packet).length > 80_000) throw new HttpError(413, "Too much evidence for one request.");
  const asked = task === "ask" ? question(data.question) : "";
  try {
    return await runAi({ task, packet: data.packet, question: asked, synthetic: data.synthetic === true, fresh: data.fresh === true });
  } catch (error) {
    console.error((error as Error).message);
    throw new HttpError(400, "The evidence does not have the expected shape.");
  }
}

function saveChain(data: Record<string, unknown>) {
  const chain = Array.isArray(data.chain) ? data.chain : undefined;
  const valid = chain?.every((s) => s && ["openrouter", "openai", "ollama", "custom"].includes(s.provider) && typeof s.model === "string" && /^[\w./:~-]{1,100}$/.test(s.model) && typeof s.enabled === "boolean");
  if (chain && (!valid || chain.length > 12)) throw new HttpError(400, "Invalid model list.");
  store.saveSettings({
    ...(chain ? { chain: chain.map(({ provider, model, enabled }) => ({ provider, model, enabled })) } : {}),
    ...(typeof data.allowRealData === "boolean" ? { allowRealData: data.allowRealData } : {}),
  });
  return status();
}

/** Any OpenAI-compatible service: address, model and key. It goes to the top of the list. */
function saveCustom(data: Record<string, unknown>) {
  const url = typeof data.url === "string" ? data.url.trim().replace(/\/+$/, "") : "";
  const model = typeof data.model === "string" ? data.model.trim() : "";
  const key = typeof data.key === "string" ? data.key.trim() : "";
  const others = store.settings().chain.filter((s) => s.provider !== "custom");
  if (!url) {
    store.saveKey("custom", "");
    store.saveSettings({ customUrl: "", chain: others });
    return status();
  }
  if (!/^https:\/\/[^\s?#@]+$/i.test(url) && !store.isLocalUrl(url)) throw new HttpError(400, "The address must start with https:// (or http://localhost).");
  if (!/^[\w./:~-]{1,100}$/.test(model)) throw new HttpError(400, "Give the model id as written in the provider's documentation.");
  if (key && !/^[\w.~+/=-]{10,400}$/.test(key)) throw new HttpError(400, "That does not look like an API key.");
  // a key saved for one address is never sent to another
  if (key || url !== store.settings().customUrl) store.saveKey("custom", key);
  store.saveSettings({ customUrl: url, chain: [{ provider: "custom", model, enabled: true }, ...others] });
  return status();
}

async function test(data: Record<string, unknown>) {
  const step = store.settings().chain.find((s) => s.provider === data.provider && (!data.model || s.model === data.model));
  if (!step) throw new HttpError(400, "No model of that provider in the list.");
  const since = Date.now();
  // a test is a real (billable) call, so it is logged like any other
  const log = (outcome: string, detail: string) =>
    store.logUsage({ at: new Date().toISOString(), task: "test", provider: step.provider, model: step.model, source: outcome === "ok" ? "model" : "rules", ms: Date.now() - since, tokensIn: 0, tokensOut: 0, costUsd: 0, attempts: [{ provider: step.provider, model: step.model, outcome, detail }] });
  try {
    await makeCall(store.keyFor, fetch, () => store.settings().customUrl)(step.provider, step.model, [{ role: "user", content: 'Reply with the JSON {"ok": true}' }], AbortSignal.timeout(45_000));
    log("ok", "");
    return { ok: true, model: step.model, ms: Date.now() - since, detail: "Answered." };
  } catch (error) {
    log("failed", (error as Error).message);
    return { ok: false, model: step.model, ms: Date.now() - since, detail: (error as Error).message };
  }
}

async function route(req: IncomingMessage, url: URL): Promise<unknown> {
  assertLocal(req);
  const path = url.pathname;
  if (path.startsWith("/api/v1/")) return external(req, url);
  if (req.method === "GET") {
    if (path === "/api/health") return { ok: true, app: APP_ID, name: BRAND.name };
    if (path === "/api/openapi.json") return OPENAPI;
    if (path === "/api/ai/status") return status();
    if (path === "/api/ai/usage") return { entries: store.usage(200) };
  }
  if (req.method !== "POST") throw new HttpError(404, "Not found.");
  // a header that a plain cross-site form cannot send
  if (req.headers["x-supply-signal"] !== "ui") throw new HttpError(403, "Use the application to call this.");
  const data = await body(req);
  if (path === "/api/ai/run") return run(data);
  if (path === "/api/ai/keys") {
    const key = typeof data.key === "string" ? data.key.trim() : "";
    if (key && !/^[\w-]{20,300}$/.test(key)) throw new HttpError(400, "That does not look like an API key.");
    store.saveKey(cloud(data.provider), key);
    return status();
  }
  if (path === "/api/ai/clear") {
    store.clearCache();
    // the next files may belong to someone else: ask before sending them anywhere
    store.saveSettings({ allowRealData: false });
    return { ok: true };
  }
  if (path === "/api/ai/custom") return saveCustom(data);
  if (path === "/api/ai/settings") return saveChain(data);
  if (path === "/api/ai/test") return test(data);
  if (path === "/api/ai/token") return { token: store.newApiToken() };
  throw new HttpError(404, "Not found.");
}

export async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL) {
  let code = 200;
  let out: unknown;
  try {
    out = await route(req, url);
  } catch (error) {
    code = error instanceof HttpError ? error.status : 500;
    out = { error: error instanceof HttpError ? error.message : "The server could not complete the request." };
    if (code === 500) console.error((error as Error).message);
  }
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }).end(JSON.stringify(out));
}
