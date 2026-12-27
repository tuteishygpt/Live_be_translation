import {normalizeNumbers} from './number-words.js';

// Same integers as Python, then one character pass without recursive replacements.
// The character mapping is exported from Python, not duplicated.
export function normalizeText(text, normalization) {
  return Array.from(normalizeNumbers(text), c => normalization[c] ?? c).join('');
}
