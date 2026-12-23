import { describe, expect, it } from 'vitest';
import {
  AiEvaluationSchema, buildScoreCard, computeSpeechMetrics, confidenceIndicatorScore, describeHesitations, fluencyScore, isGroundedQuote, overallScore, paceScore, responseSpeedScore, SCORE_CATEGORIES,
  type SpeechMetricsResult,
} from '../src';

const base: SpeechMetricsResult = {
  ...computeSpeechMetrics({ text: 'placeholder' }),
  timingSource: 'AUDIO', wordCount: 120, speakingMs: 60_000, voicedMs: 50_000, wordsPerMinute: 120, longPauseCount: 0, longPausesPerMinute: 0, continuity: 0.85,
  fillerCount: 0, fillersPer100Words: 0, repeatCount: 0, responseMs: 1200, completedSentenceRatio: 1, vocabularyDiversity: 0.8,
};

describe('scores', () => {
  it('does not reward speed beyond a comfortable pace', () => {
    expect(paceScore(110)).toBe(paceScore(160));
    expect(paceScore(210)).toBeLessThan(paceScore(130));
  });

  it('ranks steady slower speech above fast broken speech', () => {
    const steady = fluencyScore({ ...base, wordsPerMinute: 95 })!;
    const broken = fluencyScore({ ...base, wordsPerMinute: 170, longPausesPerMinute: 6, continuity: 0.55, fillersPer100Words: 9 })!;
    expect(steady).toBeGreaterThan(broken + 25);
  });

  it('falls as response time grows', () => {
    const s = [500, 2000, 4000, 8000, 20000].map(responseSpeedScore);
    expect([...s].sort((a, b) => b - a)).toEqual(s);
    expect(s[0]).toBe(100);
  });

  it('gives longer answers a higher confidence indicator', () => {
    expect(confidenceIndicatorScore(base, 2)!).toBeGreaterThan(confidenceIndicatorScore(base, 24)!);
  });
});

describe('score card', () => {
  const ai = { clarity: 70, grammar: 60, vocabulary: 65, sentenceConstruction: 62 };

  it('labels where each number comes from', () => {
    const card = buildScoreCard({ metrics: base, turnCount: 3, ai, assessedPronunciation: 81 });
    expect(card.fluency.basis).toBe('MEASURED');
    expect(card.grammar).toEqual({ value: 60, basis: 'AI_ESTIMATE' });
    expect(card.pronunciation).toEqual({ value: 81, basis: 'ASSESSED' });
    expect(buildScoreCard({ metrics: base, turnCount: 3, ai, recognitionConfidence: 0.8 }).pronunciation.basis).toBe('ESTIMATED');
  });

  it('leaves gaps instead of guessing when the model or the audio is missing', () => {
    const card = buildScoreCard({ metrics: { ...computeSpeechMetrics({ text: 'word '.repeat(30) }) }, turnCount: 1, ai: null });
    for (const c of ['fluency', 'grammar', 'clarity', 'pronunciation', 'responseSpeed'] as const) {
      expect(card[c].value).toBeNull();
      expect(card[c].reason).toBeTruthy();
    }
  });

  it('refuses to score a handful of words', () => {
    const card = buildScoreCard({ metrics: { ...base, wordCount: 6 }, turnCount: 1, ai });
    expect(SCORE_CATEGORIES.every((c) => card[c].value === null)).toBe(true);
    expect(overallScore(card)).toBeNull();
  });
});

describe('grounding', () => {
  const transcript = 'Yesterday I am going to the office and my manager he ask me about the delay.';
  it('keeps real quotes, including slightly shortened ones', () => {
    expect(isGroundedQuote('I am going to the office', transcript, 'I went to the office')).toBe(true);
    expect(isGroundedQuote('my manager ask me about the delay', transcript, 'my manager asked me about the delay')).toBe(true);
  });
  it('drops invented quotes and corrections that change nothing', () => {
    expect(isGroundedQuote('She do not like pizza', transcript, 'She does not like pizza')).toBe(false);
    expect(isGroundedQuote('I am going to the office', transcript, 'I am going to the office.')).toBe(false);
  });
});

it('describes the longest hesitations first', () => {
  const list = describeHesitations({ ...base, pauses: [{ startMs: 0, durationMs: 1300, isLong: true, after: 'the' }, { startMs: 9, durationMs: 3100, isLong: true, after: 'because', before: 'we' }, { startMs: 9, durationMs: 700, isLong: false }] });
  expect(list.map((h) => h.text)).toEqual(['You stopped for 3.1 seconds between "because" and "we".', 'You stopped for 1.3 seconds after "the".']);
});

it('rejects malformed model output', () => {
  expect(AiEvaluationSchema.safeParse({ scores: { clarity: 900 } }).success).toBe(false);
});
