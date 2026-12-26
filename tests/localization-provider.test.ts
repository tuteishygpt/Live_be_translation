import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";

import { localizationProvider } from "../src/localization/localizationProvider";
import { votStorage } from "../src/utils/storage";

const originalFetch = globalThis.fetch;
const FORK_PHRASE = "VOTTtsMaxSpeed";
// Phrases of removed features: proxies, accounts, updates, audio download.
const UNUSED_PHRASES =
  /proxy|account|update|token|log(in|out)|signedin|refresh|localehash|audiodownload|translateapierrors|translationtextservice|notaffecttovoice/i;
let requests = 0;

beforeEach(async () => {
  requests = 0;
  globalThis.fetch = (async () => {
    requests += 1;
    return new Response("{}");
  }) as typeof fetch;
  await votStorage.delete("localeLangOverride");
  await localizationProvider.init();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

afterAll(async () => {
  await votStorage.delete("localeLangOverride");
  await localizationProvider.init();
});

describe("localizationProvider", () => {
  test("Belarusian has every phrase the interface shows", () => {
    localizationProvider.setLang("be");
    const phrase = /\{\d\}/g;
    const missing = Object.entries(localizationProvider.defaultLocale).filter(
      ([key, text]) => {
        const translated = localizationProvider.locale[key as "VOTSettings"];
        return translated === undefined
          ? !UNUSED_PHRASES.test(key)
          : String(translated.match(phrase)) !== String(text.match(phrase));
      },
    );
    expect(missing).toEqual([]);
  });

  test("starts in Belarusian and offers it in the menu", () => {
    expect(localizationProvider.lang).toBe("be");
    expect(localizationProvider.get("VOTSettings")).toBe("Налады");
  });

  test("switches the language without any network request", async () => {
    expect(await localizationProvider.changeLang("de")).toBe(true);

    expect(localizationProvider.get("VOTSettings")).toBe("Einstellung");
    expect(await votStorage.get("localeLangOverride", "auto")).toBe("de");
    expect(requests).toBe(0);
  });

  test("does nothing when the language is already selected", async () => {
    await localizationProvider.changeLang("de");

    expect(await localizationProvider.changeLang("de")).toBe(false);
  });

  test("restores the selected language on start", async () => {
    await votStorage.set("localeLangOverride", "uk");
    await localizationProvider.init();

    expect(localizationProvider.lang).toBe("uk");
    expect(localizationProvider.get("VOTSettings")).toBe("Налаштування");
  });

  test("falls back to English for a missing phrase", () => {
    localizationProvider.setLang("pl");

    expect(localizationProvider.get(FORK_PHRASE)).toBe(
      localizationProvider.getDefault(FORK_PHRASE),
    );
  });

  test("falls back to English for a language without a locale", () => {
    localizationProvider.setLang("xx");

    expect(localizationProvider.get("VOTSettings")).toBe(
      localizationProvider.getDefault("VOTSettings"),
    );
  });
});
