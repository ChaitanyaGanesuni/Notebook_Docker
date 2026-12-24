import type { CountedTerm, Pause, SpeechMetricsResult, SpeechSegment, TimedWord, TimingSource } from './types';
import { joinVoiceprints } from './voiceprint';

/** Gaps shorter than this are normal phrasing, not hesitation. */
export const PAUSE_MS = 500;
/** From about here a listener notices that the speaker is stuck. */
export const LONG_PAUSE_MS = 1200;

const ALWAYS_FILLERS = new Set(['um', 'umm', 'uh', 'uhh', 'uhm', 'erm', 'er', 'hmm', 'hm', 'mm', 'ah', 'eh', 'aa', 'aah']);
const DISCOURSE_FILLERS = ['you know', 'i mean', 'sort of', 'kind of', 'actually', 'basically', 'literally', 'honestly'];
/** "kind of" and "sort of" are nouns after these ("what kind of", "a kind of"). */
const NOUN_CUES = new Set(['a', 'what', 'which', 'this', 'that', 'some', 'any', 'every', 'one', 'same', 'different', 'the', 'each', 'another']);
/** "like" is a verb or preposition after these. */
const LIKE_CUES = new Set([
  'i', 'you', 'we', 'they', 'he', 'she', 'people', 'would', "i'd", "we'd", "you'd", "they'd", 'to', "don't", "didn't", "doesn't", 'do', 'did',
  'really', 'also', 'looks', 'look', 'looked', 'feels', 'feel', 'felt', 'sounds', 'sound', 'something', 'things', 'tools', 'technologies',
  'just', 'more', 'much', 'not', 'seems', 'seem', 'exactly', 'places', 'most', 'always', 'never', 'it', 'topics', 'countries', 'features',
]);
const EMPHATIC_REPEATS = new Set(['very', 'really', 'so', 'no', 'yes', 'yeah', 'bye', 'many', 'ha', 'okay', 'ok', 'well', 'that', 'had', 'long', 'far', 'much']);
const STOP_WORDS = new Set(
  ('a an the and or but so because if then than when while as of at by for with about into to from in on off up down out over under again i me my we our you your he him his she her it its they them their this that these those is am are was were be been being have has had do does did will would can could should may might must not no yes very just also there here what which who whom how why where all any some more most other such only own same too now get got go going one two three really like know think want say said make time thing things people lot well okay right yeah i\'m it\'s don\'t that\'s i\'ve we\'re they\'re you\'re didn\'t can\'t').split(' '),
);
/** Ending on one of these usually means the sentence was abandoned. */
const DANGLING = new Set(['and', 'but', 'because', 'so', 'the', 'a', 'an', 'to', 'of', 'with', 'for', 'if', 'when', 'that', 'my', 'is', 'are', 'was', 'or', 'which', 'very', 'in', 'on', 'at', 'from', 'i', "i'm", 'we', 'than', 'as']);

export function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '').replace(/^'+|'+$/g, '');
}

export function tokenize(text: string): string[] {
  return text
    .replace(/[\u2013\u2014]/g, ' ')
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?\u2026])\s+/)
    .map((s) => s.trim())
    .filter((s) => /[a-z0-9]/i.test(s));
}

function isCompleteSentence(sentence: string): boolean {
  if (/(\.\.\.|\u2026|-|\u2014)$/.test(sentence)) return false;
  if (!/[.!?]$/.test(sentence)) return false;
  const words = tokenize(sentence);
  const last = words[words.length - 1];
  // A final "?" or a pronoun reply ("So am I.") is fine; a dangling connector is not.
  if (!last) return false;
  if (sentence.endsWith('?')) return true;
  return words.length === 1 || !DANGLING.has(last);
}

function toCounts(map: Map<string, number>): CountedTerm[] {
  return [...map.entries()].map(([term, count]) => ({ term, count })).sort((a, b) => b.count - a.count || a.term.localeCompare(b.term));
}

