import { createSynthesisQueue } from "./queue.js";

// Слоўнікі займаюць сотні мегабайт, таму без працы рухавік выгружаецца.
const IDLE_UNLOAD_MS = 10 * 60 * 1000;

let worker = null;
let idleTimer = 0;

function unload() {
  worker?.terminate();
  worker = null;
}

function runInWorker(job) {
  clearTimeout(idleTimer);
  worker ??= new Worker("worker.js", { type: "module" });
  return new Promise((resolve) => {
    worker.onmessage = ({ data }) => resolve(data);
    worker.onerror = (event) => {
      unload();
      resolve({ ok: false, error: event.message || "Worker failed" });
    };
    worker.postMessage(job);
  }).finally(() => {
    idleTimer = setTimeout(unload, IDLE_UNLOAD_MS);
  });
}

// Чарга жыве тут, а не ў Worker: там сінтэз блакуе паведамленні пра перамотку.
const queue = createSynthesisQueue(runInWorker);

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== "vot-local-tts") return;
  queue.add(msg.job).then((result) => {
    sendResponse({
      ok: Boolean(result?.ok),
      error: result?.error,
      base64: result?.wav ? toBase64(result.wav) : undefined,
    });
  });
  return true;
});
