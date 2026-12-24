import {
  aggregateMetrics, computeSpeechMetrics, isDialogue, isKnownSubject, MIN_WORDS_TO_SCORE, missingFrom, nextDifficulty, nextResponseLevel, responseWindow, SCORE_CATEGORIES, subjectTitle, tokenize,
  type CreateSessionBody, type FinishDto, type SessionFeedback, type SpeechMetricsResult, type StreamEvent, type TimedWord,
} from '@speakup/shared';
import { decodeAudio, SAMPLE_RATE, type DecodedAudio } from '../audio/decode';
import { detectSpeech, voicedMs, voiceprint } from '../audio/vad';
import type { Learner } from '../auth/tokens';
import { evaluateSession, writeInterviewReport, type EvaluationInput } from '../coaching/evaluate';
import { dialogueSystem, openingInstruction } from '../coaching/prompts';
import type { Deps } from '../deps';
import { AppError, badRequest, notFound } from '../errors';
import { Prisma } from '../generated/prisma/client';
import { firstAvailable, preferred } from '../providers/registry';
import { ProviderError, type ChatMessage, type Transcript } from '../providers/types';
import { addDays, localDay } from './dates';
import { learnerContext, preferenceFor, troubleWords } from './learner';
import { detailInclude, sessionInclude, toMessage, toSessionDetail, type MessageRow, type SessionDetailRow, type SessionRow } from './mappers';
import { openLesson, settleLesson } from './plan';
import { refreshDay, touchStreak } from './progress';

export interface TurnInput {
  clientId?: string;
  /** Typed answer. */
  text?: string;
  /** What on-device recognition heard; used only if the server cannot transcribe. */
  clientTranscript?: string;
  audio?: { data: Buffer; mime: string };
  /** From the end of the prompt to the start of the recording. */
  gapMs?: number;
}

type StageSink = (stage: 'MEASURING' | 'EVALUATING' | 'SAVING') => void;

const json = (v: unknown) => v as Prisma.InputJsonValue;
const RETRY_LATER = 'The AI partner cannot answer right now. Your words are saved, so you can try again.';

export class SessionService {
  /** One turn at a time per session, and one evaluation shared by every caller waiting for it. */
  private readonly busy = new Set<string>();
  private readonly finishing = new Map<string, { promise: Promise<FinishDto>; stage: 'MEASURING' | 'EVALUATING' | 'SAVING' }>();
  /** Background pronunciation checks that a finishing session should wait for. */
  private readonly checks = new Map<string, Promise<void>[]>();

  constructor(private readonly deps: Deps) {}

  async create(user: Learner, body: CreateSessionBody): Promise<SessionRow> {
    const { db } = this.deps;
    if (!isKnownSubject(body.mode, body.subjectKey)) throw badRequest('That exercise does not exist.');
    if (body.clientId) {
      const existing = await db.speakingSession.findUnique({ where: { userId_clientId: { userId: user.id, clientId: body.clientId } }, include: sessionInclude });
      if (existing) return existing;
    }
    const lesson = body.lessonDay ? await openLesson(db, user, body.lessonDay) : null;
    return db.speakingSession.create({
      data: {
        userId: user.id,
        clientId: body.clientId,
        mode: body.mode,
        subjectKey: body.subjectKey,
        title: subjectTitle(body.mode, body.subjectKey),
        prompt: body.prompt,
        targetSeconds: body.targetSeconds,
        difficulty: body.difficulty ?? user.profile.difficulty,
        responseLevel: body.mode === 'THINK' ? user.profile.responseLevel : null,
        lessonId: lesson?.id,
        activity: lesson ? body.activity : null,
      },
      include: sessionInclude,
    });
  }

  async load(user: Learner, id: string): Promise<SessionDetailRow> {
    const row = await this.deps.db.speakingSession.findFirst({ where: { id, userId: user.id }, include: detailInclude });
    if (!row) throw notFound('That session');
    return row;
  }

