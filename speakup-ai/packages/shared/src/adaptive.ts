import { findPronunciationSet } from './pronunciation';
import { CURRICULUM, type LessonActivity } from './curriculum';
import { findSoloExercise, subjectTitle } from './catalog';
import type { Difficulty, ScoreCard, ScoreCategory } from './types';
import { DIFFICULTIES, SCORE_CATEGORIES } from './types';

/** Time allowed before you must start speaking. Begins comfortable and tightens as you succeed. */
export const RESPONSE_WINDOWS_MS = [10_000, 8_000, 6_000, 5_000, 4_000, 3_000, 2_000] as const;
export const MAX_RESPONSE_LEVEL = RESPONSE_WINDOWS_MS.length - 1;

export const responseWindow = (level: number): number => RESPONSE_WINDOWS_MS[Math.max(0, Math.min(MAX_RESPONSE_LEVEL, level))]!;

/**
 * Tightens after three starts in a row inside the window, relaxes after two misses in a row.
 * `recent` holds attempts made at the current level, newest first.
 */
export function nextResponseLevel(level: number, recent: readonly boolean[]): number {
  if (recent.length >= 3 && recent.slice(0, 3).every(Boolean)) return Math.min(MAX_RESPONSE_LEVEL, level + 1);
  if (recent.length >= 2 && recent.slice(0, 2).every((ok) => !ok)) return Math.max(0, level - 1);
  return level;
}

/** Moves difficulty one step when the last three scored sessions agree. Newest first. */
export function nextDifficulty(current: Difficulty, recentOverall: readonly number[]): Difficulty {
  const last = recentOverall.slice(0, 3);
  if (last.length < 3) return current;
  const i = DIFFICULTIES.indexOf(current);
  if (last.every((s) => s >= 80)) return DIFFICULTIES[Math.min(i + 1, 2)]!;
  if (last.every((s) => s < 45)) return DIFFICULTIES[Math.max(i - 1, 0)]!;
  return current;
}

export function averageScores(cards: readonly ScoreCard[]): Partial<Record<ScoreCategory, number>> {
  const out: Partial<Record<ScoreCategory, number>> = {};
  for (const c of SCORE_CATEGORIES) {
    const values = cards.map((card) => card[c].value).filter((v): v is number => v !== null);
    if (values.length) out[c] = Math.round(values.reduce((s, v) => s + v, 0) / values.length);
  }
  return out;
}

export function rankCategories(avg: Partial<Record<ScoreCategory, number>>): ScoreCategory[] {
  return SCORE_CATEGORIES.filter((c) => avg[c] !== undefined).sort((a, b) => avg[a]! - avg[b]!);
}

export const IMPROVEMENT_TARGETS: Record<ScoreCategory, { target: string; drill: string }> = {
  fluency: { target: 'Finish each idea before you stop. Aim for fewer than two long pauses a minute.', drill: 'think-aloud' },
  responseSpeed: { target: 'Start with "Well," or "I think" within three seconds of every question.', drill: 'unexpected-question' },
  confidence: { target: 'Give answers of at least three sentences, even to small questions.', drill: 'instant-opinion' },
  clarity: { target: 'Say your main point in the first sentence, then explain it.', drill: 'instant-opinion' },
  grammar: { target: 'Use one correct past-tense sentence for every story you tell. Finish it before moving on.', drill: 'memory' },
  vocabulary: { target: 'Avoid "good", "nice" and "thing" for a whole conversation.', drill: 'describe-object' },
  sentenceConstruction: { target: 'Use short complete sentences. One idea, then stop.', drill: 'finish-sentence' },
  pronunciation: { target: 'Finish the last sound of every word, especially -ed and -s.', drill: 'describe-scene' },
};

export interface LearnerState {
  difficulty: Difficulty;
  responseLevel: number;
  /** Averages over recent sessions; empty for a new learner. */
  averages: Partial<Record<ScoreCategory, number>>;
  /** Longest solo speech so far, in seconds of actual speaking. */
  longestSpeechSec: number;
  /** Pronunciation set with the most recent trouble, if any. */
  weakPronunciationSet?: string;
}

