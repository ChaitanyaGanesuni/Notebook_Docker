import type { AssessedWord, Intonation } from './pronunciation';
import type { LessonContent } from './adaptive';
import type { ActivityKind } from './curriculum';
import type { SessionFeedback } from './evaluation';
import type { Difficulty, ScoreCategory, SessionMode, SpeechMetricsResult } from './types';

/** Shapes exchanged between the API and the app. */
export interface ApiErrorBody {
  error: { code: string; message: string };
}

export type ProviderKindKey = 'llm' | 'stt' | 'tts' | 'pronunciation';

export interface ProviderDto {
  id: string;
  label: string;
  model: string;
  runsOn: 'THIS_SERVER' | 'THIRD_PARTY';
}

export interface StatusDto {
  version: string;
  authMode: 'personal' | 'accounts';
  needsAccessCode: boolean;
}

export interface ProfileDto {
  displayName: string;
  occupation: string;
  techStack: string[];
  goals: string[];
  challenges: string[];
  difficulty: Difficulty;
  autoDifficulty: boolean;
  dailyMinutes: number;
  responseLevel: number;
  timezone: string;
  consentAt: string | null;
  storeAudio: boolean;
  audioRetentionDays: number;
}

export interface MeDto {
  id: string;
  email: string | null;
  isPersonal: boolean;
  profile: ProfileDto;
}

export interface AuthDto {
  token: string;
  me: MeDto;
}

export interface MessageDto {
  id: string;
  seq: number;
  role: 'USER' | 'ASSISTANT';
  text: string;
  source: string;
  hasAudio: boolean;
  createdAt: string;
  metrics: SpeechMetricsResult | null;
}

export interface SessionDto {
  id: string;
  mode: SessionMode;
  subjectKey: string;
  title: string;
  prompt: string | null;
  difficulty: Difficulty;
  targetSeconds: number | null;
  responseLimitMs: number | null;
  status: 'ACTIVE' | 'COMPLETED';
  lessonDay: number | null;
  startedAt: string;
  endedAt: string | null;
  speakingMs: number;
  wordCount: number;
  overall: number | null;
  /** The shape of the learner's voice over the session, 0..100. Empty when nothing was recorded. */
  voiceprint: number[];
}

export interface SessionDetailDto extends SessionDto {
  messages: MessageDto[];
  feedback: SessionFeedback | null;
}

export interface CreateSessionBody {
  mode: SessionMode;
  subjectKey: string;
  clientId?: string;
  prompt?: string;
  targetSeconds?: number;
  difficulty?: Difficulty;
  lessonDay?: number;
  activity?: ActivityKind;
}

/** One JSON object per line while a turn or an evaluation is being processed. */
export type StreamEvent =
  | { type: 'ping' }
  | { type: 'transcript'; message: MessageDto }
  | { type: 'delta'; text: string }
  | { type: 'reply'; message: MessageDto }
  | { type: 'stage'; stage: 'MEASURING' | 'EVALUATING' | 'SAVING' }
  | { type: 'finished'; result: FinishDto }
  | { type: 'error'; code: string; message: string };

export interface FinishDto {
  /** True when nothing was said, so there was nothing to keep. */
  discarded: boolean;
  session: SessionDetailDto | null;
  /** Things the app adjusted because of this session. */
  changes: string[];
  lesson: { day: number; completed: boolean; score: number | null } | null;
}

export interface DayPointDto {
  date: string;
  sessions: number;
  speakingMinutes: number;
  wordsPerMinute: number | null;
  responseMs: number | null;
  longPausesPerMinute: number | null;
  fluency: number | null;
  overall: number | null;
}

export interface CategoryAverageDto {
  category: ScoreCategory;
  label: string;
  value: number;
}

export interface DashboardDto {
  displayName: string;
  plan: { day: number; totalDays: number; title: string; weekTitle: string; completedDays: number; finished: boolean };
  streak: { current: number; longest: number; activeToday: boolean };
  today: { speakingMinutes: number; goalMinutes: number };
  totals: { speakingMinutes: number; words: number; sessions: number; exercises: number };
  /** Averages over the last seven days with practice in them. */
  recent: { wordsPerMinute: number | null; responseMs: number | null; longPausesPerMinute: number | null; fluency: number | null };
  /** Last sessions against first sessions; null until there are enough to compare. */
  improvement: { fluency: number | null; responseMs: number | null; wordsPerMinute: number | null; basis: string } | null;
  series: DayPointDto[];
  strengths: CategoryAverageDto[];
  improvements: CategoryAverageDto[];
  nextTarget: string | null;
  recentSessions: SessionDto[];
}

export interface PlanDayDto {
  day: number;
  week: number;
  title: string;
  status: 'LOCKED' | 'OPEN' | 'IN_PROGRESS' | 'COMPLETED';
  score: number | null;
}

export interface PlanDto {
  id: string;
  currentDay: number;
  startedAt: string;
  finished: boolean;
  days: PlanDayDto[];
}

export interface LessonDto {
  day: number;
  week: number;
  weekTitle: string;
  status: 'IN_PROGRESS' | 'COMPLETED';
  content: LessonContent;
  done: Record<ActivityKind, boolean>;
  /** Latest finished session per activity, for reopening its feedback. */
  sessionIds: Partial<Record<ActivityKind, string>>;
  pronunciationCount: number;
  score: number | null;
  improvementTarget: { category: ScoreCategory | null; text: string } | null;
  /** Yesterday's target, shown at the start of today. */
  carriedTarget: string | null;
}

/** Items to practise before the pronunciation activity counts as done. */
export const PRONUNCIATION_ITEMS_REQUIRED = 3;

export interface PronunciationDto {
  id: string;
  targetText: string;
  heardText: string;
  provider: string;
  validated: boolean;
  accuracy: number | null;
  recognised: number;
  words: AssessedWord[];
  intonation: { ending: 'RISING' | 'FALLING' | 'FLAT' | 'UNCLEAR'; change: number | null; expected: Intonation | null; contour: (number | null)[]; hopMs: number } | null;
}

export interface VocabularyDto {
  id: string;
  term: string;
  meaning: string;
  example: string;
  status: 'NEW' | 'LEARNING' | 'KNOWN';
  timesUsed: number;
  createdAt: string;
}

export interface PromptSetDto {
  prompts: string[];
  source: 'AI' | 'BUILT_IN';
}

export interface ProviderSettingsDto {
  available: Record<ProviderKindKey, ProviderDto[]>;
  selected: Record<ProviderKindKey, { provider: string; model: string | null } | null>;
}