  private async active(user: Learner, id: string): Promise<SessionDetailRow> {
    const session = await this.load(user, id);
    if (session.status !== 'ACTIVE' || this.finishing.has(id)) throw new AppError(409, 'CONFLICT', 'This session has already ended.');
    return session;
  }

  private lock(id: string): () => void {
    if (this.busy.has(id)) throw new AppError(409, 'CONFLICT', 'Still working on your last message.');
    this.busy.add(id);
    return () => this.busy.delete(id);
  }

  /** Validates before streaming starts, so a bad request still gets a proper HTTP status. */
  async turn(user: Learner, id: string, input: TurnInput): Promise<AsyncGenerator<StreamEvent>> {
    const session = await this.active(user, id);
    if (!input.audio && !input.text?.trim() && !input.clientTranscript?.trim()) throw badRequest('Send a recording or some text.');
    return this.runTurn(user, session, input, this.lock(id));
  }

  private async *runTurn(user: Learner, session: SessionDetailRow, input: TurnInput, release: () => void): AsyncGenerator<StreamEvent> {
    try {
      const earlier = input.clientId ? session.messages.find((m) => m.clientId === input.clientId) : undefined;
      const message = earlier ?? (await this.saveSpeech(user, session, input));
      yield { type: 'transcript', message: toMessage(message) };
      if (isDialogue(session.mode)) yield* this.answer(user, session, earlier ? session.messages : [...session.messages, message]);
    } finally {
      release();
    }
  }

  /** The partner's next line: the opening, or a retry after a failure. */
  async reply(user: Learner, id: string): Promise<AsyncGenerator<StreamEvent>> {
    const session = await this.active(user, id);
    if (!isDialogue(session.mode)) throw badRequest('This exercise has no AI partner.');
    const release = this.lock(id);
    const answer = this.answer(user, session, session.messages);
    return (async function* () {
      try {
        yield* answer;
      } finally {
        release();
      }
    })();
  }

