import {
  buildLesson, CURRICULUM, IMPROVEMENT_TARGETS, PRONUNCIATION_ITEMS_REQUIRED, rankCategories, averageScores, TOTAL_DAYS, WEEKS,
  type ActivityKind, type LessonContent, type LessonDto, type PlanDto, type ScoreCategory, type SessionFeedback,
} from '@speakup/shared';
import type { Learner } from '../auth/tokens';
import type { Db } from '../db';
import { AppError, notFound } from '../errors';
import type { DailyLesson, Prisma, TrainingPlan } from '../generated/prisma/client';
import { learnerState } from './learner';

const asJson = (v: unknown) => v as Prisma.InputJsonValue;

/** The plan in use: the active one, or the finished one until a new plan is started. */
export async function currentPlan(db: Db, userId: string): Promise<TrainingPlan> {
  const plan = await db.trainingPlan.findFirst({ where: { userId, status: { not: 'ARCHIVED' } }, orderBy: { startedAt: 'desc' } });
  return plan ?? db.trainingPlan.create({ data: { userId } });
}

export async function restartPlan(db: Db, userId: string): Promise<TrainingPlan> {
  return db.$transaction(async (tx) => {
    await tx.trainingPlan.updateMany({ where: { userId, status: { not: 'ARCHIVED' } }, data: { status: 'ARCHIVED' } });
    return tx.trainingPlan.create({ data: { userId } });
  });
}

export async function planOverview(db: Db, userId: string): Promise<PlanDto> {
  const plan = await currentPlan(db, userId);
  const lessons = new Map((await db.dailyLesson.findMany({ where: { planId: plan.id } })).map((l) => [l.dayNumber, l]));
  return {
    id: plan.id,
    currentDay: plan.currentDay,
    startedAt: plan.startedAt.toISOString(),
    finished: plan.status === 'COMPLETED',
    days: CURRICULUM.map((d) => {
      const l = lessons.get(d.day);
      return { day: d.day, week: d.week, title: d.title, status: l?.status ?? (d.day <= plan.currentDay ? 'OPEN' : 'LOCKED'), score: l?.score ?? null };
    }),
  };
}

/** Opens a day. The lesson is built from the learner's state once and then frozen, so it does not shift while they work on it. */
export async function openLesson(db: Db, user: Learner, day: number): Promise<DailyLesson> {
  if (!Number.isInteger(day) || day < 1 || day > TOTAL_DAYS) throw notFound('That day');
  const plan = await currentPlan(db, user.id);
  if (day > plan.currentDay) throw new AppError(409, 'CONFLICT', `Finish day ${plan.currentDay} first.`);
  const where = { planId_dayNumber: { planId: plan.id, dayNumber: day } };
  const existing = await db.dailyLesson.findUnique({ where });
  if (existing) return existing;
  const content = buildLesson(day, await learnerState(db, user));
  return db.dailyLesson.upsert({ where, create: { planId: plan.id, dayNumber: day, content: asJson(content) }, update: {} });
}

async function lessonProgress(db: Db, lessonId: string) {
  const [attempts, pronunciationCount] = await Promise.all([
    db.exerciseAttempt.findMany({ where: { lessonId, sessionId: { not: null } }, orderBy: { createdAt: 'desc' }, select: { activity: true, sessionId: true, session: { select: { evaluation: { select: { overall: true, feedback: true } } } } } }),
    db.pronunciationAssessment.count({ where: { lessonId, sessionId: null } }),
  ]);
  const has = (k: ActivityKind) => attempts.some((a) => a.activity === k);
  const done: Record<ActivityKind, boolean> = { WARMUP: has('WARMUP'), CHALLENGE: has('CHALLENGE'), CONVERSATION: has('CONVERSATION'), PRONUNCIATION: pronunciationCount >= PRONUNCIATION_ITEMS_REQUIRED };
  return { attempts, pronunciationCount, done };
}

export async function lessonDto(db: Db, lesson: DailyLesson): Promise<LessonDto> {
  const { attempts, pronunciationCount, done } = await lessonProgress(db, lesson.id);
  const previous = lesson.dayNumber > 1 ? await db.dailyLesson.findUnique({ where: { planId_dayNumber: { planId: lesson.planId, dayNumber: lesson.dayNumber - 1 } }, select: { improvementTarget: true } }) : null;
  const sessionIds: LessonDto['sessionIds'] = {};
  for (const a of attempts) if (a.activity && a.sessionId) sessionIds[a.activity as ActivityKind] ??= a.sessionId;
  const week = CURRICULUM[lesson.dayNumber - 1]!.week;
  return {
    day: lesson.dayNumber,
    week,
    weekTitle: WEEKS[week - 1]!.title,
    status: lesson.status,
    content: lesson.content as unknown as LessonContent,
    done,
    sessionIds,
    pronunciationCount,
    score: lesson.score,
    improvementTarget: lesson.improvementTarget as LessonDto['improvementTarget'],
    carriedTarget: (previous?.improvementTarget as { text?: string } | null)?.text ?? null,
  };
}

/** Marks the day complete once all four activities are done, sets the score and tomorrow's target, and unlocks the next day. */
export async function settleLesson(db: Db, lessonId: string): Promise<{ day: number; completed: boolean; score: number | null }> {
  const lesson = await db.dailyLesson.findUniqueOrThrow({ where: { id: lessonId }, include: { plan: true } });
  const { attempts, done } = await lessonProgress(db, lessonId);
  const finished = Object.values(done).every(Boolean);
  if (!finished) return { day: lesson.dayNumber, completed: false, score: null };

  // The latest try of each activity counts, so repeating one can only replace its own result.
  const latest = new Map<string, (typeof attempts)[number]>();
  for (const a of attempts) if (a.activity && !latest.has(a.activity)) latest.set(a.activity, a);
  const evaluations = [...latest.values()].flatMap((a) => (a.session?.evaluation ? [a.session.evaluation] : []));
  const overall = evaluations.map((e) => e.overall).filter((v): v is number => v !== null);
  const score = overall.length ? Math.round(overall.reduce((s, v) => s + v, 0) / overall.length) : null;
  const weakest: ScoreCategory | undefined = rankCategories(averageScores(evaluations.map((e) => (e.feedback as unknown as SessionFeedback).scores)))[0];
  const target = { category: weakest ?? null, text: weakest ? IMPROVEMENT_TARGETS[weakest].target : 'Give longer answers: three full sentences for every question.' };

  await db.$transaction(async (tx) => {
    await tx.dailyLesson.update({ where: { id: lessonId }, data: { status: 'COMPLETED', score, improvementTarget: asJson(target), completedAt: lesson.completedAt ?? new Date() } });
    if (lesson.plan.status === 'ACTIVE' && lesson.plan.currentDay === lesson.dayNumber) {
      await tx.trainingPlan.update({
        where: { id: lesson.planId },
        data: lesson.dayNumber >= TOTAL_DAYS ? { status: 'COMPLETED', completedAt: new Date() } : { currentDay: lesson.dayNumber + 1 },
      });
    }
  });
  return { day: lesson.dayNumber, completed: true, score };
}
