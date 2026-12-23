import { readdir } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';
import { quiet, voice, wav } from './audio';
import { chat } from './fakeUpstream';
import { removeAbandoned } from '../src/services/privacy';
import { Client, EVALUATION, harness, SPOKEN, transcription, type Harness } from './harness';

const spoken = () => wav(quiet(300), voice(3000), quiet(700), voice(3500));
const stubs = (h: Harness) => {
  h.main.reset();
  h.main.always('/chat/completions', chat('And then?', EVALUATION));
  h.main.always('/audio/transcriptions', transcription(SPOKEN));
};

describe('personal mode', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await harness({ PERSONAL_ACCESS_CODE: 'correct horse' });
  });
  afterAll(() => h.close());

  it('needs the access code, keeps one learner, and limits guesses', async () => {
    const login = (accessCode?: string) => request(h.app).post('/v1/auth/personal').send({ accessCode });
    expect((await request(h.app).get('/v1/status')).body).toEqual({ version: '1.0.0', authMode: 'personal', needsAccessCode: true });
    await login().expect(401);
    await login('wrong').expect(401);
    const a = await login('correct horse').expect(200);
    const b = await login('correct horse').expect(200);
    expect(a.body.me.id).toBe(b.body.me.id);
    await request(h.app).post('/v1/auth/register').send({ email: 'a@b.co', password: 'long enough password', displayName: 'A' }).expect(403);
    const codes = await Promise.all(Array.from({ length: 12 }, () => login('guess').then((r) => r.status)));
    expect(codes).toContain(429);
  });
});

describe('accounts mode', () => {
  let h: Harness;
  let a: Client;
  let b: Client;
  beforeAll(async () => {
    h = await harness({ AUTH_MODE: 'accounts' });
    stubs(h);
    const join = async (email: string) => {
      const c = new Client(h.app);
      c.token = (await request(h.app).post('/v1/auth/register').send({ email, password: 'long enough password', displayName: 'Someone' }).expect(201)).body.token;
      await c.patch('/me', { consent: true });
      return c;
    };
    a = await join('a@example.test');
    b = await join('B@Example.test');
  });
  afterAll(() => h.close());

  it('signs in, rejects duplicates and wrong passwords, and never returns the hash', async () => {
    const login = (email: string, password: string) => request(h.app).post('/v1/auth/login').send({ email, password });
    const ok = await login('b@example.test', 'long enough password').expect(200);
    expect(JSON.stringify(ok.body)).not.toMatch(/password|hash/i);
    await login('b@example.test', 'not the password').expect(401);
    await login('nobody@example.test', 'not the password').expect(401);
    await request(h.app).post('/v1/auth/register').send({ email: 'A@example.test', password: 'long enough password', displayName: 'x' }).expect(409);
    await request(h.app).post('/v1/auth/personal').send({}).expect(403);
  });

  it('keeps learners apart on every route that takes an id', async () => {
    await a.patch('/me', { storeAudio: true });
    const s = await a.start();
    const id = (await a.turn(s.id, {}, spoken())).find((e) => e.type === 'transcript')!;
    await a.finish(s.id);
    const word = (await a.get('/vocabulary')).body[0].id;
    const message = (id as { message: { id: string } }).message.id;
    await a.get(`/messages/${message}/audio`).expect(200);
    await b.get(`/messages/${message}/audio`).expect(404);
    await b.get(`/sessions/${s.id}`).expect(404);
    await b.del(`/sessions/${s.id}`).expect(404);
    await b.del(`/sessions/${s.id}/transcript`).expect(404);
    expect((await b.del(`/sessions/${s.id}/audio`).expect(200)).body.deleted).toBe(0);
    await b.post(`/sessions/${s.id}/finish`).expect(404);
    await b.upload(`/sessions/${s.id}/turns`, { text: 'hi' }).expect(404);
    await b.del(`/vocabulary/${word}`).expect(404);
    await a.get(`/messages/${message}/audio`).expect(200);
    expect((await b.get('/export')).text).not.toContain('connection pool');
  });

  it('rejects missing, forged and unsigned tokens', async () => {
    await request(h.app).get('/v1/me').expect(401);
    for (const t of [`${a.token.slice(0, -4)}aaaa`, `${Buffer.from('{"alg":"none"}').toString('base64url')}.${a.token.split('.')[1]}.`]) await request(h.app).get('/v1/me').set('Authorization', `Bearer ${t}`).expect(401);
  });
});

