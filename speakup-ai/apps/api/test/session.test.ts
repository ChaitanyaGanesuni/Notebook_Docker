import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { quiet, voice, wav } from './audio';
import { chat, chatJson, chatStream } from './fakeUpstream';
import { Client, EVALUATION, find, harness, heard, SPOKEN, transcription, type Harness } from './harness';

let h: Harness;
let c: Client;
const CHAT = '/chat/completions';
const STT = '/audio/transcriptions';
const spoken = () => wav(quiet(900), voice(3000), quiet(2000), voice(3500), quiet(300));

beforeAll(async () => {
  h = await harness();
});
afterAll(() => h.close());
beforeEach(async () => {
  await h.db.user.deleteMany();
  h.main.reset();
  h.backup.reset();
  h.main.always(CHAT, chat('That sounds stressful. What did you check first?', EVALUATION));
  h.main.always(STT, transcription(SPOKEN));
  c = await Client.personal(h.app);
});

describe('a spoken conversation', () => {
  it('opens with the partner, listens, answers in role and remembers what was said', async () => {
    const s = await c.start();
    const opening = await c.stream(`/sessions/${s.id}/reply`);
    expect(opening.filter((e) => e.type === 'delta').length).toBeGreaterThan(2);
    expect(find(opening, 'reply')!.message.text).toBe('That sounds stressful. What did you check first?');

    const turn = await c.turn(s.id, { gapMs: '700', clientId: 'turn-0001' }, spoken());
    expect(turn.map((e) => e.type).filter((t) => t !== 'delta')).toEqual(['transcript', 'reply']);
    expect(heard(turn).text).toBe(SPOKEN);

    const asked = JSON.parse(h.main.seen.filter((r) => r.path === CHAT).at(-1)!.body);
    expect(asked.messages.map((m: { role: string }) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(asked.messages.at(-1).content).toBe(SPOKEN);
    expect(asked.messages[0].content).toContain('Never correct their English');
    expect(asked.messages[0].content).toContain('Asha');
  });

  it('measures timing from the sound itself, not from the transcript', async () => {
    const s = await c.start();
    const m = heard(await c.turn(s.id, { gapMs: '700' }, spoken())).metrics!;
    expect(m.timingSource).toBe('AUDIO');
    // 700 ms before recording plus about 900 ms of silence at its start.
    expect(m.responseMs).toBeGreaterThan(1450);
    expect(m.responseMs).toBeLessThan(1750);
    expect(m.longPauseCount).toBe(1);
    expect(Math.abs(m.longestPauseMs - 2000)).toBeLessThan(150);
  });

  it('produces feedback, keeps only quotes the learner really said, and saves progress', async () => {
    const s = await c.start();
    await c.turn(s.id, { gapMs: '700' }, spoken());
    const { session, discarded } = await c.finish(s.id);
    expect(discarded).toBe(false);
    const f = session!.feedback!;
    expect(f.source).toBe('AI');
    expect(f.mistakes.map((m) => m.said)).toEqual(['yesterday I go to the office']);
    expect(f.scores.grammar).toMatchObject({ value: 58, basis: 'AI_ESTIMATE' });
    expect(f.scores.fluency.basis).toBe('MEASURED');
    expect(f.scores.pronunciation.value === null || f.scores.pronunciation.basis === 'ESTIMATED').toBe(true);
    expect(f.hesitations[0]!.text).toMatch(/^You stopped for 2\.0 seconds/);

    const d = (await c.get('/dashboard?days=15').expect(200)).body;
    expect(d.series).toHaveLength(15);
    expect(d.series.at(-1)).toMatchObject({ sessions: 1, fluency: f.scores.fluency.value });
    expect(d.streak).toMatchObject({ current: 1, activeToday: true });
    expect(d.totals.words).toBe(session!.wordCount);
    expect(d.recentSessions[0].id).toBe(s.id);
    expect((await c.get('/vocabulary')).body).toMatchObject([{ term: 'bottleneck', status: 'NEW' }]);
    expect((await c.get('/sessions?mode=WORKPLACE')).body.items).toHaveLength(1);
    expect((await c.get('/sessions?mode=INTERVIEW')).body.items).toHaveLength(0);
  });

  it('separates technical knowledge from communication in interviews', async () => {
    h.main.always(CHAT, (r) => {
      const body = JSON.parse(r.body);
      if (body.stream) return chatStream('What does HashMap do on a collision?');
      return chatJson(
        body.messages[0].content.includes('mock interview for a software engineer')
          ? { communicationScore: 64, communicationNotes: 'Direct.', explanationScore: 55, explanationNotes: 'Needs an example.', technicalNotes: 'Mostly right.', unclearMoments: [{ said: 'the consumer is slow', problem: 'Which consumer?' }], improvedAnswers: [{ question: 'Why?', improved: 'Because the pool was full.' }], structureTip: 'Situation, action, result.' }
          : EVALUATION,
      );
    });
    const s = await c.start({ mode: 'INTERVIEW', subjectKey: 'java' });
    await c.stream(`/sessions/${s.id}/reply`);
    await c.turn(s.id, {}, spoken());
    const f = (await c.finish(s.id)).session!.feedback!;
    expect(f.interview).toMatchObject({ communicationScore: 64, technicalNotes: 'Mostly right.' });
    expect(f.scores.grammar.value).toBe(58);
  });

  it('does not add a turn twice when the phone retries after a lost connection', async () => {
    const s = await c.start({ clientId: 'offline-1' });
    expect((await c.start({ clientId: 'offline-1' })).id).toBe(s.id);
    await c.turn(s.id, { clientId: 'turn-0001' }, spoken());
    await c.turn(s.id, { clientId: 'turn-0001' }, spoken());
    const { messages } = (await c.get(`/sessions/${s.id}`)).body;
    expect(messages.map((m: { role: string }) => m.role)).toEqual(['USER', 'ASSISTANT']);
  });

  it('discards a session in which nothing was said', async () => {
    const s = await c.start();
    await c.stream(`/sessions/${s.id}/reply`);
    expect(await c.finish(s.id)).toMatchObject({ discarded: true, session: null });
    await c.get(`/sessions/${s.id}`).expect(404);
  });

  it('refuses more turns after the end, and finishing twice gives the same result', async () => {
    const s = await c.start();
    await c.turn(s.id, {}, spoken());
    const first = await c.finish(s.id);
    const calls = h.main.seen.length;
    const again = await c.finish(s.id);
    expect(again.session!.feedback!.overall).toBe(first.session!.feedback!.overall);
    expect(h.main.seen.length).toBe(calls);
    await c.upload(`/sessions/${s.id}/turns`, { text: 'one more' }).expect(409);
  });
});

describe('when a provider fails', () => {
  it('moves to the next AI provider without the learner noticing', async () => {
    h.main.always(CHAT, { status: 429, text: 'slow down' });
    h.backup.always(CHAT, chat('Backup here. What happened next?', EVALUATION));
    const s = await c.start();
    const turn = await c.turn(s.id, {}, spoken());
    expect(find(turn, 'reply')!.message).toMatchObject({ text: 'Backup here. What happened next?', source: 'ollama' });
  });

  it('keeps the words when every AI provider is down, and answers on retry', async () => {
    h.main.next(CHAT, { status: 500, text: 'down' });
    h.backup.always(CHAT, { status: 500, text: 'down' });
    const s = await c.start();
    const turn = await c.turn(s.id, { clientId: 'turn-0001' }, spoken());
    expect(heard(turn).text).toBe(SPOKEN);
    expect(find(turn, 'error')).toMatchObject({ code: 'LLM_UNAVAILABLE' });
    expect(find(await c.stream(`/sessions/${s.id}/reply`), 'reply')!.message.text).toContain('stressful');
  });

  it('never leaks a key or an upstream error body', async () => {
    h.main.always(CHAT, { status: 401, text: 'bad key secret-main-key' });
    h.backup.always(CHAT, { status: 401, text: 'bad key' });
    const s = await c.start();
    const res = await c.post(`/sessions/${s.id}/reply`).buffer(true).parse((r, done) => {
      let t = '';
      r.on('data', (x: Buffer) => (t += x.toString()));
      r.on('end', () => done(null, t));
    });
    expect(res.body).toContain('LLM_UNAVAILABLE');
    expect(res.body).not.toContain('secret');
    expect(JSON.stringify((await c.get('/providers')).body)).not.toContain('secret');
  });

  it('uses the words the phone recognised when server speech-to-text is down', async () => {
    h.main.always(STT, { status: 503, text: 'down' });
    const s = await c.start();
    const m = heard(await c.turn(s.id, { clientTranscript: 'I checked the logs first' }, spoken()));
    expect(m).toMatchObject({ text: 'I checked the logs first', source: 'device' });
    expect(m.metrics!.timingSource).toBe('AUDIO');
    expect(find(await c.turn(s.id, {}, spoken()), 'error')).toMatchObject({ code: 'STT_UNAVAILABLE' });
  });

  it('accepts a typed answer when speaking is not possible, without inventing timing', async () => {
    const s = await c.start();
    const m = heard(await c.turn(s.id, { text: 'I checked the logs first' }));
    expect(m).toMatchObject({ source: 'typed' });
    expect(m.metrics).toMatchObject({ wordsPerMinute: null, responseMs: null });
  });

  it('says so when a recording is silent, even if speech-to-text imagines words', async () => {
    h.main.always(STT, transcription('Thank you.'));
    const s = await c.start();
    expect(find(await c.turn(s.id, {}, wav(quiet(3000))), 'error')).toMatchObject({ code: 'NO_SPEECH' });
    expect(h.main.seen.filter((r) => r.path === STT)).toHaveLength(0);
  });

  it('rejects a file that is not audio', async () => {
    const s = await c.start();
    expect(find(await c.turn(s.id, {}, Buffer.from('this is not audio at all')), 'error')).toMatchObject({ code: 'AUDIO_UNREADABLE' });
  });

  it('repairs an evaluation that breaks the schema, once', async () => {
    const s = await c.start();
    await c.turn(s.id, {}, spoken());
    h.main.next(CHAT, chatJson({ ...EVALUATION, scores: { clarity: 'good' } }), chatJson(`Here you go:\n\`\`\`json\n${JSON.stringify(EVALUATION)}\n\`\`\``));
    const f = (await c.finish(s.id)).session!.feedback!;
    expect(f.source).toBe('AI');
    expect(h.main.seen.at(-1)!.body).toContain('did not match the schema');
  });

  it('falls back to a weaker JSON mode when a server rejects schemas, even with a 500', async () => {
    const s = await c.start();
    await c.turn(s.id, {}, spoken());
    h.main.next(CHAT, { status: 500, text: "response_format: Input should be 'text' or 'json_object'" });
    expect((await c.finish(s.id)).session!.feedback!.source).toBe('AI');
    expect(JSON.parse(h.main.seen.at(-1)!.body).response_format).toEqual({ type: 'json_object' });
  });

  it('gives measured feedback only when no AI is reachable, says so, and fills in the rest later', async () => {
    const s = await c.start();
    await c.turn(s.id, {}, spoken());
    h.main.always(CHAT, { status: 500, text: 'down' });
    h.backup.always(CHAT, chatJson('not json'));
    const first = (await c.finish(s.id)).session!.feedback!;
    expect(first.source).toBe('METRICS_ONLY');
    expect(first.scores.grammar.value).toBeNull();
    expect(first.scores.fluency.value).not.toBeNull();
    expect(first.mistakes).toEqual([]);

    h.main.always(CHAT, chat('x', EVALUATION));
    const second = (await c.finish(s.id)).session!.feedback!;
    expect(second.source).toBe('AI');
    expect(second.scores.grammar.value).toBe(58);
    expect((await c.get('/dashboard')).body.totals.sessions).toBe(1);
  });
});

describe('a missing interview report', () => {
  it('can be asked for again without changing the scores', async () => {
    const REPORT = { communicationScore: 64, communicationNotes: 'Direct.', explanationScore: 55, explanationNotes: 'Needs an example.', technicalNotes: 'Mostly right.', unclearMoments: [], improvedAnswers: [], structureTip: 'Situation, action, result.' };
    const s = await c.start({ mode: 'INTERVIEW', subjectKey: 'java' });
    await c.turn(s.id, {}, spoken());
    h.backup.always(CHAT, { status: 500, text: 'down' });
    const first = (await c.finish(s.id)).session!;
    expect(first.feedback).toMatchObject({ source: 'AI' });
    expect(first.feedback!.interview).toBeUndefined();

    h.main.always(CHAT, chat('x', REPORT));
    const second = (await c.finish(s.id)).session!;
    expect(second.feedback!.interview).toMatchObject({ technicalNotes: 'Mostly right.' });
    expect(second.feedback!.scores).toEqual(first.feedback!.scores);
    expect((await c.get(`/sessions/${s.id}`)).body.feedback.interview.communicationScore).toBe(64);
  });
});

describe('offline sessions', () => {
  it('counts a synced session on the day it was spoken', async () => {
    const s = await c.start({ mode: 'SPEECH', subjectKey: 'one-minute', prompt: 'A good teacher', clientId: 'offline-2' });
    await c.turn(s.id, { clientId: 'turn-0001' }, spoken());
    const endedAt = new Date(Date.now() - 2 * 86_400_000).toISOString();
    const { session } = await c.finish(s.id, { endedAt });
    expect(session!.endedAt).toBe(endedAt);
    const { series } = (await c.get('/dashboard?days=7')).body;
    expect(series.at(-1).sessions).toBe(0);
    expect(series.at(-3).sessions).toBe(1);
  });
});

describe('response-time challenge', () => {
  it('tightens after quick starts and never claims a time it did not measure', async () => {
    const quick = () => wav(quiet(200), voice(3000), quiet(400), voice(3000));
    const levels: number[] = [];
    for (let i = 0; i < 3; i++) {
      const s = await c.start({ mode: 'THINK', subjectKey: 'instant-opinion', prompt: 'Cats or dogs?' });
      expect(s.responseLimitMs).toBeGreaterThan(0);
      await c.turn(s.id, { gapMs: '100' }, quick());
      const r = await c.finish(s.id);
      levels.push(((await c.get('/me')).body as { profile: { responseLevel: number } }).profile.responseLevel);
      if (levels.at(-1)! > 0) expect(r.changes.join(' ')).toContain('Your time to begin is now');
    }
    expect(levels.at(-1)).toBeGreaterThan(0);
  });
});
