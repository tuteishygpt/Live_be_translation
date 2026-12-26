import { afterAll, afterEach, beforeEach, describe, expect, test } from "vitest";

import { localizationProvider } from "../src/localization/localizationProvider";
import { votStorage } from "../src/utils/storage";

const originalFetch = globalThis.fetch;
const FORK_PHRASE = "VOTTtsMaxSpeed";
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
    localizationProvider.setLang("be");

    expect(localizationProvider.get("VOTSettings")).toBe(
      localizationProvider.getDefault("VOTSettings"),
    );
  });
});
