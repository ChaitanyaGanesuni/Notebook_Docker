import { createHash } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  alignWords, DIFFICULTIES, findPronunciationSet, plainSentence, recognisedShare, SESSION_MODES, tokenize,
  type AssessedWord, type CreateSessionBody, type PronunciationDto,
} from '@speakup/shared';
import { decodeAudio } from '../audio/decode';
import { analysePitch } from '../audio/pitch';
import { detectSpeech, voicedMs } from '../audio/vad';
import { learnerOf, requireConsent, requireLearner } from '../auth/tokens';
import type { Deps } from '../deps';
import { AppError, badRequest, notFound } from '../errors';
import type { Prisma } from '../generated/prisma/client';
import { firstAvailable, preferred } from '../providers/registry';
import { ProviderError, type PronunciationResult, type Speech, type Transcript } from '../providers/types';
import { preferenceFor, troubleWords } from '../services/learner';
import { sessionInclude, toSession, toSessionDetail } from '../services/mappers';
import { openLesson, settleLesson } from '../services/plan';
import { deleteAudio, deleteTranscripts } from '../services/privacy';
import { SessionService } from '../services/sessions';
import { streamEvents } from './stream';

const clientId = z.string().regex(/^[\w-]{8,64}$/);
const CreateBody = z.object({
  mode: z.enum(SESSION_MODES as [string, ...string[]]),
  subjectKey: z.string().max(40),
  clientId: clientId.optional(),
  prompt: z.string().trim().min(1).max(400).optional(),
  targetSeconds: z.number().int().min(10).max(660).optional(),
  difficulty: z.enum(DIFFICULTIES as [string, ...string[]]).optional(),
  lessonDay: z.number().int().min(1).max(30).optional(),
  activity: z.enum(['WARMUP', 'CHALLENGE', 'CONVERSATION']).optional(),
});
const TurnBody = z.object({ clientId: clientId.optional(), text: z.string().max(20_000).optional(), clientTranscript: z.string().max(20_000).optional(), gapMs: z.coerce.number().min(0).max(600_000).optional() });
const AssessBody = z.object({ text: z.string().trim().min(1).max(200), setKey: z.string().max(40).optional(), lessonDay: z.coerce.number().int().min(1).max(30).optional(), clientTranscript: z.string().max(1000).optional() });
const SpeakBody = z.object({ text: z.string().trim().min(1).max(1200), slow: z.boolean().default(false) });
const ListQuery = z.object({ mode: z.enum(SESSION_MODES as [string, ...string[]]).optional(), cursor: z.string().max(40).optional(), take: z.coerce.number().int().min(1).max(50).default(20) });

/** Most recently used speech clips, so replaying a word costs nothing. */
class SpeechCache {
  private readonly items = new Map<string, Speech>();
  get(key: string): Speech | undefined {
    const hit = this.items.get(key);
    if (hit) {
      this.items.delete(key);
      this.items.set(key, hit);
    }
    return hit;
  }
  set(key: string, value: Speech): void {
    this.items.set(key, value);
    if (this.items.size > 150) this.items.delete(this.items.keys().next().value!);
  }
}

