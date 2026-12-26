import { availableLangs as rawAvailableLangs } from "@vot.js/shared/consts";
import type { RequestLang, ResponseLang } from "@vot.js/shared/types/data";

/**
 * Повний перелік цільових мов для безкоштовного перекладу та озвучування (STT + MT + TTS).
 * Українська мова ('uk') є пріоритетною.
 * Російська мова ('ru') ПОВНІСТЮ ВИКЛЮЧЕНА зі списку мов перекладу та озвучування.
 */
export const FREE_AVAILABLE_TTS = [
  "uk",
  "en",
  "pl",
  "de",
  "fr",
  "es",
  "it",
  "pt",
  "cs",
  "sk",
  "bg",
  "ro",
  "hu",
  "nl",
  "sv",
  "da",
  "fi",
  "no",
  "el",
  "tr",
  "zh",
  "ja",
  "ko",
  "ar",
  "kk",
  "hi",
  "id",
  "vi",
  "th",
  "he",
  "be",
] as const;

/**
 * Мови, які озвучує лише локальна модель. Її має тільки розширення, тож
 * юзерскрипт і збірки без моделі цих мов не пропонують.
 */
const LOCAL_TTS_LANGS = new Set<string>(["be"]);

export function isLocalTtsLang(langCode: string): boolean {
  return LOCAL_TTS_LANGS.has(langCode.toLowerCase().split(/[-_]/)[0]);
}

function isTargetLangAvailable(langCode: string): boolean {
  if (!(FREE_AVAILABLE_TTS as readonly string[]).includes(langCode)) {
    return false;
  }
  if (!isLocalTtsLang(langCode)) return true;
  const bundled = (globalThis as { __VOT_LOCAL_TTS_LANGS__?: unknown })
    .__VOT_LOCAL_TTS_LANGS__;
  return Array.isArray(bundled) && bundled.includes(langCode);
}

export function getAvailableTargetLangs(): string[] {
  return FREE_AVAILABLE_TTS.filter(isTargetLangAvailable);
}

export type FreeResponseLang = (typeof FREE_AVAILABLE_TTS)[number] | ResponseLang;

/**
 * Вхідні мови відео (джерела), з яких можна перекладати.
 * Включає 'ru' виключно як мову оригіналу відео (для перекладу з російськомовних відео іншими мовами).
 */
export const FREE_AVAILABLE_SOURCE_LANGS: readonly RequestLang[] = Array.from(
  new Set([
    "auto",
    "uk",
    "en",
    ...(rawAvailableLangs as readonly string[]),
    ...FREE_AVAILABLE_TTS,
  ]),
) as RequestLang[];

// Хелпери vot.js відкидають визначену мову відео, якої немає в їхньому списку,
// а змінити його можна лише на місці.
const votJsLangs = rawAvailableLangs as unknown as string[];
votJsLangs.push(
  ...FREE_AVAILABLE_SOURCE_LANGS.filter((code) => !votJsLangs.includes(code)),
);

const FORBIDDEN_TARGET_LANGS = new Set(["ru", "ru-ru", "rus"]);

const SLAVIC_FALLBACK_TO_UK = new Set([
  "uk",
  "be",
  "bg",
  "mk",
  "sr",
  "bs",
  "hr",
  "sl",
  "pl",
  "sk",
  "cs",
]);

function getNavigatorLang(): string {
  if (typeof navigator === "undefined") {
    return "uk";
  }

  return navigator.language?.toLowerCase().split(/[-_]/u)[0] || "uk";
}

/**
 * Гарантує, що цільова мова перекладу/озвучування ніколи не буде 'ru'.
 * Якщо передано 'ru' або непідтримуваний код, повертає 'uk' (або 'en' залежно від локалі).
 */
export function sanitizeTargetLang(
  candidate: string | undefined | null,
  fallback: string = "uk",
): ResponseLang {
  const safeFallback = FORBIDDEN_TARGET_LANGS.has(fallback.toLowerCase())
    ? ("uk" as ResponseLang)
    : (fallback as ResponseLang);

  if (!candidate) {
    return safeFallback;
  }

  const normalized = candidate.trim().toLowerCase();
  const base = normalized.split(/[-_]/)[0];

  if (
    FORBIDDEN_TARGET_LANGS.has(normalized) ||
    FORBIDDEN_TARGET_LANGS.has(base)
  ) {
    return safeFallback;
  }

  if (isTargetLangAvailable(base)) {
    return base as ResponseLang;
  }

  if (SLAVIC_FALLBACK_TO_UK.has(base)) {
    return "uk" as ResponseLang;
  }

  return safeFallback;
}

function resolveCalculatedResLang(baseLang: string): ResponseLang {
  const normalized = (baseLang || "uk").toLowerCase().split(/[-_]/)[0];

  if (FORBIDDEN_TARGET_LANGS.has(normalized)) {
    return "uk" as ResponseLang;
  }

  if (isTargetLangAvailable(normalized)) {
    return normalized as ResponseLang;
  }

  if (SLAVIC_FALLBACK_TO_UK.has(normalized)) {
    return "uk" as ResponseLang;
  }

  return "en" as ResponseLang;
}

export const lang = getNavigatorLang();
export const calculatedResLang: ResponseLang = resolveCalculatedResLang(lang);
