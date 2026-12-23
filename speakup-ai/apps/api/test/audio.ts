import { encodeWav, SAMPLE_RATE } from '../src/audio/decode';

/** Voiced bursts and silences, e.g. [500 ms quiet, 2000 ms voice, 1800 ms quiet, 1500 ms voice]. */
export function samples(plan: { ms: number; voice: boolean; from?: number; to?: number }[]): Float32Array {
  const parts = plan.map(({ ms, voice, from = 140, to = from }) => {
    const n = Math.round((ms / 1000) * SAMPLE_RATE);
    const out = new Float32Array(n);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const noise = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      if (!voice) {
        out[i] = noise * 0.0008;
        continue;
      }
      phase += (2 * Math.PI * (from + ((to - from) * i) / n)) / SAMPLE_RATE;
      let v = 0;
      for (let h = 1; h <= 8; h++) v += Math.sin(phase * h) / h;
      out[i] = v * 0.18 * (0.8 + 0.2 * Math.sin((2 * Math.PI * 4 * i) / SAMPLE_RATE));
    }
    return out;
  });
  const all = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}
export const wav = (...plan: Parameters<typeof samples>[0]): Buffer => Buffer.from(encodeWav(samples(plan)));
export const quiet = (ms: number) => ({ ms, voice: false });
export const voice = (ms: number, from?: number, to?: number) => ({ ms, voice: true, from, to });
