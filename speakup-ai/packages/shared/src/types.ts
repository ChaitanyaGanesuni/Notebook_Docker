export type Difficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
export const DIFFICULTIES: readonly Difficulty[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];

/** CONVERSATION, WORKPLACE and INTERVIEW are two-way; THINK and SPEECH are the learner speaking alone. */
export type SessionMode = 'CONVERSATION' | 'WORKPLACE' | 'INTERVIEW' | 'THINK' | 'SPEECH';
export const SESSION_MODES: readonly SessionMode[] = ['CONVERSATION', 'WORKPLACE', 'INTERVIEW', 'THINK', 'SPEECH'];
export const isDialogue = (mode: SessionMode): boolean =>
  mode === 'CONVERSATION' || mode === 'WORKPLACE' || mode === 'INTERVIEW';

/** A word as returned by speech-to-text. Times are milliseconds from the start of the recording. */
export interface TimedWord {
  text: string;
  startMs: number;
  endMs: number;
  /** 0..1 when the provider reports it. */
  confidence?: number;
}

/** A stretch of detected voice in the recording, from the audio signal itself. */
export interface SpeechSegment {
  startMs: number;
  endMs: number;
}

/**
 * Where the timing numbers come from.
 * AUDIO: voice activity measured on the recording. TRANSCRIPT: word timestamps only. NONE: typed or untimed text.
 */
export type TimingSource = 'AUDIO' | 'TRANSCRIPT' | 'NONE';

export interface Pause {
  startMs: number;
  durationMs: number;
  /** Word spoken just before and just after the pause, when word timing is available. */
  after?: string;
  before?: string;
  isLong: boolean;
}

export interface CountedTerm {
  term: string;
  count: number;
}

export interface SpeechMetricsResult {
  timingSource: TimingSource;
  wordCount: number;
  /** Length of the recording. */
  durationMs: number;
  /** Where the first voice begins in the recording. 0 for a whole session, which is several recordings. */
  voiceStartMs: number;
  /** First to last voice, pauses included. This is the denominator for wordsPerMinute. */
  speakingMs: number;
  /** Voice only, pauses excluded. */
  voicedMs: number;
  wordsPerMinute: number | null;
  /** Time from the end of the prompt to the first sound of the answer. */
  responseMs: number | null;
  pauses: Pause[];
  longPauseCount: number;
  longPausesPerMinute: number | null;
  longestPauseMs: number;
  /** Longest stretch of speech without a long pause. */
  longestRunMs: number;
  /** Share of speaking time that is voice, 0..1. */
  continuity: number | null;
  fillers: CountedTerm[];
  fillerCount: number;
  fillersPer100Words: number;
  repeats: CountedTerm[];
  repeatCount: number;
  overusedWords: CountedTerm[];
  sentenceCount: number;
  completedSentenceRatio: number | null;
  averageSentenceLength: number;
  /** Loudness over the recording, 0..100, relative to its loudest moments. Missing without a recording. */
  voiceprint?: number[];
  /** Moving-average type/token ratio, 0..1. Null when there is too little speech for it to mean anything. */
  vocabularyDiversity: number | null;
}

export type ScoreCategory =
  | 'fluency'
  | 'clarity'
  | 'pronunciation'
  | 'grammar'
  | 'vocabulary'
  | 'confidence'
  | 'responseSpeed'
  | 'sentenceConstruction';

export const SCORE_CATEGORIES: readonly ScoreCategory[] = [
  'fluency', 'clarity', 'pronunciation', 'grammar', 'vocabulary', 'confidence', 'responseSpeed', 'sentenceConstruction',
];

export const SCORE_LABELS: Record<ScoreCategory, string> = {
  fluency: 'Fluency',
  clarity: 'Clarity',
  pronunciation: 'Pronunciation',
  grammar: 'Grammar',
  vocabulary: 'Vocabulary',
  confidence: 'Confidence indicators',
  responseSpeed: 'Response speed',
  sentenceConstruction: 'Sentence construction',
};

/**
 * MEASURED: computed from the recording. ASSESSED: a dedicated pronunciation service.
 * AI_ESTIMATE: judged by the language model from the transcript. ESTIMATED: indirect proxy, treat as a hint.
 */
export type ScoreBasis = 'MEASURED' | 'ASSESSED' | 'AI_ESTIMATE' | 'ESTIMATED';

export const BASIS_LABELS: Record<ScoreBasis, string> = {
  MEASURED: 'Measured from your recording',
  ASSESSED: 'Pronunciation service result',
  AI_ESTIMATE: 'AI estimate from your transcript',
  ESTIMATED: 'Rough estimate',
};

export interface CategoryScore {
  value: number | null;
  basis: ScoreBasis | null;
  /** Shown when value is null. */
  reason?: string;
}

export type ScoreCard = Record<ScoreCategory, CategoryScore>;
