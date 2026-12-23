import { Router } from 'express';
import { z } from 'zod';
import { AiPromptSetSchema, DIFFICULTIES, findSoloExercise, type PromptSetDto, type ProviderKindKey, type ProviderSettingsDto } from '@speakup/shared';
import { learnerOf, requireConsent, requireLearner, type Learner } from '../auth/tokens';
import { promptSetSystem } from '../coaching/prompts';
import type { Deps } from '../deps';
import { badRequest, notFound } from '../errors';
import { firstAvailable, preferred } from '../providers/registry';
import { ProviderError, type ProviderInfo, type ProviderKind } from '../providers/types';
import { dashboard } from '../services/dashboard';
import { preferenceFor } from '../services/learner';
import { toMe, toVocabulary } from '../services/mappers';
import { currentPlan, lessonDto, openLesson, planOverview, restartPlan } from '../services/plan';
import { deleteAllTranscripts, deleteAudio, exportCsv, exportJson } from '../services/privacy';

const timezone = z.string().max(64).refine((tz) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, 'Unknown time zone');
const tags = z.array(z.string().trim().min(1).max(120)).max(20);

const ProfilePatch = z
  .object({
    displayName: z.string().trim().min(1).max(60),
    occupation: z.string().trim().min(1).max(80),
    techStack: tags,
    goals: tags,
    challenges: tags,
    difficulty: z.enum(DIFFICULTIES as [string, ...string[]]),
    autoDifficulty: z.boolean(),
    dailyMinutes: z.number().int().min(10).max(60),
    timezone,
    storeAudio: z.boolean(),
    audioRetentionDays: z.number().int().min(1).max(365),
    consent: z.literal(true),
  })
  .partial()
  .strict();

const KINDS: Record<ProviderKindKey, ProviderKind> = { llm: 'LLM', stt: 'STT', tts: 'TTS', pronunciation: 'PRONUNCIATION' };
const KindParam = z.enum(['llm', 'stt', 'tts', 'pronunciation']);
const ProviderChoice = z.object({ provider: z.string().max(40).nullable(), model: z.string().trim().max(120).nullish() });
const VocabularyBody = z.object({ term: z.string().trim().min(1).max(60), meaning: z.string().trim().min(1).max(600), example: z.string().trim().max(600).default('') });
const PromptBody = z.object({ exercise: z.string().max(40), count: z.number().int().min(1).max(8).default(5), avoid: z.array(z.string().max(400)).max(30).default([]) });

