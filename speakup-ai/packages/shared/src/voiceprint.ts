/** Points kept for one answer: enough to draw a wide line, small enough to ignore in the database. */
export const VOICEPRINT_POINTS = 160;

/** Squeezes or stretches a loudness curve. Squeezing keeps the loudest value of each piece, so short words do not vanish. */
export function resample(values: readonly number[], points: number): number[] {
  if (!values.length || points < 1) return [];
  return Array.from({ length: points }, (_, i) => {
    const from = Math.floor((i * values.length) / points);
    const to = Math.max(from + 1, Math.floor(((i + 1) * values.length) / points));
    return Math.max(...values.slice(from, to));
  });
}

/** Puts the answers of one session side by side, each as wide as it was long. */
export function joinVoiceprints(answers: readonly { voiceprint?: number[]; speakingMs: number }[], points = VOICEPRINT_POINTS): number[] {
  const usable = answers.filter((a) => a.voiceprint?.length && a.speakingMs > 0);
  const total = usable.reduce((s, a) => s + a.speakingMs, 0);
  if (!total) return [];
  return resample(usable.flatMap((a) => resample(a.voiceprint!, Math.max(4, Math.round((a.speakingMs / total) * points)))), points);
}
