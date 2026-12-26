import { createTimeoutSignal } from "#utils/abort.ts";
import { toErrorMessage } from "#utils/errors.ts";
import { GM_fetch } from "#utils/gm.ts";
import { sanitizeTargetLang } from "#utils/localization.ts";
import logger from "#utils/logger.ts";
import {
  GOOGLE_GTX_BATCH_URL,
  GOOGLE_GTX_TRANSLATE_URL,
  MSEDGE_TRANSLATE_URL,
} from "./consts";
import type { FetchOpts } from "../../types/utils/gm";

/** Мови, яких немає в Microsoft Translator. */
const MSEDGE_UNSUPPORTED_TARGETS = new Set(["be"]);
const IMMUTABLE_LOOKUP_CACHE_TTL_MS = Number.MAX_SAFE_INTEGER;
const BATCH_TIMEOUT_MS = 10_000;
const BATCH_MAX_LINES = 100;
const BATCH_MAX_CHARS = 9000;

type LineBatchTranslator = (
  texts: string[],
  fromLang: string,
  toLang: string,
) => Promise<string[] | undefined>;

/**
 * GM_xmlhttpRequest у розширенні ігнорує `timeout`, тому завислий запит
 * обриваємо сигналом — інакше він назавжди зупинив би чергу перекладу.
 */
async function requestLineBatch(
  url: string,
  init: FetchOpts,
  expectedLines: number,
): Promise<unknown[] | undefined> {
  const { signal, cleanup } = createTimeoutSignal(BATCH_TIMEOUT_MS);
  try {
    const res = await GM_fetch(url, {
      ...init,
      method: "POST",
      timeout: BATCH_TIMEOUT_MS,
      signal,
    });
    const data = res.ok ? ((await res.json()) as unknown) : undefined;
    if (Array.isArray(data) && data.length === expectedLines) return data;
    logger.warn(`[translateLines] ${url} rejected the batch: ${res.status}`);
  } catch (err) {
    logger.warn(`[translateLines] ${url} failed:`, toErrorMessage(err));
  } finally {
    cleanup();
  }
  return undefined;
}

/**
 * Безкоштовний Google Translate GTX API (Chrome) без ключів та оплати
 */
const GoogleFreeTranslateAPI = {
  async translateSingle(
    text: string,
    fromLang: string,
    toLang: string,
  ): Promise<string | undefined> {
    if (!text.trim()) return text;
    try {
      const sl = !fromLang || fromLang === "auto" ? "auto" : fromLang;
      const tl = sanitizeTargetLang(toLang, "uk");
      const params = new URLSearchParams({
        client: "gtx",
        sl,
        tl,
        dt: "t",
        q: text,
      });
      const res = await GM_fetch(
        `${GOOGLE_GTX_TRANSLATE_URL}?${params.toString()}`,
        {
          timeout: 5000,
          responseCache: {
            ttlMs: IMMUTABLE_LOOKUP_CACHE_TTL_MS,
            cacheName: "vot-google-gtx-v1",
            allowStaleOnError: true,
          },
        },
      );
      if (!res.ok) return undefined;
      const data = await res.json();
      if (!Array.isArray(data) || !Array.isArray(data[0])) return undefined;
      const translated = data[0]
        .map((part: unknown) => (Array.isArray(part) ? String(part[0] ?? "") : ""))
        .join("");
      return translated || undefined;
    } catch (err) {
      logger.warn("[GoogleFreeTranslateAPI] failed:", toErrorMessage(err));
      return undefined;
    }
  },

  async translateBatch(
    texts: string[],
    fromLang: string,
    toLang: string,
  ): Promise<string[] | undefined> {
    const params = new URLSearchParams({
      client: "gtx",
      sl: fromLang || "auto",
      tl: toLang,
    });
    const data = await requestLineBatch(
      `${GOOGLE_GTX_BATCH_URL}?${params}`,
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body: new URLSearchParams(texts.map((text) => ["q", text])).toString(),
      },
      texts.length,
    );
    // Для sl=auto кожен елемент приходить парою [переклад, мова оригіналу]
    return data?.map((item) =>
      String((Array.isArray(item) ? item[0] : item) ?? ""),
    );
  },

  async detect(text: string): Promise<string | undefined> {
    if (!text.trim()) return undefined;
    try {
      const params = new URLSearchParams({
        client: "gtx",
        sl: "auto",
        tl: "uk",
        dt: "t",
        q: text.slice(0, 350),
      });
      const res = await GM_fetch(
        `${GOOGLE_GTX_TRANSLATE_URL}?${params.toString()}`,
        {
          timeout: 4000,
        },
      );
      if (!res.ok) return undefined;
      const data = await res.json();
      if (Array.isArray(data) && typeof data[2] === "string" && data[2]) {
        return data[2].toLowerCase().split(/[-_]/)[0];
      }
      return undefined;
    } catch {
      return undefined;
    }
  },
};

