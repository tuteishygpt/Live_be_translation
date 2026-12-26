/**
 * Audio post-processing (peak limiting, edge fade) and PCM16 WAV encoder.
 */

export function limitPeak(samples, maxPeak = 0.99) {
  let loudest = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    if (Number.isFinite(v)) {
      const a = Math.abs(v);
      if (a > loudest) loudest = a;
    }
  }
  const scale = loudest > maxPeak ? maxPeak / loudest : 1;
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Number.isFinite(samples[i]) ? samples[i] * scale : 0;
  }
}

export function applyEdgeFade(samples, fadeSamples) {
  if (fadeSamples <= 1 || samples.length < 2) return;
  const n = Math.min(fadeSamples, Math.floor(samples.length / 2));
  for (let i = 0; i < n; i++) {
    const gain = 0.5 * (1 - Math.cos((Math.PI * i) / n));
    samples[i] *= gain;
    samples[samples.length - 1 - i] *= gain;
  }
}

export function concatFloat32(chunks) {
  const total = chunks.reduce((sum, arr) => sum + arr.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export function encodeWav(samples, sampleRate = 24000) {
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  const writeStr = (pos, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  for (let i = 0; i < samples.length; i++) {
    const s = Number.isFinite(samples[i]) ? Math.max(-1, Math.min(1, samples[i])) : 0;
    const pcm = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
    view.setInt16(44 + i * 2, pcm, true);
  }
  return bytes;
}
