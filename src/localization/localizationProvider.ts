import logger from "#utils/logger.ts";
import type { FlatPhrases, Locale, Phrase } from "../types/localization";
import { lang } from "../utils/localization";
import { votStorage } from "../utils/storage";
import { toFlatObj } from "../utils/utils";
import rawDefaultLocale from "./locales/en.json";

export type LangOverride = Locale | "auto";

const DEFAULT_LANG: LangOverride = "be";
const DEFAULT_LOCALE: FlatPhrases = toFlatObj(rawDefaultLocale);
// Raw text keeps every page from parsing all the languages: only the selected
// one is parsed.
const LOCALE_FILES = import.meta.glob<string>("./locales/*.json", {
  eager: true,
  query: "?raw",
  import: "default",
});

const availableLocales: readonly LangOverride[] = (() => {
  const locales =
    typeof AVAILABLE_LOCALES !== "undefined" && Array.isArray(AVAILABLE_LOCALES)
      ? AVAILABLE_LOCALES
      : ["en"];

  // Older extension builds injected AVAILABLE_LOCALES without the `auto`
  // option. Always expose it so Settings -> Language can restore automatic
  // detection.
  return locales.includes("auto")
    ? (locales as LangOverride[])
    : (["auto", ...locales] as LangOverride[]);
})();

function loadLocale(lang: string): Partial<FlatPhrases> {
  const source = LOCALE_FILES[`./locales/${lang}.json`];
  return source ? toFlatObj(JSON.parse(source)) : {};
}

class LocalizationProvider {
  lang: string;
  locale: Partial<FlatPhrases>;
  readonly defaultLocale: FlatPhrases = DEFAULT_LOCALE;

  private readonly warnedMissingKeys = new Set<string>();
  private _langOverride: LangOverride = DEFAULT_LANG;

  constructor() {
    this.lang = this.getLang();
    this.locale = loadLocale(this.lang);
  }

  async init() {
    this._langOverride = await votStorage.get<LangOverride>(
      "localeLangOverride",
      DEFAULT_LANG,
    );
    this.setLang(this.getLang());
    return this;
  }

  get langOverride() {
    return this._langOverride;
  }

  getLang(): string {
    return this.langOverride === "auto" ? lang : this.langOverride;
  }

  getAvailableLangs(): LangOverride[] {
    return [...availableLocales];
  }

  setLang(lang: string) {
    this.lang = lang;
    this.locale = loadLocale(lang);
    this.warnedMissingKeys.clear();
  }

  async changeLang(newLang: LangOverride) {
    if (this.langOverride === newLang) {
      return false;
    }

    await votStorage.set("localeLangOverride", newLang);
    this._langOverride = newLang;
    this.setLang(this.getLang());
    return true;
  }

  private getFromLocale(
    locale: Partial<FlatPhrases>,
    key: Phrase,
    source: "default" | "locale" = "locale",
  ) {
    const phrase = locale[key];
    return phrase ?? this.warnMissingKey(locale, key, source);
  }

  private warnMissingKey(
    locale: Partial<FlatPhrases>,
    key: Phrase,
    source: "default" | "locale",
  ): undefined {
    const warningKey = `${source}:${key}`;
    if (this.warnedMissingKeys.has(warningKey)) {
      return undefined;
    }

    this.warnedMissingKeys.add(warningKey);
    logger.warn(
      "[localizationProvider] locale",
      locale,
      "doesn't contain key",
      key,
    );
    return undefined;
  }

  getDefault(key: Phrase) {
    return this.getFromLocale(this.defaultLocale, key, "default") ?? key;
  }

  get(key: Phrase) {
    return this.getFromLocale(this.locale, key) ?? this.getDefault(key);
  }

  getLangLabel(lang: string) {
    // Hebrew has the old code `iw` in the phrases.
    const key = `langs.${lang === "he" ? "iw" : lang}` as Phrase;
    if (key in this.defaultLocale) {
      const label = this.get(key);
      if (label) {
        return label;
      }
    }
    return lang.toUpperCase();
  }
}

export const localizationProvider = new LocalizationProvider();
export const t = localizationProvider.get.bind(localizationProvider);
/**
 * In the userscript build, SystemJS wrapping allowed a top-level await.
 * For the extension build we bootstrap through loader scripts and keep the
 * runtime initialization explicit, so avoid top-level await and expose a lazy
 * ready Promise instead.
 */
let localizationProviderReadyPromise: Promise<LocalizationProvider> | null =
  null;

export function ensureLocalizationProviderReady(): Promise<LocalizationProvider> {
  localizationProviderReadyPromise ??= localizationProvider.init();
  return localizationProviderReadyPromise;
}
