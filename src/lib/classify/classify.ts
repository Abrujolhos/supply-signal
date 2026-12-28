import type { Sentiment, Topic } from "../types";

/**
 * Transparent rule-based sentiment and topic classification (English, with common Portuguese,
 * Spanish and French words).
 * It is an estimate, never a verified fact; the UI labels it as such.
 */
export const CLASSIFIER_VERSION = "rules-1.2";

const words = (s: string) => new Set(s.split(" "));
const POSITIVE = words(
  "tasty delicious great excellent fresh lovely good enjoyed loved love favourite friendly amazing nice perfect crisp generous helpful best recommend " +
    "bom boa otimo otima excelente saboroso saborosa delicioso deliciosa fresco fresca adorei gostei bueno buena rico bon bonne delicieux frais",
);
const NEGATIVE = words(
  "bland soggy mushy salty rubbery stale spoiled rotten poor bad awful terrible disappointing disappointed cold damaged watery off undercooked overcooked expensive overpriced rude slow queue unavailable frustrating empty strange dry " +
    "mau ruim pessimo pessima horrivel frio fria estragado estragada mole salgado salgada insosso podre caro cara demorado malo mala mauvais mauvaise froid froide",
);
const NEGATIVE_PHRASES = ["out of stock", "sold out", "not worth", "gone down", "went up", "too long", "nobody helped", "never available", "not available", "sem stock", "fora de stock", "sin stock", "en rupture"];
const NEGATORS = words("not never hardly isnt wasnt dont didnt cannot nao nunca nem pas jamais");

const TOPIC_RULES: [Topic, RegExp][] = [
  ["quality", /quality|spoil|stale|rotten|not fresh|damaged|undercooked|overcooked|expired|watery|\boff\b|cold in|mould|mold|hygiene|foreign|qualidade|estragad|podre|validade|bolor|mofo|\bfri[oa]s?\b|mal cozid|calidad|caducad|qualite|\bperime/],
  ["taste_texture", /taste|flavou?r|bland|soggy|mushy|salty|rubbery|texture|\bdry\b|tasty|delicious|crisp|sweet|sabor|salgad|insosso|textura|\bmole\b|\bgout\b|\bfade\b/],
  ["availability", /out of stock|sold out|not available|unavailable|never available|shelf was empty|ran out|no stock|esgotad|sem stock|fora de stock|indisponivel|acabou|agotad|sin stock|rupture|indisponible/],
  ["price_value", /price|expensive|overpriced|value|cheap|cost|worth|preco|\bcar[oa]\b|valor|precio|\bprix\b|\bcher\b/],
  ["service", /staff|service|queue|\bwait\b|\btill\b|counter|rude|friendly|atendimento|funcionari|\bfila\b|demorad|servico|servicio|accueil|attente/],
];

export function classify(comment: string, rating: number | null) {
  // accents are dropped, so that "péssimo" matches "pessimo"
  const text = comment.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[’']/g, "");
  let score = 0;
  const terms: string[] = [];
  let rest = text;
  for (const phrase of NEGATIVE_PHRASES) {
    if (rest.includes(phrase)) {
      score -= 1;
      terms.push(phrase);
      rest = rest.replaceAll(phrase, " ");
    }
  }
  for (const clause of rest.split(/[.,;!?]| but /)) {
    const tokens = clause.split(/[^a-z]+/).filter(Boolean);
    tokens.forEach((t, i) => {
      const polarity = POSITIVE.has(t) ? 1 : NEGATIVE.has(t) ? -1 : 0;
      if (!polarity) return;
      const negated = tokens.slice(Math.max(0, i - 3), i).some((w) => NEGATORS.has(w)) ||
        // "no" negates only the word right after it: in Portuguese it also means "in the"
        tokens[i - 1] === "no";
      score += negated ? -polarity : polarity;
      terms.push(negated ? `not ${t}` : t);
    });
  }
  const topics = TOPIC_RULES.filter(([, re]) => re.test(text)).map(([t]) => t);

  const byRating: Sentiment | null = rating === null ? null : rating >= 3.5 ? "positive" : rating <= 2.5 ? "negative" : "neutral";
  const byText: Sentiment | null = score > 0 ? "positive" : score < 0 ? "negative" : null;
  let sentiment: Sentiment = "neutral";
  let basis: "text" | "rating" | "text+rating" | "none" = "none";
  if (byText && byRating) {
    // when text and rating disagree outright, the record is left neutral
    // a middle rating stays neutral unless the text is clearly one-sided (two or more signals)
    sentiment = byText === byRating || (byRating === "neutral" && Math.abs(score) >= 2) ? byText : "neutral";
    basis = "text+rating";
  } else if (byText) {
    sentiment = byText;
    basis = "text";
  } else if (byRating) {
    sentiment = byRating;
    basis = "rating";
  }
  return { sentiment, basis, topics: topics.length ? topics : (["other"] as Topic[]), terms };
}