export function countFillers(text: string): CountedTerm[] {
  const counts = new Map<string, number>();
  const bump = (term: string) => counts.set(term, (counts.get(term) ?? 0) + 1);
  const raw = text.split(/\s+/).filter(Boolean);
  const words = raw.map(normalizeWord);

  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const prev = words[i - 1] ?? '';
    if (ALWAYS_FILLERS.has(word)) {
      bump(word.replace(/^(u+m+|uhm|erm|er)$/, 'um').replace(/^(uh+|ah|eh|a+h?)$/, 'uh').replace(/^(h?m+)$/, 'hmm'));
      continue;
    }
    const pair = `${word} ${words[i + 1] ?? ''}`;
    if (DISCOURSE_FILLERS.includes(pair)) {
      const isNoun = (pair === 'kind of' || pair === 'sort of') && NOUN_CUES.has(prev);
      // "Do you know", "if you know": a real verb, not a filler.
      const isVerb = (pair === 'you know' && ['do', 'if', 'did', 'as', 'that', 'what', 'how'].includes(prev)) || (pair === 'i mean' && ['what', 'do'].includes(prev));
      if (!isNoun && !isVerb) bump(pair);
      i += 1;
      continue;
    }
    if (DISCOURSE_FILLERS.includes(word)) {
      bump(word);
      continue;
    }
    if (word === 'like') {
      const setOff = /[,]$/.test(raw[i]!) || /[,]$/.test(raw[i - 1] ?? '');
      if (setOff || (i > 0 && ['was', 'is', 'are', 'were', "it's", 'and', 'so', 'but'].includes(prev) && !LIKE_CUES.has(prev))) bump('like');
    }
  }
  return toCounts(counts);
}

/** Immediate restarts: "I I", "in the in the". Deliberate emphasis such as "very very" is ignored. */
export function countRepeats(text: string): CountedTerm[] {
  const counts = new Map<string, number>();
  // Fillers between the two copies do not hide the restart: "the um the".
  const words = tokenize(text).filter((w) => !ALWAYS_FILLERS.has(w));
  let i = 0;
  while (i < words.length) {
    let matched = 0;
    for (const size of [3, 2, 1]) {
      const a = words.slice(i, i + size);
      const b = words.slice(i + size, i + size * 2);
      if (a.length === size && b.length === size && a.every((w, k) => w === b[k])) {
        if (size === 1 && (EMPHATIC_REPEATS.has(a[0]!) || /^\d+$/.test(a[0]!))) continue;
        const term = a.join(' ');
        counts.set(term, (counts.get(term) ?? 0) + 1);
        matched = size;
        break;
      }
    }
    i += matched || 1;
  }
  return toCounts(counts);
}