export interface LessonContent {
  title: string;
  coaching: string;
  difficulty: Difficulty;
  responseWindowMs: number;
  activities: LessonActivity[];
  /** Why this lesson differs from the standard plan. Empty when nothing was changed. */
  adaptations: string[];
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

/** Turns the standard day into today's lesson for this learner. */
export function buildLesson(dayNumber: number, state: LearnerState): LessonContent {
  const base = CURRICULUM[dayNumber - 1];
  if (!base) throw new RangeError(`Day ${dayNumber} is outside the 30-day plan`);
  const adaptations: string[] = [];

  let warmupKey = base.warmup.exercise;
  let warmupPrompt = base.warmup.prompt;
  const ranked = rankCategories(state.averages);
  const weakest = ranked[0];
  if (weakest && state.averages[weakest]! < 60) {
    const drill = IMPROVEMENT_TARGETS[weakest].drill;
    if (drill !== warmupKey) {
      warmupKey = drill;
      warmupPrompt = undefined;
      adaptations.push(`Warm-up changed to "${findSoloExercise(drill)!.title}" because ${weakest === 'responseSpeed' ? 'response speed' : weakest === 'sentenceConstruction' ? 'sentence construction' : weakest} is your lowest area.`);
    }
  }
  const warmup = findSoloExercise(warmupKey)!;

  // Stretch, but not into failure: at most double the longest speech so far, and never under a minute.
  let seconds = base.challenge.seconds;
  if (state.longestSpeechSec > 0 && dayNumber > 1) {
    const reachable = Math.max(60, roundTo(state.longestSpeechSec * 2, 30));
    if (seconds > reachable) {
      adaptations.push(`Challenge shortened to ${formatDuration(reachable)}: your longest speech so far is ${formatDuration(Math.round(state.longestSpeechSec))}.`);
      seconds = reachable;
    }
  }

  let setKey = base.pronunciation;
  if (state.weakPronunciationSet && state.weakPronunciationSet !== setKey && dayNumber % 2 === 0) {
    const set = findPronunciationSet(state.weakPronunciationSet);
    if (set) {
      setKey = set.key;
      adaptations.push(`Pronunciation set to "${set.label}" because these words were unclear recently.`);
    }
  }
  const set = findPronunciationSet(setKey)!;

  return {
    title: base.title,
    coaching: base.coaching,
    difficulty: state.difficulty,
    responseWindowMs: responseWindow(state.responseLevel),
    adaptations,
    activities: [
      { id: 'WARMUP', kind: 'WARMUP', title: warmup.title, detail: warmup.blurb, minutes: 2, mode: 'THINK', subjectKey: warmupKey, prompt: warmupPrompt, seconds: base.warmup.seconds ?? warmup.seconds },
      { id: 'CHALLENGE', kind: 'CHALLENGE', title: base.challenge.prompt, detail: `Speak for ${formatDuration(seconds)}`, minutes: Math.max(2, Math.ceil(seconds / 60) + 1), mode: base.challenge.mode, subjectKey: base.challenge.exercise, prompt: base.challenge.prompt, seconds },
      { id: 'CONVERSATION', kind: 'CONVERSATION', title: subjectTitle(base.conversation.mode, base.conversation.key), detail: base.conversation.mode === 'INTERVIEW' ? 'Mock interview' : base.conversation.mode === 'WORKPLACE' ? 'Workplace role-play' : 'Conversation with your AI partner', minutes: base.conversation.minutes, mode: base.conversation.mode, subjectKey: base.conversation.key },
      { id: 'PRONUNCIATION', kind: 'PRONUNCIATION', title: set.label, detail: 'Listen, record, compare', minutes: 4, subjectKey: setKey },
    ],
  };
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s} seconds`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m} minute${m === 1 ? '' : 's'}${rest ? ` ${rest} seconds` : ''}`;
}

export const formatClock = (totalSeconds: number): string => {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
