import { averageScores, CURRICULUM, SCORE_LABELS, TOTAL_DAYS, WEEKS, rankCategories, type DashboardDto, type SessionFeedback } from '@speakup/shared';
import type { Learner } from '../auth/tokens';
import type { Db } from '../db';
import { addDays, daysBetween, isoDay, localDay } from './dates';
import { sessionInclude, toSession } from './mappers';
import { currentPlan } from './plan';

const mean = (v: (number | null)[]): number | null => {
  const n = v.filter((x): x is number => x !== null);
  return n.length ? n.reduce((s, x) => s + x, 0) / n.length : null;
};
const whole = (n: number | null) => (n === null ? null : Math.round(n));
const tenth = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

export async function dashboard(db: Db, user: Learner, days: number): Promise<DashboardDto> {
  const today = localDay(new Date(), user.profile.timezone);
  const from = addDays(today, 1 - days);
  const plan = await currentPlan(db, user.id);
  const [progress, streak, totals, exercises, completedDays, lastLesson, recentSessions, evaluations, firstEvaluations] = await Promise.all([
    db.learningProgress.findMany({ where: { userId: user.id, date: { gte: addDays(today, -29) } }, orderBy: { date: 'asc' } }),
    db.dailyStreak.findUnique({ where: { userId: user.id } }),
    db.speakingSession.aggregate({ where: { userId: user.id, status: 'COMPLETED' }, _sum: { speakingMs: true, wordCount: true }, _count: true }),
    db.pronunciationAssessment.count({ where: { userId: user.id, sessionId: null } }),
    db.dailyLesson.count({ where: { planId: plan.id, status: 'COMPLETED' } }),
    db.dailyLesson.findFirst({ where: { planId: plan.id, status: 'COMPLETED' }, orderBy: { dayNumber: 'desc' }, select: { improvementTarget: true } }),
    db.speakingSession.findMany({ where: { userId: user.id, status: 'COMPLETED' }, orderBy: { endedAt: 'desc' }, take: 5, include: sessionInclude }),
    db.sessionEvaluation.findMany({ where: { session: { userId: user.id }, overall: { not: null } }, orderBy: { session: { endedAt: 'desc' } }, take: 8, select: { fluency: true, feedback: true } }),
    db.sessionEvaluation.findMany({ where: { session: { userId: user.id }, overall: { not: null } }, orderBy: { session: { endedAt: 'asc' } }, take: 20, select: { fluency: true, feedback: true } }),
  ]);

  const byDay = new Map(progress.map((p) => [isoDay(p.date), p]));
  const active = progress.slice(-7);
  const todays = byDay.get(isoDay(today));
  const gap = streak?.lastActiveDate ? daysBetween(streak.lastActiveDate, today) : null;
  const day = CURRICULUM[plan.currentDay - 1]!;

  const averages = averageScores(evaluations.map((e) => (e.feedback as unknown as SessionFeedback).scores));
  const ranked = rankCategories(averages).map((category) => ({ category, label: SCORE_LABELS[category], value: averages[category]! }));
  // Lowest first; with few categories the two lists must not overlap.
  const half = Math.min(3, Math.floor(ranked.length / 2));

  return {
    displayName: user.displayName,
    plan: { day: plan.currentDay, totalDays: TOTAL_DAYS, title: day.title, weekTitle: WEEKS[day.week - 1]!.title, completedDays, finished: plan.status === 'COMPLETED' },
    // A streak is still alive until a whole day has been missed.
    streak: { current: gap !== null && gap <= 1 ? streak!.current : 0, longest: streak?.longest ?? 0, activeToday: gap === 0 },
    today: { speakingMinutes: tenth((todays?.speakingMs ?? 0) / 60_000)!, goalMinutes: Math.max(5, Math.round(user.profile.dailyMinutes / 2)) },
    totals: { speakingMinutes: tenth((totals._sum.speakingMs ?? 0) / 60_000)!, words: totals._sum.wordCount ?? 0, sessions: totals._count, exercises: totals._count + exercises },
    recent: {
      wordsPerMinute: whole(mean(active.map((p) => p.wordsPerMinute))),
      responseMs: whole(mean(active.map((p) => p.responseMs))),
      longPausesPerMinute: tenth(mean(active.map((p) => p.longPausesPerMinute))),
      fluency: whole(mean(active.map((p) => p.fluency))),
    },
    improvement: improvement(firstEvaluations, evaluations, totals._count),
    series: Array.from({ length: days }, (_, i) => {
      const date = isoDay(addDays(from, i));
      const p = byDay.get(date);
      return { date, sessions: p?.sessions ?? 0, speakingMinutes: tenth((p?.speakingMs ?? 0) / 60_000)!, wordsPerMinute: p?.wordsPerMinute ?? null, responseMs: p?.responseMs ?? null, longPausesPerMinute: p?.longPausesPerMinute ?? null, fluency: p?.fluency ?? null, overall: p?.overall ?? null };
    }),
    strengths: ranked.slice(ranked.length - half).reverse(),
    improvements: ranked.slice(0, half),
    nextTarget: (lastLesson?.improvementTarget as { text?: string } | null)?.text ?? null,
    recentSessions: recentSessions.map(toSession),
  };
}

type Row = { fluency: number | null; feedback: unknown };

/** First three scored sessions against the latest three, once there are six so that none is counted twice. */
function improvement(oldest: Row[], newest: Row[], count: number): DashboardDto['improvement'] {
  if (count < 6 || oldest.length < 6) return null;
  const a = oldest.slice(0, 3);
  const b = newest.slice(0, 3);
  const metric = (rows: Row[], key: 'responseMs' | 'wordsPerMinute') => mean(rows.map((r) => (r.feedback as SessionFeedback).metrics[key]));
  const diff = (x: number | null, y: number | null) => (x === null || y === null ? null : Math.round(y - x));
  return {
    fluency: diff(mean(a.map((r) => r.fluency)), mean(b.map((r) => r.fluency))),
    responseMs: diff(metric(a, 'responseMs'), metric(b, 'responseMs')),
    wordsPerMinute: diff(metric(a, 'wordsPerMinute'), metric(b, 'wordsPerMinute')),
    basis: 'Your latest 3 sessions compared with your first 3',
  };
}
