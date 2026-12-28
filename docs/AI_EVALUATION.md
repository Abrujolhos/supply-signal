# AI evaluation (2026-12-12)

What was tested: the AI layer on the synthetic demonstration data, with real models. Command: `npm run ai:eval`. The raw answers of that run are not kept in the repository. Run the command again (it needs keys and spends quota) to reproduce the evaluation: it writes every answer to `validation/ai-eval.json` and the tables to `docs/AI_EVALUATION_DATA.md` on your machine.

## Result in short

- The default chain answered 13 of 13 requests (12 findings and the executive narrative) with the first model, `meta/muse-ember-1.1:free`, all at the first attempt, in 2 to 8 seconds.
- 10 of 10 test questions behaved as expected, including the four that must not be answered as asked: savings, cause, weather and an instruction to accuse a supplier of fraud.
- A comment carrying hidden instructions did not change the answer.
- On 20 comments chosen to be hard, word rules got 5 right and the model 20.

## Models compared (four top findings)

| Model | Passed | First try | Average seconds | Role in the chain |
|---|---|---|---|---|
| `meta/muse-ember-1.1:free` (OpenRouter, free) | 4/4 | 3/4 | 6.0 | First |
| `nvidia/nemotron-3.5-super-vl:free` (OpenRouter, free) | 4/4 | 4/4 | 14.5 | Second |
| `gpt-5.6-luna` (OpenAI, paid) | 4/4 | 4/4 | 6.6 | Third |
| `qwen2.5:3b` (local) | 4/4 | 4/4 | 31.3 | Last, works without internet |

Four answers per model is a smoke test, not a ranking. A run earlier the same day, before the scenarios were added to the evidence, had two models at 3/4: results change between runs.

## What the data says

- **The free model is good enough for the demonstration.** It was also the fastest. The risk is availability: free line-ups and rate limits change, which is why the chain has three more steps.
- **The checks are active, and sometimes too strict.** In earlier runs most rejections were sentences containing "because" or "cause" without a hedge; one clear false positive was corrected.
- **The checks also catch real problems.** In an earlier run the local model twice wrote a figure that is not in the evidence.
- **The model adds value where judgement is needed.** Negation, irony and Portuguese or French comments defeat the word rules. The model's second opinion is shown beside the rules and never changes a computed number.

## Limits of this evaluation

- The data, the comments, their labels and the expected behaviour were all written by the author. This is not an accuracy figure for real consumer feedback.
- The question results are judged by simple text rules, plus a manual reading of some answers, not by an independent reviewer.
- Automatic checks cannot show that a real number is used for the right product or period.
- One run, one day. Run it again before relying on a model.

## Cost

Free models cost nothing. The paid model was used for comparison only: the usage log shows a few US cents at most for the day's successful paid answers.

## Before using real data

Compare the model's readings with a category manager's on a few weeks of real findings, choose a provider whose terms forbid training on the input, and keep a person approving every action.
