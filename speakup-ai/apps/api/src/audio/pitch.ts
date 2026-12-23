import type { SpeechSegment } from '@speakup/shared';
import { SAMPLE_RATE } from './decode';

const WINDOW = 1024;
const HOP_MS = 20;
const MIN_HZ = 70;
const MAX_HZ = 400;

export interface PitchAnalysis {
  /** Semitones around the speaker's own median, so voices can be compared. Null where there is no clear pitch. */
  contour: (number | null)[];
  hopMs: number;
  ending: 'RISING' | 'FALLING' | 'FLAT' | 'UNCLEAR';
  /** Movement over the final part of the utterance, in semitones. */
  endingChange: number | null;
}

/** Fundamental frequency of one window by normalised autocorrelation, or null if it is not clearly voiced. */
function pitchOf(samples: Float32Array, start: number): number | null {
  const minLag = Math.floor(SAMPLE_RATE / MAX_HZ);
  const maxLag = Math.ceil(SAMPLE_RATE / MIN_HZ);
  if (start + WINDOW + maxLag >= samples.length) return null;
  let energy = 0;
  for (let i = 0; i < WINDOW; i++) energy += samples[start + i]! ** 2;
  if (energy / WINDOW < 1e-5) return null;

  const scores = new Float32Array(maxLag + 2);
  let best = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let cross = 0;
    let shifted = 0;
    for (let i = 0; i < WINDOW; i++) {
      const b = samples[start + i + lag]!;
      cross += samples[start + i]! * b;
      shifted += b * b;
    }
    scores[lag] = cross / Math.sqrt(energy * shifted + 1e-12);
    best = Math.max(best, scores[lag]!);
  }
  if (best < 0.6) return null;
  // Take the first strong peak: later ones are multiples of the true period.
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    const s = scores[lag]!;
    if (s >= best * 0.9 && s >= scores[lag - 1]! && s >= scores[lag + 1]!) return SAMPLE_RATE / lag;
  }
  return null;
}

const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)]! : 0;
};

export function analysePitch(samples: Float32Array, segments: readonly SpeechSegment[]): PitchAnalysis {
  const empty: PitchAnalysis = { contour: [], hopMs: HOP_MS, ending: 'UNCLEAR', endingChange: null };
  const first = segments[0];
  const last = segments[segments.length - 1];
  if (!first || !last) return empty;

  const hz: (number | null)[] = [];
  for (let ms = first.startMs; ms < last.endMs; ms += HOP_MS) hz.push(pitchOf(samples, Math.round((ms / 1000) * SAMPLE_RATE)));
  const voiced = hz.filter((v): v is number => v !== null);
  if (voiced.length < 10) return empty;

  const centre = median(voiced);
  const contour = hz.map((v) => {
    if (v === null) return null;
    const st = 12 * Math.log2(v / centre);
    // More than an octave from the median is a tracking error, not intonation.
    return Math.abs(st) > 12 ? null : Math.round(st * 10) / 10;
  });

  // One or two isolated frames are tracking noise.
  for (let i = 0; i < contour.length; ) {
    let end = i;
    while (end < contour.length && contour[end] !== null) end++;
    if (end - i > 0 && end - i < 3) contour.fill(null, i, end);
    i = end + 1;
  }

  // Compare the start and end of the last ~400 ms of voiced sound.
  const tail = contour.filter((v): v is number => v !== null).slice(-Math.round(400 / HOP_MS));
  if (tail.length < 8) return { ...empty, contour };
  const third = Math.max(3, Math.floor(tail.length / 3));
  const change = Math.round((median(tail.slice(-third)) - median(tail.slice(0, third))) * 10) / 10;
  return { contour, hopMs: HOP_MS, ending: change >= 1.5 ? 'RISING' : change <= -1.5 ? 'FALLING' : 'FLAT', endingChange: change };
}
