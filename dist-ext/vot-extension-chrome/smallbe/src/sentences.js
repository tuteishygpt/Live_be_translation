/** Splits text the way the voice model was trained: one sentence at a time. */
export function ensureFinished(text) {
  const body = text.replace(/[\s\ufeff]+$/gu, '');
  if (!body) return text;
  const last = body.split(/[\s\ufeff]+/u).at(-1) ?? '';
  const marked = /[\p{L}\p{N}]/u.test(last)
    ? /[.!?…,;:]$/u.test(last.replace(/["'”’)\]»]+$/u, ''))
    : /[.!?…]/u.test(last) || [',', ';', ':'].includes(last);
  return marked ? text : `${body}.`;
}

export function splitSentences(text) {
  return ensureFinished(text)
    .replace(/[\s\ufeff]+/gu, ' ')
    .trim()
    .split(/(?:(?<=[.!?…])|(?<=[.!?…]["')\]]))\s+(?=["'(\[«]?[A-ZА-ЯЁІЎ0-9])/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && /[\p{L}\p{N}]/u.test(s));
}

export function splitShorter(text) {
  const clauses = text
    .split(/(?<=[,;:—])\s+/u)
    .map((s) => s.trim())
    .filter(Boolean);
  if (clauses.length > 1) return clauses;
  const words = text.split(/\s+/u).filter(Boolean);
  if (words.length < 2) return [];
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half).join(' '), words.slice(half).join(' ')];
}
