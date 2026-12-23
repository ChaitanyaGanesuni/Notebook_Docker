import type { SessionFeedback, SpeechMetricsResult } from '@speakup/shared';
import type { AudioStore } from '../audio/store';
import type { Db } from '../db';
import type { Prisma } from '../generated/prisma/client';

const json = (v: unknown) => v as Prisma.InputJsonValue;

export async function deleteAudio(db: Db, audio: AudioStore, userId: string, sessionId?: string): Promise<number> {
  const where = { audioFile: { not: null }, session: { userId, ...(sessionId ? { id: sessionId } : {}) } } satisfies Prisma.ConversationMessageWhereInput;
  const rows = await db.conversationMessage.findMany({ where, select: { audioFile: true } });
  await audio.remove(rows.map((r) => r.audioFile));
  await db.conversationMessage.updateMany({ where, data: { audioFile: null, audioMime: null, audioExpires: null } });
  return rows.length;
}

/** Numbers stay, words go: anything that repeats what was said is removed. */
const scrubMetrics = (m: SpeechMetricsResult): SpeechMetricsResult => ({ ...m, pauses: m.pauses.map(({ startMs, durationMs, isLong }) => ({ startMs, durationMs, isLong })), repeats: [], overusedWords: [] });

const scrubFeedback = (f: SessionFeedback): SessionFeedback => ({
  ...f,
  summary: 'You deleted the transcript of this session. The measurements and scores are still here.',
  didWell: [], toImprove: [], mistakes: [], betterExpressions: [], words: [], hesitations: [],
  nextChallenge: '',
  interview: undefined,
  metrics: scrubMetrics(f.metrics),
});

/** A conversation left by closing the app is never finished, so it is not in the history and has nothing worth keeping. */
const ABANDONED_AFTER_MS = 24 * 3_600_000;

export async function removeUnfinished(db: Db, audio: AudioStore, where: { userId: string } | { before: Date }): Promise<number> {
  const found = await db.speakingSession.findMany({
    where: { status: 'ACTIVE', ...('userId' in where ? { userId: where.userId } : { startedAt: { lt: where.before } }) },
    select: { id: true, messages: { select: { audioFile: true } } },
  });
  if (!found.length) return 0;
  await audio.remove(found.flatMap((s) => s.messages.map((m) => m.audioFile)));
  await db.speakingSession.deleteMany({ where: { id: { in: found.map((s) => s.id) } } });
  return found.length;
}
export const removeAbandoned = (db: Db, audio: AudioStore, now = Date.now()) => removeUnfinished(db, audio, { before: new Date(now - ABANDONED_AFTER_MS) });

/** Removes every word the learner said, wherever it was stored, and keeps the numbers. */
export async function deleteAllTranscripts(db: Db, audio: AudioStore, userId: string): Promise<number> {
  const unfinished = await removeUnfinished(db, audio, { userId });
  await db.pronunciationAssessment.updateMany({ where: { userId }, data: { heardText: '', words: [] } });
  // Their own practice sentences are their words too; the built-in ones are not.
  await db.pronunciationAssessment.updateMany({ where: { userId, setKey: null }, data: { targetText: '' } });
  return unfinished + (await deleteTranscripts(db, userId));
}

export async function deleteTranscripts(db: Db, userId: string, sessionId?: string): Promise<number> {
  const sessions = await db.speakingSession.findMany({ where: { userId, ...(sessionId ? { id: sessionId } : {}), status: 'COMPLETED' }, select: { id: true, metrics: { select: { id: true, detail: true } }, evaluation: { select: { id: true, feedback: true } } } });
  for (const s of sessions) {
    await db.$transaction([
      db.conversationMessage.updateMany({ where: { sessionId: s.id }, data: { text: '', words: [] } }),
      ...s.metrics.map((m) => db.speechMetrics.update({ where: { id: m.id }, data: { detail: json(scrubMetrics(m.detail as unknown as SpeechMetricsResult)) } })),
      ...(s.evaluation ? [db.sessionEvaluation.update({ where: { id: s.evaluation.id }, data: { feedback: json(scrubFeedback(s.evaluation.feedback as unknown as SessionFeedback)) } })] : []),
      db.pronunciationAssessment.deleteMany({ where: { sessionId: s.id } }),
    ]);
  }
  return sessions.length;
}

export async function exportJson(db: Db, userId: string) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    omit: { passwordHash: true },
    include: {
      profile: true, streak: true, progress: { orderBy: { date: 'asc' } }, vocabulary: { orderBy: { createdAt: 'asc' } }, assessments: { orderBy: { createdAt: 'asc' } }, attempts: { orderBy: { createdAt: 'asc' } },
      plans: { include: { lessons: { orderBy: { dayNumber: 'asc' } } } },
      sessions: { orderBy: { startedAt: 'asc' }, include: { messages: { orderBy: { seq: 'asc' }, omit: { audioFile: true } }, evaluation: true } },
    },
  });
  return { exportedAt: new Date().toISOString(), format: 'speakup-ai/1', ...user };
}

const cell = (v: unknown): string => {
  const s = v === null || v === undefined ? '' : String(v);
  // A leading = + - @ would run as a formula when the file is opened in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function exportCsv(db: Db, userId: string): Promise<string> {
  const sessions = await db.speakingSession.findMany({ where: { userId, status: 'COMPLETED' }, orderBy: { endedAt: 'asc' }, include: { evaluation: true, messages: { where: { role: 'USER' }, orderBy: { seq: 'asc' }, select: { text: true } } } });
  const header = ['date', 'type', 'title', 'difficulty', 'speaking_seconds', 'words', 'words_per_minute', 'response_seconds', 'long_pauses', 'fillers', 'overall', 'fluency', 'clarity', 'pronunciation', 'grammar', 'vocabulary', 'confidence_indicators', 'response_speed', 'sentence_construction', 'what_i_said'];
  const rows = sessions.map((s) => {
    const e = s.evaluation;
    const m = (e?.feedback as unknown as SessionFeedback | undefined)?.metrics;
    return [
      s.endedAt?.toISOString(), s.mode, s.title, s.difficulty, Math.round(s.speakingMs / 1000), s.wordCount, m?.wordsPerMinute, m?.responseMs == null ? null : (m.responseMs / 1000).toFixed(1), m?.longPauseCount, m?.fillerCount,
      e?.overall, e?.fluency, e?.clarity, e?.pronunciation, e?.grammar, e?.vocabulary, e?.confidence, e?.responseSpeed, e?.sentenceConstruction, s.messages.map((x) => x.text).join(' '),
    ];
  });
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}
