# AI layer

## Division of work

| Deterministic code | Language model |
|---|---|
| Import, validation, duplicates, matching | Reading of one finding: meaning, hypotheses, actions, supplier questions |
| Sentiment and topics by word rules, all counts, shares, tests, priorities | Executive narrative |
| Detectors, evidence rows, exports | Questions in natural language |
| Checking what the model wrote | Second opinion on comments the rules cannot judge (never changes a number) |

## Flow

```
engine result -> evidence packet (computed facts + sample comments) -> router -> model
                                                                        |
     screen <- labelled answer + trace <- checks <- JSON shape <--------+
```

- `src/lib/ai/evidence.ts` builds the packets. No file is sent.
- `src/server/ai/router.ts` tries the configured models in order.
- `src/server/ai/grounding.ts` rejects: a number that does not appear in the evidence (bare integers up to 12 are treated as wording, but not with % or a currency), a cause stated as established, a promise of savings.
- A rejected answer is sent back once with the reasons. Then the next model. Last: deterministic text, labelled as such.

### What the checks do not prove

- They test that a number **exists** in the evidence, not that it is used for the right product, period or unit. A model can swap two real figures.
- The cause and savings checks match English wording. A claim phrased another way can pass.
- They cannot tell whether a hypothesis or an action is sensible.

So every answer is labelled as not validated, and a person decides.

## Routing and failures

| Event | Behaviour |
|---|---|
| Rate limit (429) or no credit | Next model; this one is paused 60 s |
| Rejected key | Next model; paused 5 min |
| Provider error, network, unusable answer | One retry, then next; three failures pause the model 5 min |
| Timeout (45 s per hosted call, 90 s for the local model, 150 s per request) | Next model, or deterministic text |
| No key | Skipped, with the reason in the trace |
| Own (non synthetic) data | Cloud models skipped unless allowed in settings |
| Paid calls | At most 200 a day, counting every attempt and every Test, whatever the outcome |

Answers that passed are saved, so a repeated request is instant and works offline. "Ask again" bypasses the saved answer.

## Default chain (chosen on 2026-12-12 by measurement, see [AI_EVALUATION](AI_EVALUATION.md))

1. OpenRouter `meta/muse-ember-1.1:free`
2. OpenRouter `nvidia/nemotron-3.5-super-vl:free` (called without forced JSON mode, which broke its output)
3. OpenAI `gpt-5.6-luna` (USD 0.20 / 1.20 per million input / output tokens)
4. Ollama `qwen2.5:3b` on this computer
5. Deterministic templates

Free model line-ups change often. Before a demonstration press **Test** in AI & Integrations.

## Keys

Entered in AI & Integrations, or `npm run keys:import -- <openrouter|openai> <file>`. Stored in `%LOCALAPPDATA%\SupplySignal\keys.json`, encrypted for the current Windows user (DPAPI). `OPENROUTER_API_KEY`, `OPENAI_API_KEY` and `SUPPLY_CUSTOM_API_KEY` override them.

Saving a key in the app works only on Windows (the encryption uses DPAPI). On macOS and Linux the app says so; set the environment variables above before starting the local server instead.

Any other OpenAI-compatible service is added under **Use your own model** (address, model id, key) and goes to the top of the order. Keys never reach the browser or the repository.
