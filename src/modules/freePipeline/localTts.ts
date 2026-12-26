import logger from "#utils/logger.ts";
import { requestExtensionBackgroundTts } from "./freeTts";

/** Разом із завантаженням моделі та словників на повільному комп'ютері. */
export const LOCAL_TTS_TIMEOUT_MS = 60_000;

const pageId = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
let epoch = 0;
const FAILURE_PAUSE_MS = 3000;
let retryNotBeforeMs = 0;

export function cancelLocalSpeech(): void {
  epoch += 1;
}

export async function synthesizeLocalSpeech(
  cue: {
    text: string;
    targetLang: string;
    speakerId: string | number;
    slotMs: number;
  },
  signal?: AbortSignal,
): Promise<Uint8Array | null> {
  if (!cue.text.trim() || Date.now() < retryNotBeforeMs) return null;
  const requestEpoch = epoch;
  const audio = await requestExtensionBackgroundTts(
    { engine: "local", speechRate: 1, pageId, epoch, ...cue },
    signal,
  );
  if (!audio && requestEpoch === epoch && !signal?.aborted) {
    retryNotBeforeMs = Date.now() + FAILURE_PAUSE_MS;
    logger.warn("[LocalTTS] Synthesis failed");
  }
  return audio?.audioBytes ?? null;
}

/** Починає завантажувати модель, поки перекладаються субтитри. */
export function warmUpLocalSpeech(targetLang: string): void {
  logger.log(`[LocalTTS] Loading the ${targetLang} voice`);
  void requestExtensionBackgroundTts({
    engine: "local",
    text: "",
    targetLang,
    speakerId: 0,
    speechRate: 1,
    pageId,
    epoch,
    warmUp: true,
  });
}

/** Склеює WAV (PCM16) однієї моделі в один файл. */
export function joinWavFiles(files: Uint8Array[]): Uint8Array {
  const HEADER = 44;
  const dataLength = files.reduce((sum, f) => sum + f.byteLength - HEADER, 0);
  const joined = new Uint8Array(HEADER + dataLength);
  joined.set(files[0].subarray(0, HEADER));
  const view = new DataView(joined.buffer);
  view.setUint32(4, 36 + dataLength, true);
  view.setUint32(40, dataLength, true);
  let offset = HEADER;
  for (const file of files) {
    joined.set(file.subarray(HEADER), offset);
    offset += file.byteLength - HEADER;
  }
  return joined;
}
