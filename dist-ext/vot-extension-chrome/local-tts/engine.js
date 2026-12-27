import * as ort from "../smallbe/vendor/ort/ort.wasm.min.mjs";
import { normalizeText } from "../smallbe/src/frontend.js";
import { splitSentences, splitShorter } from "../smallbe/src/sentences.js";
import { concatFloat32, encodeWav, limitPeak } from "../smallbe/src/wav.js";
import { pickSpeed, trimSilence } from "./audio.js";
import { createPhonemizer } from "./phonemizer.js";
import { replaceLatinWords, STRESSED_WORDS } from "./text-prep.js";

const ROOT = new URL("../smallbe/", import.meta.url);
const SENTENCE_PAUSE_SEC = 0.12;
/** З гэтага сімвала ў model.json пачынаюцца гукі, перад ім знакі прыпынку. */
const FIRST_SOUND = "p";

async function readBytes(path) {
  const response = await fetch(new URL(path, ROOT));
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function readJson(path) {
  return JSON.parse(new TextDecoder().decode(await readBytes(path)));
}

export async function createEngine() {
  ort.env.wasm.wasmPaths = new URL("vendor/ort/", ROOT).href;
  ort.env.wasm.numThreads = 1;

  const [meta, normalization, phonemizer, session] = await Promise.all([
    readJson("models/model.json"),
    readJson("data/normalization.json"),
    createPhonemizer(readBytes),
    readBytes("models/model.onnx").then((model) =>
      ort.InferenceSession.create(model, { executionProviders: ["wasm"] }),
    ),
  ]);
  for (const word of STRESSED_WORDS) phonemizer.addWord(word);

  const maxTokens = meta.max_tokens - 12;
  const sampleRate = meta.sample_rate;
  const firstSoundId = BigInt(meta.symbols.indexOf(FIRST_SOUND));

  function encode(text) {
    const phonemes = phonemizer.phonemize(text);
    if (!phonemes.ids.some((id) => id >= firstSoundId)) return [];
    if (phonemes.ids.length <= maxTokens) return [phonemes];
    const parts = splitShorter(text);
    if (parts.length === 0) throw new Error("Phrase is too long");
    return parts.flatMap(encode);
  }

  async function infer({ ids, stress }, voiceIndex, speed) {
    const outputs = await session.run({
      tokens: new ort.Tensor("int64", ids, [1, ids.length]),
      stress: new ort.Tensor("int64", stress, [1, stress.length]),
      voice: new ort.Tensor("int64", BigInt64Array.of(BigInt(voiceIndex)), [1]),
      speed: new ort.Tensor("float32", Float32Array.of(speed), [1]),
      pitch_shift: new ort.Tensor("float32", Float32Array.of(0), [1]),
      pitch_range: new ort.Tensor("float32", Float32Array.of(1), [1]),
    });
    const audio = Float32Array.from(outputs.audio.data);
    for (const tensor of Object.values(outputs)) tensor.dispose();
    limitPeak(audio, 0.99);
    return trimSilence(audio, sampleRate);
  }

  return {
    /** Вяртае WAV або null, калі ў тэксце няма чаго вымаўляць. */
    async synthesize({ text, gender, slotMs }) {
      const readable = normalizeText(replaceLatinWords(text), normalization);
      const chunks = splitSentences(readable).flatMap(encode);
      if (chunks.length === 0) return null;
      const voice = gender === "female" ? "female" : "male";
      const voiceIndex = meta.voices.indexOf(`${voice.toUpperCase()}1`);
      const tokens = chunks.reduce((sum, chunk) => sum + chunk.ids.length, 0);
      const speed = pickSpeed(tokens, slotMs, voice);
      const pause = new Float32Array(
        Math.round((SENTENCE_PAUSE_SEC / speed) * sampleRate),
      );
      const parts = [];
      for (const chunk of chunks) {
        if (parts.length > 0) parts.push(pause);
        parts.push(await infer(chunk, voiceIndex, speed));
      }
      const samples = concatFloat32(parts);
      return {
        wav: encodeWav(samples, sampleRate),
        durationSec: samples.length / sampleRate,
        tokens,
        speed,
        prepared: phonemizer.stress(readable),
      };
    },
  };
}