export function learnerRoutes(deps: Deps): Router {
  const { db, providers, audio } = deps;
  const r = Router();
  r.use(requireLearner(deps));
  const reload = async (id: string) => toMe((await db.user.findUniqueOrThrow({ where: { id }, include: { profile: true } })) as Learner);

  r.get('/me', (req, res) => void res.json(toMe(learnerOf(req))));

  r.patch('/me', async (req, res) => {
    const user = learnerOf(req);
    const { displayName, consent, ...profile } = ProfilePatch.parse(req.body);
    await db.user.update({
      where: { id: user.id },
      data: { displayName, profile: { update: { ...(profile as object), ...(consent && !user.profile.consentAt ? { consentAt: new Date() } : {}) } } },
    });
    res.json(await reload(user.id));
  });

  r.delete('/me', async (req, res) => {
    const user = learnerOf(req);
    await db.user.delete({ where: { id: user.id } });
    await audio.removeUser(user.id);
    res.status(204).end();
  });

  r.get('/dashboard', async (req, res) => {
    const days = z.coerce.number().pipe(z.union([z.literal(7), z.literal(15), z.literal(30)])).catch(7).parse(req.query.days);
    res.json(await dashboard(db, learnerOf(req), days));
  });

  r.get('/plan', async (req, res) => void res.json(await planOverview(db, learnerOf(req).id)));
  r.post('/plan/restart', async (req, res) => {
    await restartPlan(db, learnerOf(req).id);
    res.json(await planOverview(db, learnerOf(req).id));
  });
  r.get('/plan/today', async (req, res) => {
    const user = learnerOf(req);
    res.json(await lessonDto(db, await openLesson(db, user, (await currentPlan(db, user.id)).currentDay)));
  });
  r.get('/plan/days/:day', async (req, res) => void res.json(await lessonDto(db, await openLesson(db, learnerOf(req), Number(req.params.day)))));

  /** Fresh prompts from the AI; the built-in set when no model answers. The app is told which it got. */
  r.post('/exercises/prompts', requireConsent, async (req, res) => {
    const user = learnerOf(req);
    const { exercise: key, count, avoid } = PromptBody.parse(req.body);
    const exercise = findSoloExercise(key);
    if (!exercise) throw notFound('That exercise');
    const builtIn = exercise.prompts.filter((p) => !avoid.includes(p));
    const fallback: PromptSetDto = { prompts: (builtIn.length ? builtIn : [...exercise.prompts]).sort(() => Math.random() - 0.5).slice(0, count), source: 'BUILT_IN' };
    // These two depend on what is physically in front of the learner or on drawings inside the app.
    if (!providers.llm.length || key === 'describe-scene' || key === 'explain-doing') return void res.json(fallback);
    try {
      const { value } = await firstAvailable(preferred(providers.llm, await preferenceFor(db, user.id, 'LLM')), (p, model) =>
        p.json({
          system: promptSetSystem({ title: exercise.title, instruction: exercise.instruction, difficulty: user.profile.difficulty, occupation: user.profile.occupation }),
          messages: [{ role: 'user', content: `Examples of the form:\n${exercise.prompts.slice(0, 3).join('\n')}\n\nDo not repeat these:\n${[...exercise.prompts, ...avoid].join('\n')}\n\nWrite ${count} new prompts.` }],
          model,
          maxTokens: 1200,
          name: 'speaking_prompts',
          schema: AiPromptSetSchema,
        }),
      );
      res.json({ prompts: value.prompts.slice(0, count), source: 'AI' } satisfies PromptSetDto);
    } catch (err) {
      if (!(err instanceof ProviderError)) throw err;
      res.json(fallback);
    }
  });

  r.get('/vocabulary', async (req, res) => void res.json((await db.vocabularyItem.findMany({ where: { userId: learnerOf(req).id }, orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], take: 500 })).map(toVocabulary)));
  r.post('/vocabulary', async (req, res) => {
    const userId = learnerOf(req).id;
    const body = VocabularyBody.parse(req.body);
    const term = body.term.toLowerCase();
    res.status(201).json(toVocabulary(await db.vocabularyItem.upsert({ where: { userId_term: { userId, term } }, create: { ...body, term, userId }, update: { meaning: body.meaning, example: body.example } })));
  });
  r.patch('/vocabulary/:id', async (req, res) => {
    const { status } = z.object({ status: z.enum(['NEW', 'LEARNING', 'KNOWN']) }).parse(req.body);
    const { count } = await db.vocabularyItem.updateMany({ where: { id: req.params.id, userId: learnerOf(req).id }, data: { status } });
    if (!count) throw notFound('That word');
    res.json(toVocabulary(await db.vocabularyItem.findUniqueOrThrow({ where: { id: req.params.id } })));
  });
  r.delete('/vocabulary/:id', async (req, res) => {
    const { count } = await db.vocabularyItem.deleteMany({ where: { id: req.params.id, userId: learnerOf(req).id } });
    if (!count) throw notFound('That word');
    res.status(204).end();
  });

  const describe = ({ id, label, model, runsOn }: ProviderInfo) => ({ id, label, model, runsOn });
  const providerSettings = async (userId: string): Promise<ProviderSettingsDto> => {
    const rows = await db.aIProviderConfiguration.findMany({ where: { userId } });
    const pick = (kind: ProviderKindKey) => {
      const row = rows.find((x) => x.kind === KINDS[kind]);
      return row ? { provider: row.provider, model: row.model } : null;
    };
    return {
      available: { llm: providers.llm.map(describe), stt: providers.stt.map(describe), tts: providers.tts.map(describe), pronunciation: providers.pronunciation.map(describe) },
      selected: { llm: pick('llm'), stt: pick('stt'), tts: pick('tts'), pronunciation: pick('pronunciation') },
    };
  };
  r.get('/providers', async (req, res) => void res.json(await providerSettings(learnerOf(req).id)));
  r.put('/providers/:kind', async (req, res) => {
    const userId = learnerOf(req).id;
    const kind = KindParam.parse(req.params.kind);
    const { provider, model } = ProviderChoice.parse(req.body);
    if (provider === null) await db.aIProviderConfiguration.deleteMany({ where: { userId, kind: KINDS[kind] } });
    else {
      if (!providers[kind].some((p: ProviderInfo) => p.id === provider)) throw badRequest('That provider is not set up on the server.');
      const data = { provider, model: model || null };
      await db.aIProviderConfiguration.upsert({ where: { userId_kind: { userId, kind: KINDS[kind] } }, create: { userId, kind: KINDS[kind], ...data }, update: data });
    }
    res.json(await providerSettings(userId));
  });
  /** Makes one tiny real request, so "works" on the settings screen means it answered. */
  r.post('/providers/llm/:id/test', async (req, res) => {
    const provider = providers.llm.find((p) => p.id === req.params.id);
    if (!provider) throw notFound('That provider');
    const started = Date.now();
    try {
      let reply = '';
      for await (const chunk of provider.stream({ system: 'Reply with one short friendly sentence.', messages: [{ role: 'user', content: 'Say hello.' }], maxTokens: 400 })) reply += chunk;
      res.json({ ok: true, ms: Date.now() - started, message: reply.trim().slice(0, 200) });
    } catch (err) {
      if (!(err instanceof ProviderError)) throw err;
      res.json({ ok: false, ms: Date.now() - started, message: err.message });
    }
  });

  r.get('/export', async (req, res) => {
    const userId = learnerOf(req).id;
    if (req.query.format === 'csv') return void res.attachment('speakup-history.csv').type('text/csv').send(`\uFEFF${await exportCsv(db, userId)}`);
    res.attachment('speakup-history.json').json(await exportJson(db, userId));
  });
  r.delete('/privacy/audio', async (req, res) => void res.json({ deleted: await deleteAudio(db, audio, learnerOf(req).id) }));
  r.delete('/privacy/transcripts', async (req, res) => void res.json({ deleted: await deleteAllTranscripts(db, audio, learnerOf(req).id) }));
  return r;
}
