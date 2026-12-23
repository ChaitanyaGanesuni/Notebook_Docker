import { averageScores, findPronunciationSet, setForWords, type AssessedWord, type LearnerState, type ScoreCard, type SessionFeedback } from '@speakup/shared';
import type { Learner } from '../auth/tokens';
import type { Db } from '../db';
import type { Preference } from '../providers/registry';
import type { ProviderKind } from '../providers/types';
import type { LearnerContext } from '../coaching/prompts';

/** Score cards of recent finished sessions, newest first. */
export async function recentCards(db: Db, userId: string, take = 8): Promise<ScoreCard[]> {
  const rows = await db.sessionEvaluation.findMany({ where: { session: { userId } }, orderBy: { createdAt: 'desc' }, take, select: { feedback: true } });
  return rows.map((r) => (r.feedback as unknown as SessionFeedback).scores);
}

/** Words that were unclear in recent pronunciation practice, most frequent first. */
export async function troubleWords(db: Db, userId: string): Promise<string[]> {
  const rows = await db.pronunciationAssessment.findMany({ where: { userId, sessionId: null }, orderBy: { createdAt: 'desc' }, take: 40, select: { words: true } });
  const counts = new Map<string, number>();
  for (const r of rows)
    for (const w of r.words as unknown as AssessedWord[]) if (w.verdict === 'DIFFERENT' || w.verdict === 'MISSING') counts.set(w.word, (counts.get(w.word) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w).slice(0, 12);
}

export async function learnerState(db: Db, user: Learner): Promise<LearnerState> {
  const [cards, longest, words] = await Promise.all([
    recentCards(db, user.id),
    db.speakingSession.aggregate({ where: { userId: user.id, status: 'COMPLETED', mode: { in: ['SPEECH', 'THINK'] } }, _max: { speakingMs: true } }),
    troubleWords(db, user.id),
  ]);
  const weak = words.length ? setForWords(words) : undefined;
  return {
    difficulty: user.profile.difficulty,
    responseLevel: user.profile.responseLevel,
    averages: averageScores(cards),
    longestSpeechSec: (longest._max.speakingMs ?? 0) / 1000,
    weakPronunciationSet: weak && findPronunciationSet(weak.key)?.key,
  };
}

export async function learnerContext(db: Db, user: Learner): Promise<Omit<LearnerContext, 'difficulty'>> {
  const [lesson, vocab] = await Promise.all([
    db.dailyLesson.findFirst({ where: { plan: { userId: user.id }, status: 'COMPLETED' }, orderBy: { completedAt: 'desc' }, select: { improvementTarget: true } }),
    db.vocabularyItem.findMany({ where: { userId: user.id, status: { not: 'KNOWN' } }, orderBy: [{ timesUsed: 'asc' }, { createdAt: 'desc' }], take: 5, select: { term: true } }),
  ]);
  return {
    name: user.displayName,
    occupation: user.profile.occupation,
    techStack: user.profile.techStack,
    focus: (lesson?.improvementTarget as { text?: string } | null)?.text,
    recentVocabulary: vocab.map((v) => v.term),
  };
}

export async function preferenceFor(db: Db, userId: string, kind: ProviderKind): Promise<Preference | null> {
  return db.aIProviderConfiguration.findUnique({ where: { userId_kind: { userId, kind } }, select: { provider: true, model: true } });
}
