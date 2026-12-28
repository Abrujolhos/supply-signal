"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { api, useAiStatus, type AiStatus } from "@/components/ai/client";
import { Badge, Button, Empty, Loading, PageHeader, Panel } from "@/components/ui";
import type { ChainStep, ProviderId } from "@/lib/ai/contracts";

const PROVIDERS: { id: "openrouter" | "openai"; name: string; note: string }[] = [
  { id: "openrouter", name: "OpenRouter", note: "Used first: free models. Free providers may log or train on what they receive." },
  { id: "openai", name: "OpenAI", note: "Paid fallback. Small cost per request, capped per day." },
];
const field = "h-9 rounded-lg border border-line bg-white px-2 text-sm";

function ProviderRow({ id, name, note, status, onChange }: (typeof PROVIDERS)[number] & { status: AiStatus; onChange: (s: AiStatus) => void }) {
  const [key, setKey] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const source = status.providers[id];

  async function act(work: () => Promise<string>) {
    setBusy(true);
    setMessage("Working");
    try {
      setMessage(await work());
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-t border-line py-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{name}</h3>
        <Badge className={source === "missing" ? "bg-warn-soft text-warn" : "bg-good-soft text-good"}>{source === "missing" ? "No key" : `Key ${source}`}</Badge>
      </div>
      <p className="text-sm text-muted">{note}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`key-${id}`}>
          {name} API key
        </label>
        <input id={`key-${id}`} type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste a new key" className={`${field} w-64`} />
        <Button
          variant="secondary"
          disabled={busy || !key}
          onClick={() =>
            void act(async () => {
              onChange(await api<AiStatus>("/api/ai/keys", { provider: id, key }));
              setKey("");
              return "Saved, encrypted for this Windows user.";
            })
          }
        >
          Save key
        </Button>
        <Button
          variant="secondary"
          disabled={busy || source === "missing"}
          onClick={() =>
            void act(async () => {
              const r = await api<{ ok: boolean; model: string; ms: number; detail: string }>("/api/ai/test", { provider: id });
              return r.ok ? `${r.model} answered in ${(r.ms / 1000).toFixed(1)} s.` : `${r.model} failed: ${r.detail}`;
            })
          }
        >
          Test
        </Button>
        {source === "saved" && (
          <Button variant="ghost" disabled={busy} onClick={() => void act(async () => (onChange(await api<AiStatus>("/api/ai/keys", { provider: id, key: "" })), "Key removed."))}>
            Remove
          </Button>
        )}
      </div>
      <p role="status" className="mt-1 text-sm">
        {message}
      </p>
    </div>
  );
}

const SERVICES = [
  { name: "Anthropic (Claude)", url: "https://api.anthropic.com/v1" },
  { name: "Google (Gemini)", url: "https://generativelanguage.googleapis.com/v1beta/openai" },
  { name: "Mistral", url: "https://api.mistral.ai/v1" },
  { name: "Groq", url: "https://api.groq.com/openai/v1" },
  { name: "LM Studio, on this computer", url: "http://127.0.0.1:1234/v1" },
];