export function speechRoutes(deps: Deps, aiLimit: RequestHandler): Router {
  const { db, config, providers, audio } = deps;
  const sessions = new SessionService(deps);
  const cache = new SpeechCache();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.MAX_AUDIO_MB * 1024 * 1024, files: 1, fields: 10, fieldSize: 100_000 } }).single('audio');
  const r = Router();
  r.use(requireLearner(deps));

  r.post('/sessions', requireConsent, async (req, res) => {
    res.status(201).json(toSession(await sessions.create(learnerOf(req), CreateBody.parse(req.body) as CreateSessionBody)));
  });
  r.get('/sessions', async (req, res) => {
    const { mode, cursor, take } = ListQuery.parse(req.query);
    const rows = await db.speakingSession.findMany({
      where: { userId: learnerOf(req).id, status: 'COMPLETED', ...(mode ? { mode: mode as CreateSessionBody['mode'] } : {}) },
      orderBy: [{ endedAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: sessionInclude,
    });
    res.json({ items: rows.slice(0, take).map(toSession), nextCursor: rows.length > take ? rows[take - 1]!.id : null });
  });
  r.get('/sessions/:id', async (req, res) => void res.json(toSessionDetail(await sessions.load(learnerOf(req), req.params.id))));
  r.post('/sessions/:id/turns', aiLimit, requireConsent, upload, async (req, res) => {
    const body = TurnBody.parse(req.body ?? {});
    const events = await sessions.turn(learnerOf(req), req.params.id as string, { ...body, audio: req.file && { data: req.file.buffer, mime: req.file.mimetype } });
    await streamEvents(res, events);
  });
  r.post('/sessions/:id/reply', aiLimit, requireConsent, async (req, res) => streamEvents(res, await sessions.reply(learnerOf(req), req.params.id as string)));
  r.post('/sessions/:id/finish', aiLimit, async (req, res) => {
    const { endedAt } = z.object({ endedAt: z.iso.datetime().optional() }).parse(req.body ?? {});
    await streamEvents(res, await sessions.finish(learnerOf(req), req.params.id as string, endedAt ? new Date(endedAt) : undefined));
  });
  r.delete('/sessions/:id', async (req, res) => {
    await sessions.remove(learnerOf(req), req.params.id);
    res.status(204).end();
  });
  r.delete('/sessions/:id/audio', async (req, res) => void res.json({ deleted: await deleteAudio(db, audio, learnerOf(req).id, req.params.id) }));
  r.delete('/sessions/:id/transcript', async (req, res) => {
    const deleted = await deleteTranscripts(db, learnerOf(req).id, req.params.id);
    if (!deleted) throw notFound('That finished session');
    res.json({ deleted });
  });
  r.get('/messages/:id/audio', async (req, res) => {
    const m = await db.conversationMessage.findFirst({ where: { id: req.params.id, session: { userId: learnerOf(req).id } }, select: { audioFile: true, audioMime: true } });
    if (!m?.audioFile) throw notFound('That recording');
    res.set({ 'Cache-Control': 'private, no-store', 'Content-Type': m.audioMime ?? 'application/octet-stream' });
    // The path is generated by the store and always inside its own folder, which may itself be hidden.
    res.sendFile(audio.resolve(m.audioFile), { dotfiles: 'allow' });
  });

  r.post('/tts', aiLimit, requireConsent, async (req, res) => {
    const { text, slow } = SpeakBody.parse(req.body);
    if (!providers.tts.length) throw new AppError(503, 'TTS_UNAVAILABLE', 'The server has no voice set up, so your device will speak instead.');
    const pref = await preferenceFor(db, learnerOf(req).id, 'TTS');
    const key = createHash('sha256').update(`${pref?.provider}|${pref?.model}|${slow}|${text}`).digest('hex');
    let speech = cache.get(key);
    if (!speech) {
      try {
        speech = (await firstAvailable(preferred(providers.tts, pref), (p, model) => p.synthesize(text, { model, slow }))).value;
      } catch (err) {
        if (err instanceof ProviderError) throw new AppError(503, 'TTS_UNAVAILABLE', 'The server voice is not available right now, so your device will speak instead.');
        throw err;
      }
      cache.set(key, speech);
    }
    res.set({ 'Content-Type': speech.mime, 'Cache-Control': 'private, max-age=86400' }).send(speech.audio);
  });

  r.get('/pronunciation/focus', async (req, res) => void res.json({ words: await troubleWords(db, learnerOf(req).id), assessor: providers.pronunciation[0]?.label ?? null }));

  /**
   * With a pronunciation service: phoneme scores. Without one: speech-to-text is asked what it heard, which shows
   * whether a word was recognisable and nothing finer. The reply says which of the two it is.
   */
  r.post('/pronunciation/assess', aiLimit, requireConsent, upload, async (req, res) => {
    const user = learnerOf(req);
    const body = AssessBody.parse(req.body ?? {});
    if (!req.file) throw badRequest('Send a recording.');
    const lesson = body.lessonDay ? await openLesson(db, user, body.lessonDay) : null;
    const clip = await decodeAudio(req.file.buffer, config.FFMPEG_PATH ?? 'ffmpeg');
    const segments = detectSpeech(clip.samples);
    if (voicedMs(segments) < 120) throw new AppError(422, 'NO_SPEECH', 'No speech was heard. Hold the phone closer and try again.');
    if (clip.durationMs > 30_000) throw badRequest('Keep it under 30 seconds.');

    const target = plainSentence(body.text);
    let assessed: PronunciationResult | null = null;
    let provider = providers.pronunciation[0]?.id ?? '';
    if (providers.pronunciation[0]) assessed = await providers.pronunciation[0].assess(clip, target).catch((err: unknown) => {
      if (err instanceof ProviderError) return null;
      throw err;
    });

    let words: AssessedWord[];
    let heardText: string;
    if (assessed) ({ words, heardText } = assessed);
    else {
      let heard: Transcript | null = null;
      if (providers.stt.length) {
        const result = await firstAvailable(preferred(providers.stt, await preferenceFor(db, user.id, 'STT')), (p, model) => p.transcribe(clip, { model })).catch((err: unknown) => {
          if (err instanceof ProviderError) return null;
          throw err;
        });
        if (result) {
          heard = result.value;
          provider = result.provider.id;
        }
      }
      if (!heard && body.clientTranscript) {
        heard = { text: body.clientTranscript, words: [], confidence: null };
        provider = 'device';
      }
      if (!heard) throw new AppError(503, 'STT_UNAVAILABLE', 'Speech recognition is not available, so this recording cannot be checked. You can still listen and compare by ear.');
      heardText = heard.text;
      words = alignWords(target, heardText);
    }

    const expected = findPronunciationSet(body.setKey ?? '')?.sentences.find((s) => plainSentence(s.text) === target)?.intonation ?? null;
    // Pitch movement needs a phrase; on a single word it is mostly noise.
    const pitch = tokenize(target).length >= 2 ? analysePitch(clip.samples, segments) : null;
    const intonation: PronunciationDto['intonation'] = pitch && { ending: pitch.ending, change: pitch.endingChange, expected, contour: pitch.contour, hopMs: pitch.hopMs };
    const recognised = recognisedShare(words);
    const row = await db.pronunciationAssessment.create({
      data: {
        userId: user.id, lessonId: lesson?.id, setKey: body.setKey, targetText: target, heardText, provider, validated: !!assessed,
        accuracy: assessed?.accuracy, fluency: assessed?.fluency, completeness: assessed?.completeness, recognised,
        words: words as unknown as Prisma.InputJsonValue, intonation: (intonation ?? undefined) as unknown as Prisma.InputJsonValue | undefined,
      },
    });
    if (lesson) await settleLesson(db, lesson.id);
    res.json({ id: row.id, targetText: target, heardText, provider, validated: !!assessed, accuracy: assessed?.accuracy ?? null, recognised, words, intonation } satisfies PronunciationDto);
  });
  return r;
}
