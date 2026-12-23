import type { SpeechMetricsResult } from '@speakup/shared';
import type { Db } from '../db';
import type { Prisma } from '../generated/prisma/client';
import { addDays, daysBetween, localDay } from './dates';

type Tx = Prisma.TransactionClient | Db;

const mean = (values: (number | null | undefined)[]): number | null => {
  const v = values.filter((x): x is number => typeof x === 'number');
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};
const whole = (n: number | null) => (n === null ? null : Math.round(n));

/** Rebuilds one day from its finished sessions, so deleting a session corrects the charts too. */
export async function refreshDay(db: Tx, userId: string, timezone: string, day: Date): Promise<void> {
  // A local day can start up to 14 hours before or 12 hours after the same UTC date.
  const rows = await db.speakingSession.findMany({
    where: { userId, status: 'COMPLETED', endedAt: { gte: addDays(day, -1), lt: addDays(day, 2) } },
    select: { endedAt: true, speakingMs: true, wordCount: true, evaluation: { select: { overall: true, fluency: true, feedback: true } } },
  });
  const today = rows.filter((r) => localDay(r.endedAt!, timezone).getTime() === day.getTime());
  if (!today.length) {
    await db.learningProgress.deleteMany({ where: { userId, date: day } });
    return;
  }
  const metrics = today.map((r) => (r.evaluation?.feedback as unknown as { metrics?: SpeechMetricsResult } | undefined)?.metrics);
  const data = {
    sessions: today.length,
    speakingMs: today.reduce((s, r) => s + r.speakingMs, 0),
    words: today.reduce((s, r) => s + r.wordCount, 0),
    wordsPerMinute: whole(mean(metrics.map((m) => m?.wordsPerMinute))),
    responseMs: whole(mean(metrics.map((m) => m?.responseMs))),
    longPausesPerMinute: (() => {
      const v = mean(metrics.map((m) => m?.longPausesPerMinute));
      return v === null ? null : Math.round(v * 10) / 10;
    })(),
    fluency: whole(mean(today.map((r) => r.evaluation?.fluency))),
    overall: whole(mean(today.map((r) => r.evaluation?.overall))),
  };
  await db.learningProgress.upsert({ where: { userId_date: { userId, date: day } }, create: { userId, date: day, ...data }, update: data });
}

export async function touchStreak(db: Tx, userId: string, today: Date): Promise<void> {
  const streak = await db.dailyStreak.findUnique({ where: { userId } });
  const gap = streak?.lastActiveDate ? daysBetween(streak.lastActiveDate, today) : null;
  // A recording made offline yesterday and synced today must not break or rewind the streak.
  if (gap !== null && gap <= 0) return;
  const current = gap === 1 ? streak!.current + 1 : 1;
  const longest = Math.max(streak?.longest ?? 0, current);
  await db.dailyStreak.upsert({ where: { userId }, create: { userId, current, longest, lastActiveDate: today }, update: { current, longest, lastActiveDate: today } });
}
