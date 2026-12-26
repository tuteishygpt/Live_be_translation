import { createEngine } from "./engine.js";

let engine = null;

function getEngine() {
  engine ??= createEngine().catch((err) => {
    engine = null;
    throw err;
  });
  return engine;
}

self.onmessage = async ({ data: job }) => {
  try {
    const { synthesize } = await getEngine();
    if (job.warmUp) {
      self.postMessage({ ok: true });
      return;
    }
    const wav = (await synthesize(job))?.wav;
    self.postMessage({ ok: Boolean(wav), wav }, wav ? [wav] : []);
  } catch (err) {
    self.postMessage({ ok: false, error: String(err?.message ?? err) });
  }
};
