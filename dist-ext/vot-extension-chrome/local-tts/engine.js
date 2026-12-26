import * as ort from "../smallbe/vendor/ort/ort.wasm.min.mjs";
import {
  canonicalizeG2PInput,
  normalizeText,
} from "../smallbe/src/frontend.js";
import {
  PhonemeEncoder,
  splitShorter,
} from "../smallbe/src/phoneme-encoder.js";
import {
  applyStressDictionary,
  applyStressPipeline,
} from "../smallbe/src/stress-pipeline.js";
import { createStressPredictor } from "../smallbe/src/stress-predictor.js";
import { concatFloat32, encodeWav, limitPeak } from "../smallbe/src/wav.js";
import { pickSpeed, trimSilence } from "./audio.js";
import {
  removeCliticStress,
  replaceLatinWords,
  stressOverrides,
} from "./text-prep.js";

const ROOT = new URL("../smallbe/", import.meta.url);

async function readBytes(path) {
  const response = await fetch(new URL(path, ROOT));
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function readJson(path) {
  const bytes = await readBytes(path);
  if (!path.endsWith(".gz")) return JSON.parse(new TextDecoder().decode(bytes));
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).json();
}

export async function createEngine() {
  ort.env.wasm.wasmPaths = new URL("vendor/ort/", ROOT).href;
  ort.env.wasm.numThreads = 1;

  const [meta, normalization, statistics, dictionary, resources, grammar, model] =
    await Promise.all([
      readJson("models/tiny-voca-be-vocoder.json"),
      readJson("data/normalization.json"),
      readJson("data/stresses-stat.json"),
      readJson("data/stresses-nohomographs.json.gz"),
      readJson("g2p/resources.json"),
      readJson("g2p/grammar.json.gz"),
      readBytes("models/tiny-voca-be-vocoder.onnx"),
    ]);

  globalThis.belg2pStressDictionary = dictionary;
  globalThis.belg2pStatistics = statistics;
  globalThis.belg2pResources = resources;
  globalThis.belg2pGrammar = grammar;
  const g2p = await import("../smallbe/g2p/belg2p.mjs");

  const predictSegment = createStressPredictor({
    ort,
    readJson,
    readBytes,
    status: () => {},
    log: () => {},
  });
  const encoder = new PhonemeEncoder(meta);
  const session = await ort.InferenceSession.create(model, {
    executionProviders: ["wasm"],
  });
  const maxTokens = Number(meta.max_tokens || 512) - 12;
  const sampleRate = Number(meta.sample_rate || 24000);

  function encode(text) {
    const encoded = encoder.encode(g2p.phonemizeIPA(text));
    if (!encoded.hasPronounceable) return [];
    if (encoded.ids.length <= maxTokens) return [encoded];
    const parts = splitShorter(text);
    if (parts.length === 0) throw new Error("Phrase is too long");
    return parts.flatMap(encode);
  }

  async function prepare(text) {
    const normalized = applyStressDictionary(
      canonicalizeG2PInput(
        normalizeText(replaceLatinWords(text.trim()), normalization),
      ),
      stressOverrides,
    );
    const stressed = await applyStressPipeline(normalized, {
      dictionary,
      statistics,
      predictSegment,
      isKnownWord: g2p.hasDictionaryWord,
      useML: true,
    });
    return removeCliticStress(stressed.text).trim();
  }

  async function infer(chunk, voiceIndex, speed) {
    const { ids, stress } = chunk;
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
    prepare,
    /** Вяртае WAV або null, калі ў тэксце няма чаго вымаўляць. */
    async synthesize({ text, gender, slotMs }) {
      if (!/[\p{L}\p{N}]/u.test(text)) return null;
      const prepared = await prepare(text);
      const chunks = prepared ? encode(prepared) : [];
      if (chunks.length === 0) return null;
      const tokens = chunks.reduce((sum, chunk) => sum + chunk.ids.length, 0);
      const speed = pickSpeed(tokens, slotMs);
      const voiceIndex = Math.max(
        0,
        meta.voices.indexOf(gender === "female" ? "FEMALE1" : "MALE1"),
      );
      const parts = [];
      for (const chunk of chunks) {
        parts.push(await infer(chunk, voiceIndex, speed));
      }
      const samples = concatFloat32(parts);
      return {
        wav: encodeWav(samples, sampleRate),
        durationSec: samples.length / sampleRate,
        tokens,
        speed,
        prepared,
      };
    },
  };
}
