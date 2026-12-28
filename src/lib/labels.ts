/** Fits a long name into `max` characters. Product names share their start (the brand), so the end is kept too. */
export function shorten(text: string, max: number) {
  if (text.length <= max) return text;
  const head = Math.ceil((max - 1) / 2);
  return `${text.slice(0, head)}…${text.slice(text.length - (max - 1 - head))}`;
}
