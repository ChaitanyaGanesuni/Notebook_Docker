import { describe, expect, it } from 'vitest';
import { aggregateMetrics, computeSpeechMetrics, countFillers, countRepeats, splitSentences, vocabularyDiversity, type TimedWord } from '../src';

/** Lays words out at a fixed rate and inserts silences (ms) after the given word indexes. */
function speak(text: string, msPerWord = 400, gaps: Record<number, number> = {}, startAt = 0) {
  let t = startAt;
  const words: TimedWord[] = [];
  const segments = [{ startMs: startAt, endMs: startAt }];
  text.split(' ').forEach((w, i) => {
    words.push({ text: w, startMs: t, endMs: t + msPerWord });
    t += msPerWord;
    segments[segments.length - 1]!.endMs = t;
    if (gaps[i]) {
      t += gaps[i];
      segments.push({ startMs: t, endMs: t });
    }
  });
  return { text, words, segments, durationMs: t };
}

describe('pace and pauses', () => {
  it('computes words per minute over speaking time, ignoring the silence before the first word', () => {
    const s = speak('one of the things I enjoy most is walking home', 400, {}, 5000);
    const m = computeSpeechMetrics(s);
    expect(m.wordCount).toBe(10);
    expect(m.speakingMs).toBe(4000);
    expect(m.wordsPerMinute).toBe(150);
  });

  it('separates normal phrasing from hesitation and names the words around it', () => {
    const s = speak('I went to the market because my friend called me', 300, { 4: 800, 5: 2500 });
    const m = computeSpeechMetrics(s);
    expect(m.pauses).toHaveLength(2);
    expect(m.longPauseCount).toBe(1);
    expect(m.pauses[1]).toMatchObject({ after: 'because', before: 'my', durationMs: 2500, isLong: true });
    expect(m.longestPauseMs).toBe(2500);
  });

  it('adds prompt-to-recording time to leading silence for response time', () => {
    const m = computeSpeechMetrics({ ...speak('yes I do think so', 300, {}, 1200), promptToRecordingMs: 900 });
    expect(m.responseMs).toBe(2100);
  });

  it('does not invent timing for typed answers', () => {
    const m = computeSpeechMetrics({ text: 'This answer was typed on the keyboard, not spoken.' });
    expect(m).toMatchObject({ timingSource: 'NONE', wordsPerMinute: null, longPausesPerMinute: null, continuity: null, responseMs: null });
  });

  it('reports no rate for a one-word answer', () => {
    expect(computeSpeechMetrics(speak('yes')).wordsPerMinute).toBeNull();
  });

  it('finds the longest run without a long pause', () => {
    const m = computeSpeechMetrics(speak('a b c d e f g h', 1000, { 1: 3000 }));
    expect(m.longestRunMs).toBe(6000);
  });

  it('survives empty input', () => {
    expect(computeSpeechMetrics({ text: '', words: [], segments: [], durationMs: 3000 })).toMatchObject({ wordCount: 0, wordsPerMinute: null, sentenceCount: 0 });
  });
});

describe('fillers', () => {
  const of = (t: string) => Object.fromEntries(countFillers(t).map((f) => [f.term, f.count]));
  it('counts hesitation sounds and discourse markers', () => {
    expect(of('Um, I was, uh, basically tired, you know, and umm actually sleepy')).toEqual({ um: 2, uh: 1, basically: 1, 'you know': 1, actually: 1 });
  });
  it('leaves real uses of the same words alone', () => {
    expect(of('What kind of music do you like? I like jazz. Do you know this song? It looks like rain.')).toEqual({});
  });
  it('counts "like" when it is set off or follows a form of be', () => {
    expect(of('It was like really big, and, like, very loud')).toEqual({ like: 2 });
  });
});

describe('repeats', () => {
  const of = (t: string) => Object.fromEntries(countRepeats(t).map((f) => [f.term, f.count]));
  it('finds restarted words and phrases', () => {
    expect(of('I I went to to the shop and I want to I want to buy milk')).toEqual({ i: 1, to: 1, 'i want to': 1 });
  });
  it('sees through a filler between the copies and ignores emphasis', () => {
    expect(of('the um the server is very very slow')).toEqual({ the: 1 });
  });
});

describe('sentences and vocabulary', () => {
  it('splits sentences and spots abandoned ones', () => {
    expect(splitSentences('I agree. Do you? Yes!')).toHaveLength(3);
    const m = computeSpeechMetrics({ text: 'I finished the report. Then I was going to the. We stopped because... It was fine.' });
    expect(m.completedSentenceRatio).toBe(0.5);
  });
  it('does not punish longer speech', () => {
    const chunk = 'my brother opened a tiny bakery near our station and every morning people queue for warm bread before catching their crowded train'.split(' ');
    const long = [...chunk, ...'yesterday he tried selling coffee too which surprised many regular customers because nobody expected such rich flavour from an old machine'.split(' ')];
    expect(vocabularyDiversity(long)!).toBeGreaterThan(0.85);
    expect(vocabularyDiversity(['a', 'b'])).toBeNull();
  });
});

describe('aggregateMetrics', () => {
  it('weights by time and uses the median response', () => {
    const a = computeSpeechMetrics({ ...speak('one two three four five six seven eight nine ten', 300), promptToRecordingMs: 1000 });
    const b = computeSpeechMetrics({ ...speak('one two three four five six seven eight nine ten', 600), promptToRecordingMs: 9000 });
    const c = computeSpeechMetrics({ ...speak('one two three four five six seven eight nine ten', 600), promptToRecordingMs: 2000 });
    const typed = computeSpeechMetrics({ text: 'typed words here' });
    const m = aggregateMetrics([a, b, c, typed], 'x');
    expect(m.wordsPerMinute).toBe(120);
    expect(m.responseMs).toBe(2000);
    expect(m.wordCount).toBe(33);
  });
});
