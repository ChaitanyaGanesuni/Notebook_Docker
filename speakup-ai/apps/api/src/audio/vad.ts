import { resample, VOICEPRINT_POINTS, type SpeechSegment } from '@speakup/shared';
import { SAMPLE_RATE } from './decode';

const FRAME_MS = 20;
const FRAME = (SAMPLE_RATE * FRAME_MS) / 1000;
/** Speech must rise this far above the room's own noise. */
const MARGIN_DB = 9;
/** Anything this quiet is silence, however quiet the room. */
const FLOOR_DB = -52;
const MIN_SPEECH_MS = 100;
/** Bridges the tiny closures inside words ("t", "k", "p"). */
const BRIDGE_MS = 180;

const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? FLOOR_DB;

function loudness(samples: Float32Array): number[] {
  const levels: number[] = [];
  for (let i = 0; i + FRAME <= samples.length; i += FRAME) {
    let mean = 0;
    for (let k = i; k < i + FRAME; k++) mean += samples[k]!;
    mean /= FRAME;
    let sum = 0;
    for (let k = i; k < i + FRAME; k++) sum += (samples[k]! - mean) ** 2;
    levels.push(10 * Math.log10(sum / FRAME + 1e-10));
  }
  return levels;
}

/** Energy-based voice activity detection. Measures when sound was made, not what was said. */
export function detectSpeech(samples: Float32Array): SpeechSegment[] {
  const levels = loudness(samples);
  if (!levels.length) return [];

  const sorted = [...levels].sort((a, b) => a - b);
  const noise = percentile(sorted, 0.1);
  const loud = percentile(sorted, 0.95);
  // With almost no silence in the clip the 10th percentile is speech itself, so cap the threshold below the loud level.
  const threshold = Math.max(FLOOR_DB, Math.min(noise + MARGIN_DB, loud - 18));

  const segments: SpeechSegment[] = [];
  levels.forEach((level, i) => {
    if (level < threshold) return;
    const startMs = i * FRAME_MS;
    const last = segments[segments.length - 1];
    if (last && startMs - last.endMs <= BRIDGE_MS) last.endMs = startMs + FRAME_MS;
    else segments.push({ startMs, endMs: startMs + FRAME_MS });
  });
  return segments.filter((s) => s.endMs - s.startMs >= MIN_SPEECH_MS);
}

export const voicedMs = (segments: readonly SpeechSegment[]): number => segments.reduce((sum, s) => sum + s.endMs - s.startMs, 0);

/** The voice from its first to its last sound, as a curve from 0 (silence) to 100 (its loudest moments), for drawing. */
export function voiceprint(samples: Float32Array, segments: readonly SpeechSegment[]): number[] {
  const levels = loudness(samples);
  const inVoice = (i: number) => segments.some((s) => i * FRAME_MS >= s.startMs && i * FRAME_MS < s.endMs);
  const voiced = levels.filter((_, i) => inVoice(i)).sort((a, b) => a - b);
  if (!voiced.length) return [];
  const top = percentile(voiced, 0.97);
  // Halfway between how loud it is and how loud it seems, so soft words stay visible and strong ones stand out.
  const height = (l: number) => Math.round(Math.max(8, Math.min(100, 100 * 10 ** ((l - top) / 28))));
  const curve = levels.map((l, i) => (inVoice(i) ? height(l) : 0)).slice(Math.floor(segments[0]!.startMs / FRAME_MS), Math.ceil(segments.at(-1)!.endMs / FRAME_MS));
  return resample(curve, Math.min(VOICEPRINT_POINTS, curve.length));
}