/**
 * Безкоштовний Microsoft Edge Translator без ключа. Попередній спосіб із
 * токеном (`/translate/auth`) Microsoft вимкнув: він відповідає 404.
 */
const DirectEdgeTranslateAPI = {
  async translateBatch(
    texts: string[],
    fromLang: string,
    toLang: string,
  ): Promise<string[] | undefined> {
    const params = new URLSearchParams({
      from: fromLang === "auto" ? "" : fromLang,
      to: toLang,
      isEnterpriseClient: "false",
    });
    const data = (await requestLineBatch(
      `${MSEDGE_TRANSLATE_URL}?${params}`,
      {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(texts),
      },
      texts.length,
    )) as { translations?: { text?: string }[] }[] | undefined;
    return data?.map((item) => item?.translations?.[0]?.text ?? "");
  },
};

function chunkLineIndexes(indexes: number[], texts: string[]): number[][] {
  const chunks: number[][] = [];
  let chars = 0;
  for (const index of indexes) {
    const current = chunks[chunks.length - 1];
    if (
      current &&
      current.length < BATCH_MAX_LINES &&
      chars + texts[index].length <= BATCH_MAX_CHARS
    ) {
      current.push(index);
      chars += texts[index].length;
    } else {
      chunks.push([index]);
      chars = texts[index].length;
    }
  }
  return chunks;
}

function getLineBatchTranslators(toLang: string): LineBatchTranslator[] {
  const google: LineBatchTranslator = (texts, from, to) =>
    GoogleFreeTranslateAPI.translateBatch(texts, from, to);
  if (MSEDGE_UNSUPPORTED_TARGETS.has(toLang)) return [google];
  return [
    (texts, from, to) => DirectEdgeTranslateAPI.translateBatch(texts, from, to),
    google,
  ];
}

/**
 * Перекладає рядки незалежно один від одного. `undefined` означає, що жоден
 * сервіс не переклав рядок, — на відміну від `translate`, який у такому разі
 * повертає оригінал і не дає відрізнити збій від перекладу.
 */
export async function translateLines(
  texts: string[],
  fromLang = "",
  toLang = "uk",
): Promise<(string | undefined)[]> {
  const to = sanitizeTargetLang(toLang, "uk");
  const from = fromLang.toLowerCase().split(/[-_]/)[0];
  if (from === to) return [...texts];

  const results = texts.map((text) => (text.trim() ? undefined : text));
  for (const translateBatch of getLineBatchTranslators(to)) {
    const missing = [...texts.keys()].filter((i) => results[i] === undefined);
    for (const chunk of chunkLineIndexes(missing, texts)) {
      const translated = await translateBatch(
        chunk.map((i) => texts[i]),
        from,
        to,
      );
      if (translated?.length !== chunk.length) break;
      chunk.forEach((lineIndex, k) => {
        results[lineIndex] = translated[k].trim() || undefined;
      });
    }
  }
  return results;
}

/**
 * Безкоштовний переклад тексту з двостороннім fallback (Microsoft Edge <-> Google Chrome GTX).
 * Жодного перекладу на російську мову ('ru') не виконується — будь-який запит з toLang='ru' автоматично перенаправляється на 'uk'.
 */
export async function translate(
  text: string | string[],
  fromLang = "",
  toLang = "uk",
) {
  const safeToLang = sanitizeTargetLang(toLang, "uk");
  const normalizedFrom = fromLang ? fromLang.toLowerCase().split(/[-_]/)[0] : "";

  if (normalizedFrom && safeToLang && normalizedFrom === safeToLang) {
    return text;
  }

  if (Array.isArray(text)) {
    const translated = await translateLines(text, normalizedFrom, safeToLang);
    return translated.map((line, i) => line ?? text[i]);
  }

  const isEdgeSupported = !MSEDGE_UNSUPPORTED_TARGETS.has(safeToLang);
  if (isEdgeSupported) {
    const edgeBatch = await DirectEdgeTranslateAPI.translateBatch(
      [text],
      normalizedFrom,
      safeToLang,
    );
    if (edgeBatch?.[0]) return edgeBatch[0];
  }

  const googleSingle = await GoogleFreeTranslateAPI.translateSingle(
    text,
    normalizedFrom,
    safeToLang,
  );
  return googleSingle ?? text;
}

export async function detect(text: string) {
  return (await GoogleFreeTranslateAPI.detect(text)) ?? "en";
}
