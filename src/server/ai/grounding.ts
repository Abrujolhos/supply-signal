/**
 * Deterministic checks on model output. A model may interpret and suggest; it may not introduce numbers,
 * state causes as established, or promise savings.
 */
const NUMBER = /\d+(?:[.,]\d+)*/g;
const CAUSAL = /\b(caus(e|es|ed|ing)\b(?! (is|was) (not|unknown|unclear))|because|due to|led to|leads to|result(s|ed)? in|as a result of|responsible for|driven by|drives|triggered|explains|proves?|proven)\b/i;
// only real uncertainty excuses a causal sentence; a stray "not" or "no" does not
const HEDGE =
  /\b(may|might|could|possibl[ey]|potential(ly)?|whether|unclear|unknown|cannot|can't|hypothes[ie]s|check|verify|confirm|investigate|determine|rule out|if)\b|\b(not|no) (yet )?((a |any )?(causal )?(proof|evidence|data)|identified|established|shown|tested|known|proven)\b|\b(does|do|did)( not|n't) (establish|show|prove|identify|tell)\b|\?/i;
const PROMISE = /\b(will|would|shall|going to)\b[^.]*\bsav(e|es|ing|ings)\b|\bsav(e|es|ed|ing|ings)\b[^.]*[€$£]|[€$£][^.]*\bsav(ed|ing|ings)\b/i;
const NEGATED = /\b(cannot|can't|not|no|whether|unknown|unclear)\b/i;

const normalise = (raw: string) => {
  const n = Number(raw.replace(/,(?=\d{3}\b)/g, "").replace(",", "."));
  return Number.isFinite(n) ? String(n) : raw;
};

export function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

function numbersIn(value: unknown, out = new Set<string>()): Set<string> {
  if (typeof value === "number") {
    out.add(String(value));
    if (value > 0 && value < 1) out.add(String(Math.round(value * 100)));
  } else if (typeof value === "string") {
    for (const m of value.match(NUMBER) ?? []) out.add(normalise(m));
  } else if (value && typeof value === "object") {
    // a stranger's comment is not a source of figures
    for (const [name, v] of Object.entries(value)) if (name !== "sample_comments") numbersIn(v, out);
  }
  return out;
}

/** Where a model is asked to think beyond the data: labelled as such on screen, and free to estimate and forecast. */
const OWN_THINKING = new Set(["hypotheses", "assumptions", "outlook"]);
const stated = (value: unknown): unknown =>
  value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([name]) => !OWN_THINKING.has(name))) : value;

/** What the evidence says is not in the files. */
function notProvided(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(notProvided);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([name, v]) => (name === "data_not_provided" ? strings(v) : notProvided(v)));
}

const ABSENT: [gap: RegExp, mention: RegExp, what: string][] = [
  [/^(Currency|A single currency)/i, /[€$£]|\b(EUR|USD|GBP|euros?|dollars?|pounds sterling)\b/i, "a currency"],
  [/^Locations/i, /\b\d+\s+(sites?|locations?|restaurants?|outlets?)\b/i, "a number of sites"],
  [/^Which supplier/i, /\b\d+\s+suppliers?\b/i, "a number of suppliers"],
];

/** Returns the reasons to reject `output`; empty means it passed. */
export function checkGrounding(output: unknown, evidence: unknown): string[] {
  const allowed = numbersIn(evidence);
  const problems = new Set<string>();
  const gaps = notProvided(evidence);
  const absent = ABSENT.filter(([gap]) => gaps.some((g) => gap.test(g)));
  for (const text of strings(stated(output))) {
    for (const [, mention, what] of absent) if (mention.test(text)) problems.add(`states ${what}, which the files do not give`);
    for (const match of text.matchAll(NUMBER)) {
      const raw = match[0];
      const n = normalise(raw);
      // small bare counts ("two weeks", "3 sites") are wording; with a unit they are figures
      const figure = /^\s?(%|percent)/i.test(text.slice(match.index + raw.length)) || /[€$£]\s?-?$/.test(text.slice(0, match.index));
      if (!allowed.has(n) && (figure || !(Number.isInteger(Number(n)) && Number(n) <= 12))) problems.add(`number ${raw} is not in the evidence`);
    }
    for (const sentence of text.split(/(?<=[.!?])\s+/)) {
      // "root-cause analysis" names a task, it claims no cause
      if (CAUSAL.test(sentence.replace(/root[- ]causes?/gi, "")) && !HEDGE.test(sentence)) problems.add(`states a cause as established: "${sentence.slice(0, 90)}"`);
      if (PROMISE.test(sentence) && !NEGATED.test(sentence)) problems.add(`promises savings: "${sentence.slice(0, 90)}"`);
    }
  }
  return [...problems];
}
