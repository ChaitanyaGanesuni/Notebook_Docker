import type { CategoryScore, ScoreCard, SpeechMetricsResult } from './types';
import { SCORE_CATEGORIES } from './types';

/** Under this many words the sample is too small to score honestly. */
export const MIN_WORDS_TO_SCORE = 20;
/** Comfortable conversational range. Inside it, faster is not better. */
export const COMFORTABLE_WPM = { min: 105, max: 165 } as const;

type Point = readonly [x: number, y: number];

/** Straight-line interpolation through points sorted by x, clamped at both ends. */
export function interpolate(x: number, points: readonly Point[]): number {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1]!;
    const [x2, y2] = points[i]!;
    if (x <= x2) return y1 + ((x - x1) / (x2 - x1)) * (y2 - y1);
  }
  return last[1];
}

const clamp = (n: number) => Math.round(Math.max(0, Math.min(100, n)));

export function paceScore(wpm: number): number {
  return interpolate(wpm, [[30, 10], [60, 40], [85, 72], [COMFORTABLE_WPM.min, 100], [COMFORTABLE_WPM.max, 100], [190, 78], [230, 45]]);
}

export function responseSpeedScore(responseMs: number): number {
  return clamp(interpolate(responseMs, [[800, 100], [1500, 92], [2500, 78], [4000, 58], [7000, 32], [12000, 10]]));
}

const pauseScore = (perMinute: number) => interpolate(perMinute, [[0, 100], [1, 92], [3, 70], [6, 40], [10, 12]]);
const fillerScore = (per100: number) => interpolate(per100, [[0, 100], [2, 92], [5, 70], [10, 40], [18, 10]]);
const repeatScore = (per100: number) => interpolate(per100, [[0, 100], [1, 88], [3, 62], [7, 25]]);
const continuityScore = (ratio: number) => interpolate(ratio, [[0.35, 10], [0.55, 45], [0.7, 72], [0.82, 95], [0.9, 100]]);

/** Pace is only 20% of fluency: steady, connected speech matters more than speed. */
export function fluencyScore(m: SpeechMetricsResult): number | null {
  if (m.wordsPerMinute === null || m.longPausesPerMinute === null || m.continuity === null) return null;
  const repeatsPer100 = m.wordCount ? (m.repeatCount / m.wordCount) * 100 : 0;
  return clamp(
    0.3 * pauseScore(m.longPausesPerMinute) +
      0.25 * continuityScore(m.continuity) +
      0.2 * paceScore(m.wordsPerMinute) +
      0.15 * fillerScore(m.fillersPer100Words) +
      0.1 * repeatScore(repeatsPer100),
  );
}

/**
 * Observable delivery signals that listeners tend to read as confidence. It says nothing about how the speaker felt.
 */
export function confidenceIndicatorScore(m: SpeechMetricsResult, turnCount: number): number | null {
  if (m.longPausesPerMinute === null) return null;
  const wordsPerTurn = m.wordCount / Math.max(1, turnCount);
  const parts: [number, number][] = [
    [0.3, pauseScore(m.longPausesPerMinute)],
    [0.2, fillerScore(m.fillersPer100Words)],
    [0.2, interpolate(wordsPerTurn, [[3, 15], [12, 50], [30, 82], [50, 100]])],
    [0.15, interpolate((m.completedSentenceRatio ?? 0.5) * 100, [[30, 25], [70, 70], [95, 100]])],
  ];
  if (m.responseMs !== null) parts.push([0.15, responseSpeedScore(m.responseMs)]);
  const weight = parts.reduce((s, [w]) => s + w, 0);
  return clamp(parts.reduce((s, [w, v]) => s + w * v, 0) / weight);
}

export function diversityScore(diversity: number): number {
  return clamp(interpolate(diversity, [[0.45, 20], [0.6, 50], [0.7, 72], [0.8, 92], [0.88, 100]]));
}

export interface AiJudgedScores {
  clarity: number;
  grammar: number;
  vocabulary: number;
  sentenceConstruction: number;
}

export interface ScoreInput {
  metrics: SpeechMetricsResult;
  turnCount: number;
  /** Null when no language model was available. */
  ai: AiJudgedScores | null;
  /** From a dedicated pronunciation service. */
  assessedPronunciation?: number | null;
  /** Mean speech-to-text confidence, 0..1. */
  recognitionConfidence?: number | null;
}

const none = (reason: string): CategoryScore => ({ value: null, basis: null, reason });

export function buildScoreCard({ metrics: m, turnCount, ai, assessedPronunciation, recognitionConfidence }: ScoreInput): ScoreCard {
  if (m.wordCount < MIN_WORDS_TO_SCORE) {
    const reason = `Speak at least ${MIN_WORDS_TO_SCORE} words to get a score.`;
    return Object.fromEntries(SCORE_CATEGORIES.map((c) => [c, none(reason)])) as ScoreCard;
  }
  const measured = (value: number | null, reason: string): CategoryScore => (value === null ? none(reason) : { value, basis: 'MEASURED' });
  const fromAi = (value: number | undefined, fallback: CategoryScore): CategoryScore =>
    value === undefined ? fallback : { value: clamp(value), basis: 'AI_ESTIMATE' };
  const noTiming = 'Needs a voice recording with timing.';
  const noAi = 'Needs a connected AI model.';

  return {
    fluency: measured(fluencyScore(m), noTiming),
    responseSpeed: measured(m.responseMs === null ? null : responseSpeedScore(m.responseMs), 'Needs a prompt followed by a voice answer.'),
    confidence: measured(confidenceIndicatorScore(m, turnCount), noTiming),
    clarity: fromAi(ai?.clarity, none(noAi)),
    grammar: fromAi(ai?.grammar, none(noAi)),
    vocabulary: fromAi(
      ai?.vocabulary,
      m.vocabularyDiversity === null ? none(noAi) : { value: diversityScore(m.vocabularyDiversity), basis: 'ESTIMATED' },
    ),
    sentenceConstruction: fromAi(ai?.sentenceConstruction, none(noAi)),
    pronunciation:
      typeof assessedPronunciation === 'number'
        ? { value: clamp(assessedPronunciation), basis: 'ASSESSED' }
        : typeof recognitionConfidence === 'number'
          ? { value: clamp(interpolate(recognitionConfidence, [[0.3, 20], [0.6, 55], [0.8, 78], [0.95, 97]])), basis: 'ESTIMATED' }
          : none('Use the Pronunciation Coach for this score.'),
  };
}

/** Plain average of the categories that could be scored. */
export function overallScore(card: ScoreCard): number | null {
  const values = SCORE_CATEGORIES.map((c) => card[c].value).filter((v): v is number => v !== null);
  return values.length >= 2 ? clamp(values.reduce((s, v) => s + v, 0) / values.length) : null;
}