  private async *answer(user: Learner, session: SessionDetailRow, history: MessageRow[]): AsyncGenerator<StreamEvent> {
    const last = history.at(-1);
    if (last?.role === 'ASSISTANT') {
      yield { type: 'reply', message: toMessage(last) };
      return;
    }
    const { db, providers } = this.deps;
    if (!providers.llm.length) throw new AppError(503, 'LLM_UNAVAILABLE', 'No AI provider is set up on the server yet. Add a key to the .env file; solo exercises work without one.');

    const [context, pref] = await Promise.all([learnerContext(db, user), preferenceFor(db, user.id, 'LLM')]);
    const system = dialogueSystem(session.mode, session.subjectKey, { ...context, difficulty: session.difficulty });
    // The instruction stays first on every turn, which keeps the prefix stable for provider caching.
    const messages: ChatMessage[] = [{ role: 'user', content: openingInstruction(session.mode, session.prompt) }, ...history.map((m): ChatMessage => ({ role: m.role === 'USER' ? 'user' : 'assistant', content: m.text }))];

    for (const { provider, model } of preferred(providers.llm, pref)) {
      let text = '';
      try {
        for await (const chunk of provider.stream({ system, messages, model })) {
          const clean = chunk.replace(/[*#_`]/g, '');
          text += clean;
          if (clean) yield { type: 'delta', text: clean };
        }
      } catch (err) {
        if (!(err instanceof ProviderError)) throw err;
        console.warn(`[${provider.id}] ${err.kind} while answering`);
        // Once part of an answer is on screen, switching voices mid-sentence would be worse than a retry.
        if (text) throw new AppError(503, 'LLM_UNAVAILABLE', RETRY_LATER);
        continue;
      }
      const spoken = text.replace(/\s+/g, ' ').replace(/^"(.*)"$/s, '$1').trim();
      if (!spoken) continue;
      const saved = await this.append(session.id, { role: 'ASSISTANT', text: spoken, source: provider.id });
      yield { type: 'reply', message: toMessage(saved) };
      return;
    }
    throw new AppError(503, 'LLM_UNAVAILABLE', RETRY_LATER);
  }

  private async append(sessionId: string, data: Omit<Prisma.ConversationMessageUncheckedCreateInput, 'sessionId' | 'seq'>): Promise<MessageRow> {
    const { db } = this.deps;
    const last = await db.conversationMessage.aggregate({ where: { sessionId }, _max: { seq: true } });
    return db.conversationMessage.create({ data: { ...data, sessionId, seq: (last._max.seq ?? 0) + 1 }, include: { metrics: true } });
  }

  private async saveSpeech(user: Learner, session: SessionDetailRow, input: TurnInput): Promise<MessageRow> {
    const { db, config, audio: store } = this.deps;
    let decoded: DecodedAudio | undefined;
    if (input.audio) {
      decoded = await decodeAudio(input.audio.data, config.FFMPEG_PATH ?? 'ffmpeg').catch((err: unknown) => {
        // The words themselves survived on the phone, so an unreadable file costs only the timing.
        if (input.clientTranscript?.trim()) return undefined;
        throw err;
      });
    }
    const heard = decoded ? await this.transcribe(user, decoded, input.clientTranscript) : { text: (input.text ?? input.clientTranscript)!.trim(), words: [] as TimedWord[], confidence: null, source: input.text ? 'typed' : 'device' };
    const segments = decoded && detectSpeech(decoded.samples);
    const metrics = computeSpeechMetrics({ text: heard.text, words: heard.words, segments, voiceprint: decoded && voiceprint(decoded.samples, segments!), durationMs: decoded?.durationMs, promptToRecordingMs: decoded ? input.gapMs : undefined });

    const keep = input.audio && user.profile.storeAudio ? await store.save(user.id, input.audio.data, input.audio.mime) : null;
    const last = await db.conversationMessage.aggregate({ where: { sessionId: session.id }, _max: { seq: true } });
    const message = await db.conversationMessage.create({
      data: {
        sessionId: session.id,
        seq: (last._max.seq ?? 0) + 1,
        role: 'USER',
        text: heard.text,
        clientId: input.clientId,
        source: heard.source,
        words: heard.words.length ? json(heard.words) : undefined,
        confidence: heard.confidence,
        audioFile: keep?.file,
        audioMime: keep?.mime,
        audioExpires: keep ? addDays(new Date(), user.profile.audioRetentionDays) : null,
        metrics: {
          create: {
            userId: user.id,
            sessionId: session.id,
            timingSource: metrics.timingSource,
            wordCount: metrics.wordCount,
            speakingMs: metrics.speakingMs,
            wordsPerMinute: metrics.wordsPerMinute,
            responseMs: metrics.responseMs,
            longPauseCount: metrics.longPauseCount,
            fillerCount: metrics.fillerCount,
            repeatCount: metrics.repeatCount,
            averageSentenceLen: metrics.averageSentenceLength,
            continuity: metrics.continuity,
            vocabularyDiversity: metrics.vocabularyDiversity,
            detail: json(metrics),
          },
        },
      },
      include: { metrics: true },
    });
    if (decoded && metrics.voicedMs >= 3000) this.checkPronunciation(user.id, session.id, decoded, heard.text);
    return message;
  }

  private async transcribe(user: Learner, audio: DecodedAudio, clientTranscript?: string): Promise<Transcript & { source: string }> {
    const { db, providers } = this.deps;
    const silent = new AppError(422, 'NO_SPEECH', 'No speech was heard. Check that the microphone is not covered, then try again.');
    const device = clientTranscript?.trim();
    const voiced = voicedMs(detectSpeech(audio.samples));
    if (voiced < 200 && !device) throw silent;

    let result: (Transcript & { source: string }) | null = null;
    if (providers.stt.length) {
      try {
        const { value, provider } = await firstAvailable(preferred(providers.stt, await preferenceFor(db, user.id, 'STT')), (p, model) => p.transcribe(audio, { model }));
        result = { ...value, source: provider.id };
      } catch (err) {
        if (!(err instanceof ProviderError)) throw err;
      }
    }
    if (!result && !device) throw new AppError(503, 'STT_UNAVAILABLE', 'Speech recognition is not available right now. Type your answer, or try again in a moment.');
    if (!result || (!tokenize(result.text).length && device)) return { text: device!, words: [], confidence: null, source: 'device' };
    // Whisper tends to answer near-silence with a stock phrase.
    if (!tokenize(result.text).length || (voiced < 400 && /^(you|thank you|thanks for watching|bye)[.!]*$/i.test(result.text))) throw silent;
    return result;
  }

  /** With a pronunciation service connected, free speech is scored too. It runs beside the reply and never delays it. */
  private checkPronunciation(userId: string, sessionId: string, audio: DecodedAudio, text: string): void {
    const provider = this.deps.providers.pronunciation[0];
    if (!provider) return;
    const clip = { samples: audio.samples.slice(0, 28 * SAMPLE_RATE), durationMs: Math.min(audio.durationMs, 28_000) };
    const job = provider
      .assess(clip, '')
      .then(async (r) => {
        await this.deps.db.pronunciationAssessment.create({
          data: { userId, sessionId, targetText: '', heardText: r.heardText || text, provider: provider.id, validated: true, accuracy: r.accuracy, fluency: r.fluency, completeness: r.completeness, recognised: 100, words: json(r.words) },
        });
      })
      .catch((err: unknown) => console.warn(`[${provider.id}] free-speech check skipped:`, (err as Error).message));
    this.checks.set(sessionId, [...(this.checks.get(sessionId) ?? []), job]);
  }

  /** Safe to call again: a finished session returns its result, and one that missed AI feedback gets another try. */
  async finish(user: Learner, id: string, endedAt?: Date): Promise<AsyncGenerator<StreamEvent>> {
    const session = await this.load(user, id);
    if (this.busy.has(id)) throw new AppError(409, 'CONFLICT', 'Still working on your last message.');
    let run = this.finishing.get(id);
    if (!run) {
      const entry: { promise: Promise<FinishDto>; stage: 'MEASURING' | 'EVALUATING' | 'SAVING' } = { stage: 'MEASURING', promise: Promise.resolve() as never };
      entry.promise = this.runFinish(user, session, (s) => (entry.stage = s), endedAt).finally(() => {
        this.finishing.delete(id);
        this.checks.delete(id);
      });
      // A listener may have gone away; the work and its result are still wanted.
      entry.promise.catch(() => undefined);
      this.finishing.set(id, entry);
      run = entry;
    }
    const current = run;
    return (async function* (): AsyncGenerator<StreamEvent> {
      let shown = '';
      for (;;) {
        if (current.stage !== shown) yield { type: 'stage', stage: (shown = current.stage) as typeof current.stage };
        const result = await Promise.race([current.promise, new Promise<null>((r) => setTimeout(() => r(null), 250))]);
        if (result) {
          yield { type: 'finished', result };
          return;
        }
      }
    })();
  }

  private async runFinish(user: Learner, session: SessionDetailRow, stage: StageSink, requestedEnd?: Date): Promise<FinishDto> {
    const { db, providers } = this.deps;
    const previous = session.evaluation?.feedback as unknown as SessionFeedback | undefined;
    const retry = session.status === 'COMPLETED';
    const transcriptDeleted = session.messages.every((m) => !m.text);
    const missing = previous ? missingFrom(session.mode, previous) : 'EVALUATION';
    const unchanged: FinishDto = { discarded: false, session: null, changes: [], lesson: null };
    if (retry && (!missing || missing === 'WORDS' || !providers.llm.length || transcriptDeleted)) return { ...unchanged, session: toSessionDetail(session) };

    const mine = session.messages.filter((m) => m.role === 'USER');
    if (!mine.length) {
      await db.speakingSession.delete({ where: { id: session.id } });
      return { discarded: true, session: null, changes: [], lesson: null };
    }
    const metrics = aggregateMetrics(mine.flatMap((m) => (m.metrics ? [m.metrics.detail as unknown as SpeechMetricsResult] : [])), mine.map((m) => m.text).join('\n'));
    await Promise.race([Promise.all(this.checks.get(session.id) ?? []), new Promise((r) => setTimeout(r, 8000).unref())]);
    const [assessed, trouble, pref] = await Promise.all([
      db.pronunciationAssessment.aggregate({ where: { sessionId: session.id, validated: true }, _avg: { accuracy: true } }),
      troubleWords(db, user.id),
      preferenceFor(db, user.id, 'LLM'),
    ]);
    const rated = mine.filter((m) => m.confidence !== null);

    stage('EVALUATING');
    const input: EvaluationInput = {
      mode: session.mode,
      title: session.title,
      prompt: session.prompt,
      difficulty: session.difficulty,
      occupation: user.profile.occupation,
      lines: session.messages,
      metrics,
      turnCount: mine.length,
      assessedPronunciation: assessed._avg.accuracy,
      recognitionConfidence: rated.length ? rated.reduce((s, m) => s + m.confidence!, 0) / rated.length : null,
      troubleWords: trouble,
    };
    let feedback: SessionFeedback;
    if (retry && missing === 'INTERVIEW_REPORT') {
      // The scores they have already seen stay as they are.
      const interview = await writeInterviewReport(input, providers.llm, pref);
      if (!interview) return { ...unchanged, session: toSessionDetail(session) };
      feedback = { ...previous!, interview };
    } else feedback = await evaluateSession(input, providers.llm, pref);
    if (retry && feedback.source !== 'AI') return { ...unchanged, session: toSessionDetail(session) };

    stage('SAVING');
    const now = new Date();
    const endedAt = session.endedAt ?? (requestedEnd && requestedEnd >= addDays(now, -30) && requestedEnd <= now ? requestedEnd : now);
    const counts = metrics.wordCount >= MIN_WORDS_TO_SCORE;
    const columns = { source: feedback.source, overall: feedback.overall, ...Object.fromEntries(SCORE_CATEGORIES.map((c) => [c, feedback.scores[c].value])), feedback: json(feedback) };
    const limit = session.responseLevel === null ? null : responseWindow(session.responseLevel);
    const attempt = {
      userId: user.id,
      lessonId: counts ? session.lessonId : null,
      activity: counts ? session.activity : null,
      exerciseKey: `${session.mode}:${session.subjectKey}`,
      responseLevel: session.responseLevel,
      responseLimit: limit,
      responseMs: metrics.responseMs,
      withinLimit: limit === null || metrics.responseMs === null ? null : metrics.responseMs <= limit,
      speakingMs: metrics.speakingMs,
      score: feedback.overall,
    };

    await db.$transaction(async (tx) => {
      await tx.speakingSession.update({
        where: { id: session.id },
        // An offline recording can end before the server first heard of the session.
        data: { status: 'COMPLETED', endedAt, startedAt: endedAt < session.startedAt ? endedAt : session.startedAt, speakingMs: metrics.speakingMs, wordCount: metrics.wordCount },
      });
      await tx.sessionEvaluation.upsert({ where: { sessionId: session.id }, create: { sessionId: session.id, ...columns }, update: columns });
      await tx.exerciseAttempt.upsert({ where: { sessionId: session.id }, create: { sessionId: session.id, ...attempt }, update: attempt });
      for (const w of feedback.words) {
        const term = w.term.toLowerCase();
        await tx.vocabularyItem.upsert({ where: { userId_term: { userId: user.id, term } }, create: { userId: user.id, sessionId: session.id, term, meaning: w.meaning, example: w.example }, update: {} });
      }
      await refreshDay(tx, user.id, user.profile.timezone, localDay(endedAt, user.profile.timezone));
      if (!retry) await touchStreak(tx, user.id, localDay(endedAt, user.profile.timezone));
    });

    const changes = retry ? [] : [...(await this.creditVocabulary(user.id, mine.map((m) => m.text).join(' '))), ...(await this.adapt(user, session))];
    let lesson: FinishDto['lesson'] = null;
    if (session.lessonId) {
      if (counts) lesson = await settleLesson(db, session.lessonId);
      else changes.push(`Too short to count for today's lesson. Say at least ${MIN_WORDS_TO_SCORE} words.`);
    }
    return { discarded: false, session: toSessionDetail(await this.load(user, session.id)), changes, lesson };
  }

  /** Using a saved word in real speech is what moves it towards "known". */
  private async creditVocabulary(userId: string, spoken: string): Promise<string[]> {
    const { db } = this.deps;
    const text = ` ${tokenize(spoken).join(' ')} `;
    const items = await db.vocabularyItem.findMany({ where: { userId, status: { not: 'KNOWN' } } });
    const used = items.filter((v) => text.includes(` ${tokenize(v.term).join(' ')} `));
    for (const v of used) await db.vocabularyItem.update({ where: { id: v.id }, data: { timesUsed: v.timesUsed + 1, status: v.timesUsed + 1 >= 3 ? 'KNOWN' : 'LEARNING', lastPractisedAt: new Date() } });
    return used.length ? [`You used ${used.length === 1 ? 'a word' : `${used.length} words`} from your list: ${used.map((v) => v.term).join(', ')}.`] : [];
  }

  /** Adjusts difficulty and the response-time ladder from recent results. */
  private async adapt(user: Learner, session: SessionDetailRow): Promise<string[]> {
    const { db } = this.deps;
    const { profile } = user;
    const changes: string[] = [];
    const update: Prisma.UserProfileUpdateInput = {};

    if (session.responseLevel !== null) {
      const attempts = await db.exerciseAttempt.findMany({ where: { userId: user.id, withinLimit: { not: null } }, orderBy: { createdAt: 'desc' }, take: 3, select: { responseLevel: true, withinLimit: true } });
      const other = attempts.findIndex((a) => a.responseLevel !== profile.responseLevel);
      const level = nextResponseLevel(profile.responseLevel, (other === -1 ? attempts : attempts.slice(0, other)).map((a) => a.withinLimit!));
      if (level !== profile.responseLevel) {
        update.responseLevel = level;
        changes.push(level > profile.responseLevel ? `You are starting faster. Your time to begin is now ${responseWindow(level) / 1000} seconds.` : `You have more time to begin now: ${responseWindow(level) / 1000} seconds.`);
      }
    }
    if (profile.autoDifficulty && isDialogue(session.mode)) {
      const recent = await db.speakingSession.findMany({ where: { userId: user.id, status: 'COMPLETED', mode: { in: ['CONVERSATION', 'WORKPLACE', 'INTERVIEW'] }, evaluation: { overall: { not: null } } }, orderBy: { endedAt: 'desc' }, take: 3, select: { difficulty: true, evaluation: { select: { overall: true } } } });
      const next = recent.every((r) => r.difficulty === profile.difficulty) ? nextDifficulty(profile.difficulty, recent.map((r) => r.evaluation!.overall!)) : profile.difficulty;
      if (next !== profile.difficulty) {
        update.difficulty = next;
        changes.push(`Conversations are now ${next.toLowerCase()} level, based on your last three.`);
      }
    }
    if (Object.keys(update).length) await db.userProfile.update({ where: { userId: user.id }, data: update });
    return changes;
  }

  async remove(user: Learner, id: string): Promise<void> {
    const { db, audio } = this.deps;
    const session = await this.load(user, id);
    await db.speakingSession.delete({ where: { id } });
    await audio.remove(session.messages.map((m) => m.audioFile));
    if (session.endedAt) await refreshDay(db, user.id, user.profile.timezone, localDay(session.endedAt, user.profile.timezone));
  }
}
