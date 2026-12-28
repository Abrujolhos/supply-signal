import { describe, expect, it } from "vitest";
import { checkGrounding } from "@/server/ai/grounding";
import { ProviderError, type Call } from "@/server/ai/providers";
import { runJob, type Job, type RouterDeps } from "@/server/ai/router";
import type { ChainStep } from "@/lib/ai/contracts";

const chain: ChainStep[] = [
  { provider: "openrouter", model: "free-a", enabled: true },
  { provider: "openai", model: "paid-b", enabled: true },
];
const evidence = { verified_facts: ["Negative share was 11% (4 of 36) before and 81% (30 of 37) since"] };
const job: Job<{ summary: string }> = {
  task: "interpret",
  messages: [{ role: "system", content: "x" }],
  parse: (j) => {
    const summary = (j as { summary?: unknown }).summary;
    if (typeof summary !== "string") throw new Error("summary missing");
    return { summary };
  },
  check: (d) => checkGrounding(d, evidence),
  fallback: () => ({ summary: "rules" }),
};
const deps = (call: Call): RouterDeps => ({ call, breakers: new Map(), now: Date.now, timeoutMs: 5000, budgetMs: 20000 });
const reply = (summary: string) => ({ text: JSON.stringify({ summary }), tokensIn: 10, tokensOut: 5 });

describe("grounding checks", () => {
  it("accepts numbers from the evidence and small counts", () => {
    expect(checkGrounding("Negative share moved from 11% to 81%. Review in 2 weeks.", evidence)).toEqual([]);
  });
  it("rejects invented numbers, causal claims and quantified savings", () => {
    expect(checkGrounding("Negative share reached 93%.", evidence)).toHaveLength(1);
    expect(checkGrounding("The rise was caused by the supplier.", evidence)).toHaveLength(1);
    expect(checkGrounding("Switching would save €81.", evidence)).toHaveLength(1);
    expect(checkGrounding("Check whether this is due to the supplier.", evidence)).toEqual([]);
  });
  it("is not fooled by negations, other causal verbs, small percentages or promises", () => {
    for (const wrong of [
      "The rise was caused by the supplier change, not seasonality.",
      "There is no doubt this was caused by the supplier.",
      "The decline is driven by the new recipe.",
      "The new recipe explains the drop.",
      "Negative share is 10%.",
      "Spend was €5.",
      "Switching supplier will save money.",
      "A visitor wrote 55 percent.",
    ])
      expect(checkGrounding(wrong, [evidence, { sample_comments: [{ text: "55 percent worse" }] }]), wrong).not.toEqual([]);
    for (const right of ["The evidence does not establish what caused this.", "A recipe change may explain it.", "We cannot say whether switching would save money.", "Quality: open a root-cause investigation."])
      expect(checkGrounding(right, evidence), right).toEqual([]);
  });
});

describe("router", () => {
  it("moves to the next model on a rate limit and reports the trace", async () => {
    const d = deps(async (p) => {
      if (p === "openrouter") throw new ProviderError("rate_limited", "busy");
      return reply("Share is 81%.");
    });
    const r = await runJob(job, chain, d);
    expect([r.model, r.source, r.attempts.map((a) => a.outcome)]).toEqual(["paid-b", "model", ["rate_limited", "ok"]]);
    const again = await runJob(job, chain, d);
    expect(again.attempts[0].outcome).toBe("skipped");
  });
  it("retries once with the reasons when the checks fail", async () => {
    let n = 0;
    const r = await runJob(job, chain, deps(async () => reply(n++ ? "Share is 81%." : "Share is 93%.")));
    expect([r.model, r.attempts.map((a) => a.outcome)]).toEqual(["free-a", ["failed_checks", "ok"]]);
  });
  it("uses the deterministic fallback when every model fails", async () => {
    const r = await runJob(job, chain, deps(async () => { throw new ProviderError("server_error", "down"); }));
    expect([r.source, r.data.summary, r.attempts.length]).toEqual(["rules", "rules", 4]);
  });
  it("does not retry a rejected key", async () => {
    const r = await runJob(job, chain, deps(async () => { throw new ProviderError("auth", "bad key"); }));
    expect(r.attempts.map((a) => a.outcome)).toEqual(["auth", "auth"]);
  });
});
