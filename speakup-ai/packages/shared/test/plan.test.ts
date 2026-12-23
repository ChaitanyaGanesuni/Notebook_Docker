import { describe, expect, it } from 'vitest';
import {
  alignWords, buildLesson, CURRICULUM, findPronunciationSet, findSoloExercise, INTERVIEWS, isKnownSubject, nextDifficulty, nextResponseLevel, plainSentence, PRONUNCIATION_SETS, recognisedShare, setForWords, TOPICS, WORKPLACE_SCENARIOS,
  type LearnerState,
} from '../src';

const fresh: LearnerState = { difficulty: 'INTERMEDIATE', responseLevel: 0, averages: {}, longestSpeechSec: 0 };

describe('30-day curriculum', () => {
  it('has 30 ordered days whose every reference exists', () => {
    expect(CURRICULUM.map((d) => d.day)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    for (const d of CURRICULUM) {
      expect(findSoloExercise(d.warmup.exercise), `day ${d.day} warm-up`).toBeTruthy();
      expect(isKnownSubject(d.challenge.mode, d.challenge.exercise), `day ${d.day} challenge`).toBe(true);
      expect(isKnownSubject(d.conversation.mode, d.conversation.key), `day ${d.day} conversation`).toBe(true);
      expect(findPronunciationSet(d.pronunciation), `day ${d.day} pronunciation`).toBeTruthy();
    }
  });

  it('follows the weekly arc', () => {
    const longest = (w: number) => Math.max(...CURRICULUM.filter((d) => d.week === w).map((d) => d.challenge.seconds));
    expect(longest(1)).toBeLessThanOrEqual(90);
    expect(longest(2)).toBe(180);
    expect(longest(4)).toBe(600);
    expect(CURRICULUM.filter((d) => d.week === 3).every((d) => d.conversation.mode !== 'CONVERSATION')).toBe(true);
  });

  it('covers all requested topics, scenarios and interviews', () => {
    expect(TOPICS).toHaveLength(10);
    expect(WORKPLACE_SCENARIOS).toHaveLength(10);
    expect(INTERVIEWS).toHaveLength(8);
  });

  it('every lesson has the four activities and stays near the daily budget', () => {
    for (let d = 1; d <= 30; d++) {
      const lesson = buildLesson(d, fresh);
      expect(lesson.activities.map((a) => a.kind)).toEqual(['WARMUP', 'CHALLENGE', 'CONVERSATION', 'PRONUNCIATION']);
      const minutes = lesson.activities.reduce((s, a) => s + a.minutes, 0);
      expect(minutes, `day ${d}`).toBeGreaterThanOrEqual(12);
      expect(minutes, `day ${d}`).toBeLessThanOrEqual(30);
      expect(lesson.adaptations).toEqual([]);
    }
  });
});

describe('adaptation', () => {
  it('swaps the warm-up for the weakest area', () => {
    const lesson = buildLesson(9, { ...fresh, averages: { responseSpeed: 35, fluency: 70 } });
    expect(lesson.activities[0]!.subjectKey).toBe('unexpected-question');
    expect(lesson.adaptations[0]).toContain('response speed');
  });
  it('keeps the long challenges within reach', () => {
    const lesson = buildLesson(29, { ...fresh, longestSpeechSec: 95 });
    expect(lesson.activities[1]!.seconds).toBe(180);
    expect(buildLesson(29, { ...fresh, longestSpeechSec: 320 }).activities[1]!.seconds).toBe(600);
  });
  it('tightens and relaxes the response window', () => {
    expect(nextResponseLevel(2, [true, true, true])).toBe(3);
    expect(nextResponseLevel(2, [true, true])).toBe(2);
    expect(nextResponseLevel(2, [false, false, true])).toBe(1);
    expect(nextResponseLevel(0, [false, false])).toBe(0);
    expect(nextResponseLevel(6, [true, true, true])).toBe(6);
  });
  it('moves difficulty only on agreement', () => {
    expect(nextDifficulty('BEGINNER', [85, 82, 90])).toBe('INTERMEDIATE');
    expect(nextDifficulty('ADVANCED', [85, 82, 90])).toBe('ADVANCED');
    expect(nextDifficulty('INTERMEDIATE', [40, 44, 90])).toBe('INTERMEDIATE');
  });
});

describe('word alignment', () => {
  const verdicts = (t: string, h: string) => alignWords(t, h).map((w) => `${w.word}:${w.verdict}${w.heardAs ? `(${w.heardAs})` : ''}`);
  it('marks clear, different, missing and extra words', () => {
    expect(verdicts('I think there are three', 'I tink there three big')).toEqual(['i:CLEAR', 'think:DIFFERENT(tink)', 'there:CLEAR', 'are:MISSING', 'three:CLEAR', 'big:EXTRA']);
  });
  it('does not blame the speaker for homophones and digits', () => {
    expect(recognisedShare(alignWords('The cache and queue at six', 'The cash and Q at 6'))).toBe(100);
  });
  it('links words to a practice set', () => {
    expect(setForWords(['algorithm'])?.key).toBe('th');
    expect(setForWords(['asked', 'jumped'])?.key).toBe('final-consonants');
  });
  it('has intonation targets and clean sentence text', () => {
    expect(PRONUNCIATION_SETS.find((s) => s.key === 'intonation')!.sentences.every((s) => s.intonation)).toBe(true);
    expect(plainSentence('Are you *ready*?')).toBe('Are you ready?');
  });
});
