import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { CreateSessionBody, FinishDto, MeDto, MessageDto, SessionDto, StreamEvent } from '@speakup/shared';
import type { Express } from 'express';
import request, { type Response, type Test } from 'supertest';
import { createApp } from '../src/app';
import { AudioStore } from '../src/audio/store';
import { loadConfig } from '../src/config';
import { createDb, type Db } from '../src/db';
import type { Deps } from '../src/deps';
import { AzurePronunciation } from '../src/providers/azurePronunciation';
import { buildProviders } from '../src/providers/registry';
import { FakeUpstream } from './fakeUpstream';
import { TEST_DATABASE_URL } from './globalSetup';

export const EVALUATION = {
  scores: { clarity: 72, grammar: 58, vocabulary: 66, sentenceConstruction: 61 },
  summary: 'You explained the problem clearly. Next, use the past tense for things that are finished.',
  didWell: ['You named the exact cause of the delay.'],
  toImprove: ['Use the past tense for yesterday.'],
  mistakes: [
    { said: 'yesterday I go to the office', better: 'yesterday I went to the office', why: 'Yesterday needs the past tense.' },
    { said: 'she have not told to me nothing', better: 'she has not told me anything', why: 'Invented by the model.' },
  ],
  betterExpressions: [{ said: 'the consumer is slow', natural: 'the consumer is lagging behind' }],
  words: [
    { term: 'Bottleneck', meaning: 'The part that slows everything down.', example: 'The database was the bottleneck.' },
    { term: 'grammar issues', meaning: 'mistakes', example: 'The learner often makes errors.' },
  ],
  nextChallenge: 'Tell the same story again in the past tense.',
};
export const SPOKEN = 'So yesterday I go to the office and I checked the logs because the consumer is slow and we have a problem with the database connection pool in production';

export interface Harness {
  app: Express;
  deps: Deps;
  db: Db;
  main: FakeUpstream;
  backup: FakeUpstream;
  close(): Promise<void>;
}

export async function harness(env: Record<string, string> = {}, o: { azure?: boolean } = {}): Promise<Harness> {
  const main = await new FakeUpstream().start();
  const backup = await new FakeUpstream().start();
  const dir = await mkdtemp(path.join(tmpdir(), 'speakup-test-'));
  const config = loadConfig({
    NODE_ENV: 'test', DATABASE_URL: TEST_DATABASE_URL, DATA_DIR: dir, AI_TIMEOUT_MS: '5000', PERSONAL_NAME: 'Asha',
    LLM_BASE_URL: main.url, LLM_MODEL: 'main-model', LLM_API_KEY: 'secret-main-key', STT_BASE_URL: main.url, STT_MODEL: 'whisper', STT_API_KEY: 'secret-stt-key',
    OLLAMA_BASE_URL: backup.url, OLLAMA_MODEL: 'backup-model', ...env,
  });
  const db = createDb(config.DATABASE_URL);
  await db.user.deleteMany();
  const providers = buildProviders(config);
  if (o.azure) providers.pronunciation = [new AzurePronunciation({ key: 'secret-azure-key', region: 'test', timeoutMs: 5000, baseUrl: main.url })];
  const deps: Deps = { config, db, providers, audio: new AudioStore(config.audioDir) };
  return {
    app: createApp(deps), deps, db, main, backup,
    async close() {
      await Promise.all([main.stop(), backup.stop(), db.$disconnect(), rm(dir, { recursive: true, force: true })]);
    },
  };
}

export class Client {
  token = '';
  constructor(readonly app: Express) {}
  static async personal(app: Express, consent = true): Promise<Client> {
    const c = new Client(app);
    c.token = (await request(app).post('/v1/auth/personal').send({}).expect(200)).body.token;
    if (consent) await c.patch('/me', { consent: true, timezone: 'Asia/Kolkata' });
    return c;
  }
  private auth = (t: Test) => (this.token ? t.set('Authorization', `Bearer ${this.token}`) : t);
  get = (p: string) => this.auth(request(this.app).get(`/v1${p}`));
  del = (p: string) => this.auth(request(this.app).delete(`/v1${p}`));
  post = (p: string, body: object = {}) => this.auth(request(this.app).post(`/v1${p}`)).send(body);
  put = (p: string, body: object) => this.auth(request(this.app).put(`/v1${p}`)).send(body);
  async patch(p: string, body: object): Promise<MeDto> {
    return (await this.auth(request(this.app).patch(`/v1${p}`)).send(body).expect(200)).body;
  }
  async start(body: Partial<CreateSessionBody> = {}): Promise<SessionDto> {
    return (await this.post('/sessions', { mode: 'WORKPLACE', subjectKey: 'incident', ...body }).expect(201)).body;
  }
  upload(p: string, fields: Record<string, string>, audio?: Buffer, mime = 'audio/wav'): Test {
    const t = this.auth(request(this.app).post(`/v1${p}`)).buffer(true).parse(text);
    for (const [k, v] of Object.entries(fields)) t.field(k, v);
    if (audio) t.attach('audio', audio, { filename: 'clip.wav', contentType: mime });
    return t;
  }
  async turn(id: string, fields: Record<string, string>, audio?: Buffer): Promise<StreamEvent[]> {
    return events((await this.upload(`/sessions/${id}/turns`, fields, audio).expect(200)).body);
  }
  async stream(p: string, body: object = {}): Promise<StreamEvent[]> {
    return events((await this.post(p, body).buffer(true).parse(text).expect(200)).body);
  }
  async finish(id: string, body: object = {}): Promise<FinishDto> {
    const all = await this.stream(`/sessions/${id}/finish`, body);
    const done = all.find((e) => e.type === 'finished');
    if (!done || done.type !== 'finished') throw new Error(`not finished: ${JSON.stringify(all)}`);
    return done.result;
  }
}

const text = (res: Response, done: (e: Error | null, body: string) => void): void => {
  let s = '';
  res.on('data', (c: Buffer) => (s += c.toString()));
  res.on('end', () => done(null, s));
};
export const events = (body: string): StreamEvent[] => body.trim().split('\n').map((l) => JSON.parse(l) as StreamEvent);
export const find = <T extends StreamEvent['type']>(all: StreamEvent[], type: T) => all.find((e): e is Extract<StreamEvent, { type: T }> => e.type === type);
export const heard = (all: StreamEvent[]): MessageDto => find(all, 'transcript')!.message;
export const transcription = (t: string) => ({ json: { text: t, words: t.split(' ').map((word, i) => ({ word, start: i * 0.3, end: i * 0.3 + 0.25 })), segments: [{ start: 0, end: 5, avg_logprob: -0.2 }] } });