function OwnModel({ status, onChange }: { status: AiStatus; onChange: (s: AiStatus) => void }) {
  const [url, setUrl] = useState(status.customUrl);
  const [model, setModel] = useState(status.chain.find((s) => s.provider === "custom")?.model ?? "");
  const [key, setKey] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setMessage("Saving and testing");
    try {
      onChange(await api<AiStatus>("/api/ai/custom", { url, model, key }));
      setKey("");
      const r = await api<{ ok: boolean; model: string; ms: number; detail: string }>("/api/ai/test", { provider: "custom" });
      setMessage(r.ok ? `${r.model} answered in ${(r.ms / 1000).toFixed(1)} s and is now used first.` : `Saved, but ${r.model} did not answer: ${r.detail}`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Use your own model" hint="Any service with an OpenAI-compatible chat API. It goes to the top of the routing order.">
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="text-sm">
          Service
          <select value={SERVICES.some((s) => s.url === url) ? url : ""} onChange={(e) => setUrl(e.target.value)} className={`${field} mt-1 block w-full`}>
            <option value="">Other (type the address)</option>
            {SERVICES.map((s) => (
              <option key={s.url} value={s.url}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Address
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/v1" className={`${field} mt-1 block w-full`} />
        </label>
        <label className="text-sm">
          Model id
          <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="As written by the provider" className={`${field} mt-1 block w-full`} />
        </label>
        <label className="text-sm">
          Key of this service
          <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={status.providers.custom === "saved" ? "Saved. Type to replace" : "Paste the key"} className={`${field} mt-1 block w-full`} />
        </label>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" disabled={busy || !url || !model}>
            Save and test
          </Button>
          {status.customUrl && (
            <Button variant="ghost" disabled={busy} onClick={() => void api<AiStatus>("/api/ai/custom", { url: "" }).then((s) => (onChange(s), setUrl(""), setModel(""), setMessage("Removed.")))}>
              Remove
            </Button>
          )}
        </div>
      </form>
      <p role="status" className="mt-2 text-sm">
        {message}
      </p>
    </Panel>
  );
}

function Chain({ status, onChange }: { status: AiStatus; onChange: (s: AiStatus) => void }) {
  const [provider, setProvider] = useState<ProviderId>("openrouter");
  const [model, setModel] = useState("");
  const [error, setError] = useState("");
  const save = (patch: { chain?: ChainStep[]; allowRealData?: boolean }) => {
    setError("");
    api<AiStatus>("/api/ai/settings", patch).then(onChange, (e: Error) => setError(e.message));
  };
  const move = (i: number, by: number) => {
    const chain = [...status.chain];
    [chain[i], chain[i + by]] = [chain[i + by], chain[i]];
    save({ chain });
  };

  return (
    <Panel title="Routing order" hint="Each request tries these in order. A rate limit, an error, a timeout or an answer that fails the checks moves to the next. The last resort is the deterministic text.">
      <ol>
        {status.chain.map((step, i) => (
          <li key={`${step.provider}:${step.model}`} className="flex items-center gap-2 border-t border-line py-2 first:border-t-0">
            <input
              type="checkbox"
              checked={step.enabled}
              aria-label={`Use ${step.model}`}
              onChange={(e) => save({ chain: status.chain.map((s, j) => (j === i ? { ...s, enabled: e.target.checked } : s)) })}
              className="size-4"
            />
            <span className="min-w-0 flex-1 truncate text-sm">
              <strong className="font-semibold">{step.model}</strong> <span className="text-muted">{step.provider === "ollama" ? "Ollama, on this computer" : step.provider === "custom" ? "your own service" : step.provider}</span>
            </span>
            <Button variant="ghost" aria-label={`Move ${step.model} up`} disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp className="size-4" aria-hidden />
            </Button>
            <Button variant="ghost" aria-label={`Move ${step.model} down`} disabled={i === status.chain.length - 1} onClick={() => move(i, 1)}>
              <ArrowDown className="size-4" aria-hidden />
            </Button>
            <Button variant="ghost" aria-label={`Remove ${step.model}`} onClick={() => save({ chain: status.chain.filter((_, j) => j !== i) })}>
              <Trash2 className="size-4" aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
      <form
        className="mt-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save({ chain: [...status.chain, { provider, model: model.trim(), enabled: true }] });
          setModel("");
        }}
      >
        <select aria-label="Provider" value={provider} onChange={(e) => setProvider(e.target.value as ProviderId)} className={field}>
          <option value="openrouter">OpenRouter</option>
          <option value="openai">OpenAI</option>
          <option value="ollama">Ollama</option>
        </select>
        <input aria-label="Model id" value={model} onChange={(e) => setModel(e.target.value)} placeholder="Model id" className={`${field} w-72`} />
        <Button type="submit" variant="secondary" disabled={!model.trim()}>
          <Plus className="size-4" aria-hidden /> Add model
        </Button>
      </form>
      <label className="mt-4 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={status.allowRealData} onChange={(e) => save({ allowRealData: e.target.checked })} className="mt-1 size-4" />
        <span>
          Allow my own uploaded data to be sent to cloud models. <span className="text-muted">Off: only the synthetic demonstration data leaves this computer; your files can only use a local model.</span>
        </span>
      </label>
      {error && <p className="mt-2 text-sm text-accent">{error}</p>}
    </Panel>
  );
}

function Integrations() {
  const [token, setToken] = useState("");
  return (
    <Panel title="API and MCP" hint="The same findings and AI analysis for other tools on this computer.">
      <h3 className="text-sm font-semibold">REST API</h3>
      <p className="text-sm text-muted">
        Description at{" "}
        <a className="text-brand underline" href="/api/openapi.json">
          /api/openapi.json
        </a>
        . Every <code>/api/v1</code> call needs a Bearer token. Creating a new token cancels the old one.
      </p>
      <Button variant="secondary" className="mt-2" onClick={() => void api<{ token: string }>("/api/ai/token", {}).then((r) => setToken(r.token))}>
        Create API token
      </Button>
      {token && (
        <p className="mt-2 text-sm" role="status">
          Copy it now, it is not shown again: <code className="break-all rounded bg-canvas px-1.5 py-0.5">{token}</code>
        </p>
      )}
      <h3 className="mt-5 text-sm font-semibold">MCP server</h3>
      <p className="text-sm text-muted">Add this to an MCP client, with the full path of the project folder.</p>
      <pre className="mt-2 overflow-x-auto rounded-lg bg-navy p-3 text-xs text-white" tabIndex={0}>
        {`{
  "mcpServers": {
    "supply-signal": { "command": "node", "args": ["<project folder>/scripts/mcp.mjs"] }
  }
}`}
      </pre>
    </Panel>
  );
}

export default function SettingsPage() {
  const { status, setStatus } = useAiStatus();
  if (status === null) return <Loading label="Reading settings" />;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="AI & Integrations" lead="Which models may interpret the findings, in which order, and how other tools connect." />
      {status === false ? (
        <Empty title="The local AI service is not running">
          <p>Start the app with the desktop icon or with npm run preview. All computed results work without it.</p>
        </Empty>
      ) : (
        <>
          <Panel title="Providers">
            {PROVIDERS.map((p) => (
              <ProviderRow key={p.id} {...p} status={status} onChange={setStatus} />
            ))}
          </Panel>
          <OwnModel status={status} onChange={setStatus} />
          <Chain status={status} onChange={setStatus} />
          <Integrations />
        </>
      )}
    </div>
  );
}