export function findOverusedWords(text: string): CountedTerm[] {
  const words = tokenize(text);
  if (words.length < 40) return [];
  const counts = new Map<string, number>();
  for (const w of words) {
    if (w.length < 4 || STOP_WORDS.has(w) || ALWAYS_FILLERS.has(w)) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const threshold = Math.max(4, Math.ceil(words.length * 0.03));
  return toCounts(counts).filter((c) => c.count >= threshold).slice(0, 5);
}

/** Moving-average type/token ratio: unlike a plain ratio it does not fall simply because someone spoke longer. */
export function vocabularyDiversity(words: string[], window = 40): number | null {
  if (words.length < 20) return null;
  if (words.length <= window) return new Set(words).size / words.length;
  let total = 0;
  let n = 0;
  for (let i = 0; i + window <= words.length; i++) {
    total += new Set(words.slice(i, i + window)).size / window;
    n++;
  }
  return total / n;
}

/** Joins voice segments split by gaps too short to be a pause. */
export function mergeSegments(segments: SpeechSegment[], maxGapMs = PAUSE_MS): SpeechSegment[] {
  const merged: SpeechSegment[] = [];
  for (const seg of [...segments].sort((a, b) => a.startMs - b.startMs)) {
    const last = merged[merged.length - 1];
    if (last && seg.startMs - last.endMs < maxGapMs) last.endMs = Math.max(last.endMs, seg.endMs);
    else merged.push({ ...seg });
  }
  return merged;
}

export interface MetricsInput {
  text: string;
  words?: TimedWord[];
  /** Voice activity from the audio signal. Preferred over word timestamps, which speech-to-text tends to stretch across pauses. */
  segments?: SpeechSegment[];
  /** Loudness over the recording, 0..100. */
  voiceprint?: number[];
  /** Full length of the recording. */
  durationMs?: number;
  /** Time between the end of the prompt and the start of the recording. */
  promptToRecordingMs?: number;
}

const round = (n: number, digits = 0) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

export function computeSpeechMetrics(input: MetricsInput): SpeechMetricsResult {
  const text = input.text.trim();
  const tokens = tokenize(text);
  const spoken = tokens.filter((w) => !ALWAYS_FILLERS.has(w));
  const wordCount = spoken.length;
  const timed = (input.words ?? []).filter((w) => w.endMs >= w.startMs);

  let timingSource: TimingSource = 'NONE';
  let segments: SpeechSegment[] = [];
  if (input.segments?.length) {
    timingSource = 'AUDIO';
    segments = mergeSegments(input.segments);
  } else if (timed.length >= 2) {
    timingSource = 'TRANSCRIPT';
    segments = mergeSegments(timed.map(({ startMs, endMs }) => ({ startMs, endMs })));
  }

  const first = segments[0];
  const last = segments[segments.length - 1];
  const speakingMs = first && last ? last.endMs - first.startMs : 0;
  const voicedMs = segments.reduce((sum, s) => sum + (s.endMs - s.startMs), 0);

  const pauses: Pause[] = [];
  for (let i = 1; i < segments.length; i++) {
    const startMs = segments[i - 1]!.endMs;
    const endMs = segments[i]!.startMs;
    const mid = (startMs + endMs) / 2;
    const prevWord = timed.filter((w) => w.startMs < startMs).at(-1) ?? timed.filter((w) => w.startMs < mid).at(-1);
    const nextWord = prevWord ? timed[timed.indexOf(prevWord) + 1] : undefined;
    pauses.push({
      startMs: round(startMs),
      durationMs: round(endMs - startMs),
      after: prevWord && normalizeWord(prevWord.text),
      before: nextWord && normalizeWord(nextWord.text),
      isLong: endMs - startMs >= LONG_PAUSE_MS,
    });
  }
  const longPauses = pauses.filter((p) => p.isLong);

  let longestRunMs = 0;
  let runStart = first?.startMs ?? 0;
  segments.forEach((seg, i) => {
    const next = segments[i + 1];
    if (!next || next.startMs - seg.endMs >= LONG_PAUSE_MS) {
      longestRunMs = Math.max(longestRunMs, seg.endMs - runStart);
      runStart = next?.startMs ?? 0;
    }
  });

  const minutes = speakingMs / 60_000;
  // Below two seconds or four words the ratio swings wildly, so no rate is reported.
  const rateIsMeaningful = speakingMs >= 2000 && wordCount >= 4;
  const responseMs = first && input.promptToRecordingMs !== undefined ? Math.max(0, input.promptToRecordingMs) + first.startMs : null;

  const fillers = countFillers(text);
  const fillerCount = fillers.reduce((s, f) => s + f.count, 0);
  const repeats = countRepeats(text);
  const sentences = splitSentences(text);

  return {
    ...(input.voiceprint?.length ? { voiceprint: input.voiceprint } : {}),
    timingSource,
    wordCount,
    durationMs: round(input.durationMs ?? last?.endMs ?? 0),
    voiceStartMs: round(first?.startMs ?? 0),
    speakingMs: round(speakingMs),
    voicedMs: round(voicedMs),
    wordsPerMinute: rateIsMeaningful ? round(wordCount / minutes) : null,
    responseMs: responseMs === null ? null : round(responseMs),
    pauses,
    longPauseCount: longPauses.length,
    longPausesPerMinute: rateIsMeaningful ? round(longPauses.length / minutes, 1) : null,
    longestPauseMs: pauses.reduce((m, p) => Math.max(m, p.durationMs), 0),
    longestRunMs: round(longestRunMs),
    continuity: rateIsMeaningful ? round(voicedMs / speakingMs, 3) : null,
    fillers,
    fillerCount,
    fillersPer100Words: wordCount ? round((fillerCount / wordCount) * 100, 1) : 0,
    repeats,
    repeatCount: repeats.reduce((s, r) => s + r.count, 0),
    overusedWords: findOverusedWords(text),
    sentenceCount: sentences.length,
    completedSentenceRatio: sentences.length ? round(sentences.filter(isCompleteSentence).length / sentences.length, 2) : null,
    averageSentenceLength: sentences.length ? round(wordCount / sentences.length, 1) : 0,
    vocabularyDiversity: (() => {
      const d = vocabularyDiversity(spoken);
      return d === null ? null : round(d, 3);
    })(),
  };
}

function mergeCounts(lists: CountedTerm[][]): CountedTerm[] {
  const map = new Map<string, number>();
  for (const list of lists) for (const { term, count } of list) map.set(term, (map.get(term) ?? 0) + count);
  return toCounts(map);
}

/** Combines the turns of one session. Rates are re-derived from totals so that short turns do not dominate. */
export function aggregateMetrics(turns: SpeechMetricsResult[], fullText: string): SpeechMetricsResult {
  const timed = turns.filter((t) => t.timingSource !== 'NONE' && t.speakingMs > 0);
  const speakingMs = timed.reduce((s, t) => s + t.speakingMs, 0);
  const voicedMs = timed.reduce((s, t) => s + t.voicedMs, 0);
  const timedWords = timed.reduce((s, t) => s + t.wordCount, 0);
  const longPauseCount = turns.reduce((s, t) => s + t.longPauseCount, 0);
  const responses = turns.map((t) => t.responseMs).filter((r): r is number => r !== null).sort((a, b) => a - b);
  const wordCount = turns.reduce((s, t) => s + t.wordCount, 0);
  const fillers = mergeCounts(turns.map((t) => t.fillers));
  const repeats = mergeCounts(turns.map((t) => t.repeats));
  const fillerCount = fillers.reduce((s, f) => s + f.count, 0);
  const sentences = splitSentences(fullText);
  const meaningful = speakingMs >= 2000 && timedWords >= 4;
  const diversity = vocabularyDiversity(tokenize(fullText).filter((w) => !ALWAYS_FILLERS.has(w)));
  const mid = Math.floor(responses.length / 2);
  const median = responses.length === 0 ? null : responses.length % 2 ? responses[mid]! : (responses[mid - 1]! + responses[mid]!) / 2;

  const voiceprint = joinVoiceprints(turns);

  return {
    ...(voiceprint.length ? { voiceprint } : {}),
    timingSource: timed.some((t) => t.timingSource === 'AUDIO') ? 'AUDIO' : timed.length ? 'TRANSCRIPT' : 'NONE',
    wordCount,
    durationMs: turns.reduce((s, t) => s + t.durationMs, 0),
    voiceStartMs: 0,
    speakingMs,
    voicedMs,
    wordsPerMinute: meaningful ? round(timedWords / (speakingMs / 60_000)) : null,
    responseMs: median === null ? null : round(median),
    pauses: turns.flatMap((t) => t.pauses),
    longPauseCount,
    longPausesPerMinute: meaningful ? round(longPauseCount / (speakingMs / 60_000), 1) : null,
    longestPauseMs: turns.reduce((m, t) => Math.max(m, t.longestPauseMs), 0),
    longestRunMs: turns.reduce((m, t) => Math.max(m, t.longestRunMs), 0),
    continuity: meaningful ? round(voicedMs / speakingMs, 3) : null,
    fillers,
    fillerCount,
    fillersPer100Words: wordCount ? round((fillerCount / wordCount) * 100, 1) : 0,
    repeats,
    repeatCount: repeats.reduce((s, r) => s + r.count, 0),
    overusedWords: findOverusedWords(fullText),
    sentenceCount: sentences.length,
    completedSentenceRatio: sentences.length ? round(sentences.filter(isCompleteSentence).length / sentences.length, 2) : null,
    averageSentenceLength: sentences.length ? round(wordCount / sentences.length, 1) : 0,
    vocabularyDiversity: diversity === null ? null : round(diversity, 3),
  };
}
