import { responseWindow, type MeDto, type MessageDto, type SessionDetailDto, type SessionDto, type SessionFeedback, type SpeechMetricsResult, type VocabularyDto } from '@speakup/shared';
import type { Learner } from '../auth/tokens';
import type { Prisma, VocabularyItem } from '../generated/prisma/client';

export const sessionInclude = { evaluation: true, lesson: { select: { dayNumber: true } } } satisfies Prisma.SpeakingSessionInclude;
export const detailInclude = { ...sessionInclude, messages: { orderBy: { seq: 'asc' }, include: { metrics: true } } } satisfies Prisma.SpeakingSessionInclude;

export type SessionRow = Prisma.SpeakingSessionGetPayload<{ include: typeof sessionInclude }>;
export type SessionDetailRow = Prisma.SpeakingSessionGetPayload<{ include: typeof detailInclude }>;
export type MessageRow = SessionDetailRow['messages'][number];

export const toMessage = (m: MessageRow): MessageDto => ({
  id: m.id,
  seq: m.seq,
  role: m.role,
  text: m.text,
  source: m.source,
  hasAudio: m.audioFile !== null,
  createdAt: m.createdAt.toISOString(),
  metrics: (m.metrics?.detail as SpeechMetricsResult | undefined) ?? null,
});

export const toSession = (s: SessionRow): SessionDto => ({
  id: s.id,
  mode: s.mode,
  subjectKey: s.subjectKey,
  title: s.title,
  prompt: s.prompt,
  difficulty: s.difficulty,
  targetSeconds: s.targetSeconds,
  responseLimitMs: s.responseLevel === null ? null : responseWindow(s.responseLevel),
  status: s.status,
  lessonDay: s.lesson?.dayNumber ?? null,
  startedAt: s.startedAt.toISOString(),
  endedAt: s.endedAt?.toISOString() ?? null,
  speakingMs: s.speakingMs,
  wordCount: s.wordCount,
  overall: s.evaluation?.overall ?? null,
  voiceprint: (s.evaluation?.feedback as unknown as SessionFeedback | undefined)?.metrics.voiceprint ?? [],
});

export const toSessionDetail = (s: SessionDetailRow): SessionDetailDto => ({
  ...toSession(s),
  messages: s.messages.map(toMessage),
  feedback: (s.evaluation?.feedback as unknown as SessionFeedback | undefined) ?? null,
});

export const toMe = (u: Learner): MeDto => ({
  id: u.id,
  email: u.email,
  isPersonal: u.isPersonal,
  profile: {
    displayName: u.displayName,
    occupation: u.profile.occupation,
    techStack: u.profile.techStack,
    goals: u.profile.goals,
    challenges: u.profile.challenges,
    difficulty: u.profile.difficulty,
    autoDifficulty: u.profile.autoDifficulty,
    dailyMinutes: u.profile.dailyMinutes,
    responseLevel: u.profile.responseLevel,
    timezone: u.profile.timezone,
    consentAt: u.profile.consentAt?.toISOString() ?? null,
    storeAudio: u.profile.storeAudio,
    audioRetentionDays: u.profile.audioRetentionDays,
  },
});

export const toVocabulary = (v: VocabularyItem): VocabularyDto => ({ id: v.id, term: v.term, meaning: v.meaning, example: v.example, status: v.status, timesUsed: v.timesUsed, createdAt: v.createdAt.toISOString() });
