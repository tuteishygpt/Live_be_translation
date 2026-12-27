import { synthEdgeInWorker } from "./edge-voice.js";
import { buildAllowedRequest } from "./request-policy.js";
import { parseSpeakerDesc } from "./speaker.js";

// Фоновий сервіс-воркер Live BE Translation (MV3) з підтримкою чоловічих та жіночих голосів для 3+ людей
// Сервер голосів Edge відповідає лише браузеру Edge, а Chrome отримує відмову 403
const IS_EDGE_BROWSER = /Edg\//u.test(navigator.userAgent);

function uint8ToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8(base64) {
  try {
    const cleaned = String(base64 || "").replace(/[\r\n\s]/g, "");
    const binary = atob(cleaned);
    if (binary.length <= 64) return null;
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function extractMp3FromBatchExecute(rawText) {
  if (!rawText || !rawText.includes("jQ1olc")) return null;
  for (const line of String(rawText).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("[[")) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed)) continue;
      for (const entry of parsed) {
        if (Array.isArray(entry) && entry[0] === "wrb.fr" && entry[1] === "jQ1olc" && typeof entry[2] === "string") {
          const inner = JSON.parse(entry[2]);
          if (Array.isArray(inner) && typeof inner[0] === "string" && inner[0]) {
            const decoded = base64ToUint8(inner[0]);
            if (decoded) return decoded;
          }
        }
      }
    } catch {}
  }
  const regexMatch = /"jQ1olc"\s*,\s*"\[\s*\\"([A-Za-z0-9+/=_\\-]+)\\"/u.exec(rawText);
  if (regexMatch?.[1]) {
    return base64ToUint8(regexMatch[1].replaceAll("\\u003d", "="));
  }
  return null;
}

async function synthGoogleBatchExecuteInWorker(text, targetLang) {
  const rpcUrl = "https://translate.google.com/_/TranslateWebserverUi/data/batchexecute?rpcids=jQ1olc&bl=boq_translate-webserver_20240115.08_p0&hl=uk&soc-app=1&soc-platform=1&soc-device=1&_reqid=106543&rt=c";
  const rpcPayload = [[["jQ1olc", JSON.stringify([text, targetLang, null, "null"]), null, "generic"]]];
  const body = "f.req=" + encodeURIComponent(JSON.stringify(rpcPayload)) + "&";
  const res = await fetch(rpcUrl, {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body
  });
  if (!res.ok) throw new Error("batchexecute status " + res.status);
  const rawText = await res.text();
  const bytes = extractMp3FromBatchExecute(rawText);
  if (!bytes || bytes.byteLength <= 64) throw new Error("empty batchexecute audio");
  return bytes;
}

async function synthGoogleDirectUrlInWorker(url) {
  const res = await fetch(url, { credentials: "omit" });
  if (!res.ok) throw new Error("status " + res.status);
  const buf = await res.arrayBuffer();
  if (buf.byteLength <= 64) throw new Error("too small");
  return new Uint8Array(buf);
}

async function synthChromeGtxInWorker(text, targetLang) {
  const candidates = [
    synthGoogleBatchExecuteInWorker(text, targetLang),
    synthGoogleDirectUrlInWorker(`https://translate.google.com/translate_tts?${new URLSearchParams({ ie: "UTF-8", q: text, tl: targetLang, total: "1", idx: "0", textlen: String(text.length), client: "tw-ob", prev: "input", ttsspeed: "1" }).toString()}`),
    synthGoogleDirectUrlInWorker(`https://clients5.google.com/translate_tts?${new URLSearchParams({ ie: "UTF-8", client: "dict-chrome-ex", tl: targetLang, q: text }).toString()}`),
    synthGoogleDirectUrlInWorker(`https://translate.google.com/translate_tts?${new URLSearchParams({ ie: "UTF-8", tl: targetLang, client: "gtx", q: text }).toString()}`)
  ];
  try {
    return await Promise.any(candidates);
  } catch {
    return null;
  }
}

const OFFSCREEN_PATH = "local-tts/offscreen.html";
let creatingOffscreen = null;

async function ensureOffscreen() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  if (contexts.length > 0) return;
  creatingOffscreen ??= chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    // Не AUDIO_PLAYBACK: з ім Chrome закрывае дакумент праз 30 с без гуку.
    reasons: ["WORKERS"],
    justification: "Runs the bundled Belarusian speech model in a Web Worker."
  }).finally(() => { creatingOffscreen = null; });
  await creatingOffscreen;
}

async function synthLocal({ text, speakerId, slotMs, pageId, epoch, warmUp }) {
  await ensureOffscreen();
  return await chrome.runtime.sendMessage({
    target: "vot-local-tts",
    job: { text, gender: parseSpeakerDesc(speakerId).gender, slotMs, pageId, epoch, warmUp }
  });
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  // Лакальны голас не мае запаснога: чужая мова горшая за паведамленне пра памылку.
  if (msg?.type === "VOT_BG_TTS" && msg.payload?.engine === "local") {
    synthLocal(msg.payload).then(
      (result) => sendResponse(result ?? { ok: false }),
      (err) => sendResponse({ ok: false, error: String(err) })
    );
    return true;
  }

  if (msg?.type === "VOT_BG_TTS") {
    (async () => {
      try {
        const { engine, text, targetLang = "uk", speakerId = 0, speechRate = 1.0 } = msg.payload || {};
        const voices = {
          edge: () => synthEdgeInWorker(text, targetLang, speakerId, speechRate),
          chrome: () => synthChromeGtxInWorker(text, targetLang)
        };
        let order = ["chrome"];
        if (engine === "edge") order = IS_EDGE_BROWSER ? ["edge", "chrome"] : ["chrome", "edge"];
        for (const usedEngine of order) {
          const bytes = await voices[usedEngine]();
          if (!bytes || bytes.byteLength <= 64) continue;
          sendResponse({ ok: true, engine: usedEngine, base64: uint8ToBase64(bytes) });
          return;
        }
        sendResponse({ ok: false });
      } catch (e) {
        sendResponse({ ok: false, error: String(e) });
      }
    })();
    return true;
  }

  if (msg?.type === "VOT_BG_BROWSER") {
    sendResponse({ edge: IS_EDGE_BROWSER });
    return false;
  }

  if (msg?.type === "VOT_BG_XHR") {
    (async () => {
      try {
        const request = buildAllowedRequest(msg.payload);
        if (!request) {
          sendResponse({ ok: false, error: "Address is not allowed" });
          return;
        }
        const { url, init } = request;
        const resp = await fetch(url, init);
        const buf = await resp.arrayBuffer();
        const rawHeaders = Array.from(resp.headers.entries()).map(([k, v]) => `${k}: ${v}`).join("\r\n");
        sendResponse({
          ok: true,
          status: resp.status,
          statusText: resp.statusText,
          finalUrl: resp.url || url,
          responseHeaders: rawHeaders,
          contentType: resp.headers.get("content-type") || "application/octet-stream",
          base64: uint8ToBase64(new Uint8Array(buf))
        });
      } catch (err) {
        sendResponse({ ok: false, error: String(err) });
      }
    })();
    return true;
  }
});