describe('consent, privacy and export', () => {
  let h: Harness;
  let c: Client;
  beforeAll(async () => {
    h = await harness();
  });
  afterAll(() => h.close());
  beforeEach(async () => {
    await h.db.user.deleteMany();
    stubs(h);
    c = await Client.personal(h.app);
  });
  const files = async () => (await readdir(h.deps.config.audioDir, { recursive: true, withFileTypes: true }).catch(() => [])).filter((f) => f.isFile()).length;
  const session = async () => {
    const s = await c.start();
    await c.turn(s.id, {}, spoken());
    await c.finish(s.id);
    return s.id;
  };

  it('processes nothing before consent', async () => {
    await h.db.user.deleteMany();
    const fresh = await Client.personal(h.app, false);
    await fresh.post('/sessions', { mode: 'WORKPLACE', subjectKey: 'incident' }).expect(403);
    await fresh.upload('/pronunciation/assess', { text: 'think' }, spoken()).expect(403);
    await fresh.post('/tts', { text: 'hello' }).expect(403);
    expect(h.main.seen).toHaveLength(0);
  });

  it('keeps no recording unless storage is on, and deletes expired ones', async () => {
    await session();
    expect(await files()).toBe(0);
    await c.patch('/me', { storeAudio: true, audioRetentionDays: 7 });
    await session();
    expect(await files()).toBe(1);
    expect(await h.deps.audio.sweep(h.db)).toBe(0);
    expect(await h.deps.audio.sweep(h.db, new Date(Date.now() + 8 * 86_400_000))).toBe(1);
    expect(await files()).toBe(0);
  });

  it('deletes recordings on request but keeps the transcript', async () => {
    await c.patch('/me', { storeAudio: true });
    const id = await session();
    expect((await c.del('/privacy/audio').expect(200)).body.deleted).toBe(1);
    expect(await files()).toBe(0);
    expect((await c.get(`/sessions/${id}`)).body.messages[0]).toMatchObject({ hasAudio: false, text: SPOKEN });
  });

  it('removes every trace of what was said when transcripts are deleted, and keeps the numbers', async () => {
    const id = await session();
    const before = (await c.get(`/sessions/${id}`)).body;
    await c.del('/privacy/transcripts').expect(200);
    const after = (await c.get(`/sessions/${id}`)).body;
    expect(after.overall).toBe(before.overall);
    expect(after.feedback.scores).toEqual(before.feedback.scores);
    const stored = JSON.stringify([await h.db.conversationMessage.findMany(), await h.db.speechMetrics.findMany(), await h.db.sessionEvaluation.findMany()]);
    for (const phrase of ['office', 'consumer', 'connection pool', 'past tense']) expect(stored).not.toContain(phrase);
    // Asking for feedback again must not bring anything back.
    await c.finish(id);
    expect((await c.get(`/sessions/${id}`)).body.feedback.mistakes).toEqual([]);
  });

  it('also removes what was said in unfinished conversations and pronunciation practice', async () => {
    await c.patch('/me', { storeAudio: true });
    const open = await c.start();
    await c.turn(open.id, {}, spoken());
    await c.upload('/pronunciation/assess', { text: 'My salary review is tomorrow' }, spoken()).expect(200);
    await c.del('/privacy/transcripts').expect(200);
    expect(await h.db.conversationMessage.count({ where: { text: { not: '' } } })).toBe(0);
    expect(await h.db.speakingSession.count({ where: { status: 'ACTIVE' } })).toBe(0);
    expect(JSON.stringify(await h.db.pronunciationAssessment.findMany())).not.toMatch(/salary|office/);
    expect(await h.deps.audio.count((await c.get('/me')).body.id)).toBe(0);
  });

  it('clears conversations that were left open for more than a day', async () => {
    const left = await c.start();
    await c.turn(left.id, {}, spoken());
    expect(await removeAbandoned(h.db, h.deps.audio)).toBe(0);
    expect(await removeAbandoned(h.db, h.deps.audio, Date.now() + 25 * 3_600_000)).toBe(1);
    expect(await h.db.speakingSession.count()).toBe(0);
  });

  it('exports history as JSON and spreadsheet-safe CSV', async () => {
    h.main.always('/audio/transcriptions', transcription(`=HYPERLINK("x") ${SPOKEN}`));
    await session();
    const json = await c.get('/export').expect(200);
    expect(json.headers['content-disposition']).toContain('speakup-history.json');
    expect(json.body.sessions[0].messages[0].text).toContain('office');
    expect(json.text).not.toMatch(/passwordHash|audioFile/);
    const csv = (await c.get('/export?format=csv').expect(200)).text;
    expect(csv.split('\r\n')).toHaveLength(2);
    expect(csv).toContain(`"'=HYPERLINK(""x"")`);
  });

  it('deletes the learner and everything they own', async () => {
    await c.patch('/me', { storeAudio: true });
    await session();
    await c.del('/me').expect(204);
    expect(await files()).toBe(0);
    expect(await h.db.speakingSession.count()).toBe(0);
    await c.get('/me').expect(401);
  });

  it('answers bad input with a clear message, not a crash', async () => {
    await c.post('/sessions', { mode: 'WORKPLACE', subjectKey: 'nope' }).expect(400);
    await c.post('/sessions', { mode: 'SHOUTING', subjectKey: 'incident' }).expect(400);
    await c.get('/sessions/not-an-id').expect(404);
    await c.get('/nothing-here').expect(404);
    await c.put('/providers/llm', { provider: 'made-up' }).expect(400);
    const bad = await request(h.app).post('/v1/auth/personal').set('content-type', 'application/json').send('{oops').expect(400);
    expect(bad.body.error.code).toBe('BAD_REQUEST');
  });

  it('lets the learner choose a provider, and drops back to the server order', async () => {
    h.backup.always('/chat/completions', chat('Local answer?', EVALUATION));
    expect((await c.put('/providers/llm', { provider: 'ollama' }).expect(200)).body.selected.llm).toEqual({ provider: 'ollama', model: null });
    const s = await c.start();
    const reply = (await c.stream(`/sessions/${s.id}/reply`)).find((e) => e.type === 'reply') as { message: { source: string } };
    expect(reply.message.source).toBe('ollama');
    expect((await c.put('/providers/llm', { provider: null })).body.selected.llm).toBeNull();
    expect((await c.post('/providers/llm/custom/test')).body).toMatchObject({ ok: true });
  });

  it('lets the web app read its own recordings and nothing from elsewhere', async () => {
    const policy = (await request(h.app).get('/v1/status')).headers['content-security-policy']!;
    expect(policy).toMatch(/connect-src 'self' blob:(;|$)/);
    expect(policy).toMatch(/script-src 'self'(;|$)/);
  });
});

describe('configuration', () => {
  const base = { NODE_ENV: 'production', DATABASE_URL: 'postgresql://x', DATA_DIR: path.join('/tmp', 'unused') };
  it('refuses to start in production without real secrets', () => {
    expect(() => loadConfig(base)).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ ...base, JWT_SECRET: 'x'.repeat(32) })).toThrow(/PERSONAL_ACCESS_CODE/);
    expect(() => loadConfig({ ...base, JWT_SECRET: 'x'.repeat(32), AUTH_MODE: 'accounts' })).not.toThrow();
  });
});
