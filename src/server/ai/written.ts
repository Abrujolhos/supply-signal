/** Whether a date or a rating a model copied is really written in the document. `source` is lower-cased, single-spaced text. */
const MONTHS = [
  "january february march april may june july august september october november december",
  "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro",
  "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre",
  "janvier février mars avril mai juin juillet août septembre octobre novembre décembre",
].map((line) => line.split(" "));

export function dateWritten(date: string, source: string): boolean {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})/.exec(date) ?? [];
  if (!year || !source.includes(year)) return false;
  const d = `0?${Number(day)}`;
  const m = `0?${Number(month)}`;
  const names = MONTHS.map((list) => list[Number(month) - 1]).filter(Boolean);
  const name = `(?:${names.flatMap((x) => [x, x.slice(0, 3)]).join("|")})\\.?`;
  const forms = [
    `${year}[-/.]${m}[-/.]${d}(?!\\d)`,
    `(?<!\\d)${d}[-/.]${m}(?:[-/.](?:${year}|${year.slice(2)}))?(?![\\d%])`,
    `(?<!\\d)${m}/${d}/(?:${year}|${year.slice(2)})(?!\\d)`,
    `(?<!\\d)${d}(?:st|nd|rd|th|º)?(?: de| of)?[ -]${name}`,
    `${name} ${d}(?:st|nd|rd|th)?(?!\\d)`,
    // a month with no day is read as its first day
    ...(day === "01" ? [`${name}(?: de| of)? ${year}`] : []),
  ];
  return forms.some((form) => new RegExp(form).test(source));
}

/** A score counts only when it is written as one, near the comment it belongs to. */
export function ratingWritten(rating: number, comment: string, source: string): boolean {
  const at = source.indexOf(comment);
  const near = source.slice(Math.max(0, at - 200), at + comment.length + 200);
  const n = `(?<![\\d.,])${String(rating).replace(".", "[.,]")}(?![\\d])`;
  const scored = [
    `${n} ?(?:/|out of|sur|de|of) ?(?:5|10|100)(?!\\d)`,
    `(?:rat(?:ed|ing)|score[ds]?|stars?|estrelas|nota|classificação|avaliação|pontuação)\\D{0,12}${n}`,
    `${n} ?(?:stars?|estrelas|★)`,
  ];
  return scored.some((form) => new RegExp(form).test(near));
}
