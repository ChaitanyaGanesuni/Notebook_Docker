import { describe, expect, it } from 'vitest';
import { aggregateMetrics, computeSpeechMetrics, diffWords, joinVoiceprints, resample, TOPICS } from '../src';

const show = (said: string, better: string) => diffWords(said, better).map((w) => (w.kind === 'SAME' ? w.text : w.kind === 'REMOVED' ? `-${w.text}` : `+${w.text}`)).join(' ');

describe('diffWords', () => {
  it('marks only the words that changed', () => {
    expect(show('yesterday I go to the office', 'Yesterday I went to the office.')).toBe('Yesterday I -go +went to the office.');
    expect(show('he asked me why the consumer is slow', 'he asked me why the consumer was slow')).toBe('he asked me why the consumer -is +was slow');
    expect(show('We are agree', 'We agree')).toBe('We -are agree');
    expect(show('', 'Hello there')).toBe('+Hello +there');
  });
});

describe('voiceprints', () => {
  it('keeps short loud moments when squeezed and silence when stretched', () => {
    expect(resample([0, 0, 90, 0, 0, 0], 2)).toEqual([90, 0]);
    expect(resample([10, 0], 4)).toEqual([10, 10, 0, 0]);
    expect(resample([], 5)).toEqual([]);
  });
  it('gives each answer the width of its length', () => {
    const joined = joinVoiceprints([{ voiceprint: [100, 100], speakingMs: 3000 }, { voiceprint: [20, 20], speakingMs: 1000 }, { speakingMs: 5000 }], 40);
    expect(joined).toHaveLength(40);
    expect(joined.filter((v) => v === 100)).toHaveLength(30);
  });
  it('is carried from answers to the whole session, and left out when there is none', () => {
    const spoken = computeSpeechMetrics({ text: 'one two three four', segments: [{ startMs: 0, endMs: 2500 }], durationMs: 2500, voiceprint: [50, 60, 70, 80] });
    const typed = computeSpeechMetrics({ text: 'typed answer' });
    expect(aggregateMetrics([spoken, typed], 'one two three four typed answer').voiceprint).toHaveLength(160);
    expect('voiceprint' in typed).toBe(false);
  });
});

it('has questions to choose from for every topic', () => {
  for (const t of TOPICS) expect(t.questions.length, t.key).toBeGreaterThanOrEqual(3);
});
