const SILENCE_LEVEL = 0.01;
const LEAD_SEC = 0.02;
const TAIL_SEC = 0.06;

export function trimSilence(samples, sampleRate) {
  let start = 0;
  let end = samples.length;
  while (start < end && Math.abs(samples[start]) < SILENCE_LEVEL) start++;
  while (end > start && Math.abs(samples[end - 1]) < SILENCE_LEVEL) end--;
  if (start === end) return samples.subarray(0, 0);
  return samples.slice(
    Math.max(0, start - Math.round(LEAD_SEC * sampleRate)),
    Math.min(samples.length, end + Math.round(TAIL_SEC * sampleRate)),
  );
}

export const MAX_SPEED = 1.6;
// Лінейная ацэнка працягласці без цішыні пры speed=1, падабраная на субтытрах.
const SEC_PER_TOKEN = 0.075;
const SEC_BASE = 1.2;

/** Хуткасць мадэлі, пры якой фраза прыкладна змяшчаецца ў рэпліку. */
export function pickSpeed(tokenCount, slotMs) {
  if (!Number.isFinite(slotMs) || slotMs <= 0) return 1;
  const naturalSec = SEC_BASE + tokenCount * SEC_PER_TOKEN;
  return Math.min(MAX_SPEED, Math.max(1, naturalSec / (slotMs / 1000)));
}
