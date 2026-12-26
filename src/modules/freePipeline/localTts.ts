import logger from "#utils/logger.ts";
import { requestExtensionBackgroundTts } from "./freeTts";
import { formatSpeakerDescriptor, parseSpeakerDescriptor } from "./voices";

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
  return audio;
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

const MIN_VOTES = 3;

type GenderVotes = { male: number; female: number };

/**
 * Накопичує стать мовців за звуком відео. Миттєва оцінка на старті репліки
 * змінювала б голос, для якого аудіо вже підготовлено, і синтез починався б
 * заново; стійка більшість голосів дозволяє готувати репліки наперед.
 */
export class SpeakerGenderVotes {
  private readonly bySpeaker = new Map<number, GenderVotes>();

  add(cueSpeakerId: string | undefined, heardDescriptor: string): void {
    const { globalId } = parseSpeakerDescriptor(cueSpeakerId);
    const votes = this.bySpeaker.get(globalId) ?? { male: 0, female: 0 };
    votes[parseSpeakerDescriptor(heardDescriptor).gender] += 1;
    this.bySpeaker.set(globalId, votes);
  }

  resolve(cueSpeakerId = "male:0:0"): string {
    const speaker = parseSpeakerDescriptor(cueSpeakerId);
    const own = this.bySpeaker.get(speaker.globalId);
    const votes =
      own && own.male + own.female >= MIN_VOTES ? own : this.total();
    const count = votes.male + votes.female;
    if (count < MIN_VOTES || votes.male === votes.female) return cueSpeakerId;
    return formatSpeakerDescriptor(
      votes.male > votes.female ? "male" : "female",
      speaker.genderIndex,
      speaker.globalId,
    );
  }

  private total(): GenderVotes {
    const sum = { male: 0, female: 0 };
    for (const votes of this.bySpeaker.values()) {
      sum.male += votes.male;
      sum.female += votes.female;
    }
    return sum;
  }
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
