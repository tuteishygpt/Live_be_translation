import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { joinWavFiles } from "../src/modules/freePipeline/localTts";
import {
  getAvailableTargetLangs,
  sanitizeTargetLang,
} from "../src/utils/localization";

const extensionDir = "../dist-ext/vot-extension-chrome/local-tts";
const { createSynthesisQueue } = await import(`${extensionDir}/queue.js`);
const { replaceLatinWords, spellAbbreviations, STRESSED_WORDS } = await import(
  `${extensionDir}/text-prep.js`
);
const { MAX_SPEED, pickSpeed, trimSilence } = await import(
  `${extensionDir}/audio.js`
);

const { createPhonemizer } = await import(`${extensionDir}/phonemizer.js`);

const requestedUrls = vi.hoisted(() => [] as string[]);
vi.mock("#utils/gm.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/utils/gm")>()),
  GM_fetch: vi.fn(async (url: string, init: { body?: string } = {}) => {
    requestedUrls.push(url);
    const lines = new URLSearchParams(init.body).getAll("q");
    return Response.json(lines.map((line) => `бел(${line})`));
  }),
}));

const bundle = globalThis as { __VOT_LOCAL_TTS_LANGS__?: string[] };

describe("Belarusian as a target language", () => {
  beforeEach(() => {
    bundle.__VOT_LOCAL_TTS_LANGS__ = ["be"];
    requestedUrls.length = 0;
  });
  afterEach(() => {
    delete bundle.__VOT_LOCAL_TTS_LANGS__;
  });

  it("is offered only where the local voice is bundled", () => {
    expect(getAvailableTargetLangs()).toContain("be");
    expect(sanitizeTargetLang("be-BY")).toBe("be");

    delete bundle.__VOT_LOCAL_TTS_LANGS__;
    expect(getAvailableTargetLangs()).not.toContain("be");
    expect(sanitizeTargetLang("be")).toBe("uk");
  });

  it("is translated without Microsoft, which does not support it", async () => {
    const { translateLines } = await import(
      "../src/modules/translateText/service"
    );
    expect(await translateLines(["Hello"], "en", "be")).toEqual(["бел(Hello)"]);
    expect(requestedUrls).toHaveLength(1);
    expect(requestedUrls[0]).toContain("translate.googleapis.com");
  });

  it("never falls back to a network voice", async () => {
    const { synthesizeCueAudioWithBidirectionalFallback } = await import(
      "../src/modules/freePipeline/freeTts"
    );
    const audio = await synthesizeCueAudioWithBidirectionalFallback(
      "Добры дзень",
      "be",
      "male:0:0",
      "edge",
    );
    expect(audio).toBeNull();
    expect(requestedUrls).toHaveLength(0);
  });
});

describe("synthesis queue", () => {
  it("runs one job at a time and drops queued jobs after a seek", async () => {
    const started: string[] = [];
    let release = () => {};
    const queue = createSynthesisQueue(async (job: { text: string }) => {
      started.push(job.text);
      if (job.text === "a") await new Promise<void>((r) => (release = r));
      return job.text;
    });
    const a = queue.add({ pageId: "p", epoch: 0, text: "a" });
    const b = queue.add({ pageId: "p", epoch: 0, text: "b" });
    const other = queue.add({ pageId: "q", epoch: 0, text: "other" });
    const c = queue.add({ pageId: "p", epoch: 1, text: "c" });
    expect(started).toEqual(["a"]);
    release();
    expect(await Promise.all([a, b, other, c])).toEqual([
      "a",
      null,
      "other",
      "c",
    ]);
  });

  it("continues after a failed job", async () => {
    const queue = createSynthesisQueue(async (job: { text: string }) => {
      if (job.text === "bad") throw new Error("bad");
      return job.text;
    });
    const bad = queue.add({ pageId: "p", epoch: 0, text: "bad" });
    const good = queue.add({ pageId: "p", epoch: 0, text: "good" });
    await expect(bad).rejects.toThrow("bad");
    expect(await good).toBe("good");
  });
});

describe("Belarusian text preparation", () => {
  it("reads names as words and abbreviations by letters", () => {
    expect(replaceLatinWords("на YouTube і Wi-Fi")).toBe("на ю́туб і вай-фай");
    expect(replaceLatinWords("AI і USB")).toBe("AI і USB");
    expect(replaceLatinWords("Docker")).not.toMatch(/[a-z]/i);
  });

  it("gives the voice model the symbols it was trained on", async () => {
    const root = new URL(`${extensionDir}/../smallbe/`, import.meta.url);
    const phonemizer = await createPhonemizer((path: string) =>
      readFile(new URL(path, root)),
    );
    for (const word of STRESSED_WORDS) phonemizer.addWord(word);
    const { symbols } = JSON.parse(
      await readFile(new URL("models/model.json", root), "utf8"),
    );
    const { ids, stress } = phonemizer.phonemize("Добры дзень!");
    expect(Array.from(ids, (id) => symbols[Number(id)]).join(" ")).toBe(
      "<bos> d ɔ b r ɨ <sp> d͡zʲ ɛ nʲ ! <eos>",
    );
    expect(Array.from(stress, Number)).toEqual([
      0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0,
    ]);
    expect(phonemizer.stress("Яна пайшла на канал")).toBe(
      "Яна́ пайшла́ на кана́л",
    );
    expect(() => phonemizer.addWord("б\u0301")).toThrow();
  });

  it("reads numbers, units and abbreviations in words", async () => {
    const root = new URL(`${extensionDir}/../smallbe/`, import.meta.url);
    const { normalize } = await createPhonemizer((path: string) =>
      readFile(new URL(path, root)),
    );
    expect(normalize("Каля 15 чалавек, вул. Леніна, 10 м/с")).toBe(
      "Каля пятнаццаці чалавек, вуліца Леніна, дзесяць метраў за секунду",
    );
    expect(normalize("I раптам двух- і трохпавярховых")).toBe(
      "І раптам двух- і трохпавярховых",
    );
    expect(
      normalize(spellAbbreviations("GPT-4 і USB у XX ст.", normalize)),
    ).toBe("джы пі ці-чатыры і юэсбі\u0301 ў дваццатым стагоддзі");
  });

  it("speeds up only phrases that do not fit", () => {
    expect(pickSpeed(40, 10_000)).toBe(1);
    expect(pickSpeed(60, 3000)).toBeGreaterThan(1.1);
    expect(pickSpeed(60, 3000, "female")).toBeGreaterThan(
      pickSpeed(60, 3000, "male"),
    );
    expect(pickSpeed(200, 1000)).toBe(MAX_SPEED);
    expect(pickSpeed(200, 0)).toBe(1);
  });

  it("trims silence around speech", () => {
    const samples = new Float32Array(3000);
    samples.fill(0.5, 1000, 2000);
    const trimmed = trimSilence(samples, 1000);
    expect(trimmed.length).toBe(1000 + 20 + 60);
  });
});
