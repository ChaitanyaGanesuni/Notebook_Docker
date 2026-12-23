import type { PronunciationDto } from '@speakup/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { quiet, voice, wav } from './audio';
import { Client, harness, transcription, type Harness } from './harness';

const AZURE = '/speech/recognition/conversation/cognitiveservices/v1';
let h: Harness;
let c: Client;
const clip = () => wav(quiet(200), voice(900, 130), voice(500, 130, 190), quiet(200));
const assess = async (fields: Record<string, string>, audio = clip()) => JSON.parse((await c.upload('/pronunciation/assess', fields, audio).expect(200)).body) as PronunciationDto;

describe('without a pronunciation service', () => {
  beforeAll(async () => {
    h = await harness();
  });
  afterAll(() => h.close());
  beforeEach(async () => {
    await h.db.user.deleteMany();
    h.main.reset();
    c = await Client.personal(h.app);
  });

  it('reports which words were recognised, and claims no accuracy score', async () => {
    h.main.always('/audio/transcriptions', transcription('I sink about three things'));
    const r = await assess({ text: 'I *think* about *three* things.', setKey: 'th' });
    expect(r).toMatchObject({ validated: false, accuracy: null, provider: 'custom', recognised: 80 });
    expect(r.words.find((w) => w.word === 'think')).toMatchObject({ verdict: 'DIFFERENT', heardAs: 'sink' });
    expect((await c.get('/pronunciation/focus')).body).toMatchObject({ words: ['think'], assessor: null });
  });

  it('describes the melody of a phrase and skips it for a single word', async () => {
    h.main.always('/audio/transcriptions', transcription('Are you ready'));
    expect((await assess({ text: 'Are you ready?' })).intonation).toMatchObject({ ending: 'RISING' });
    h.main.always('/audio/transcriptions', transcription('think'));
    expect((await assess({ text: 'think' })).intonation).toBeNull();
  });

  it('refuses silence and explains when nothing can check the recording', async () => {
    await c.upload('/pronunciation/assess', { text: 'think' }, wav(quiet(1500))).expect(422);
    h.main.always('/audio/transcriptions', { status: 500, text: 'down' });
    await c.upload('/pronunciation/assess', { text: 'think' }, clip()).expect(503);
    expect((await assess({ text: 'think', clientTranscript: 'think' })).provider).toBe('device');
  });
});

describe('with Azure pronunciation assessment', () => {
  beforeAll(async () => {
    h = await harness({}, { azure: true });
  });
  afterAll(() => h.close());
  beforeEach(async () => {
    await h.db.user.deleteMany();
    h.main.reset();
    c = await Client.personal(h.app);
  });

  it('sends the reference text and returns phoneme scores', async () => {
    h.main.always(AZURE, { json: { RecognitionStatus: 'Success', DisplayText: 'I think.', NBest: [{ Display: 'I think.', AccuracyScore: 81.4, FluencyScore: 90, CompletenessScore: 100, PronScore: 84, Words: [{ Word: 'i', AccuracyScore: 98, ErrorType: 'None', Phonemes: [{ Phoneme: 'ay', AccuracyScore: 98 }] }, { Word: 'think', AccuracyScore: 44, ErrorType: 'Mispronunciation', Phonemes: [{ Phoneme: 'th', AccuracyScore: 21 }, { Phoneme: 'ih', AccuracyScore: 80 }] }] }] } });
    const r = await assess({ text: 'I *think*.', setKey: 'th' });
    expect(r).toMatchObject({ validated: true, accuracy: 81, provider: 'azure' });
    expect(r.words[1]).toMatchObject({ verdict: 'DIFFERENT', accuracy: 44, phonemes: [{ symbol: 'th', accuracy: 21 }, { symbol: 'ih', accuracy: 80 }] });
    const seen = h.main.seen[0]!;
    expect(JSON.parse(Buffer.from(seen.headers['pronunciation-assessment'] as string, 'base64').toString())).toMatchObject({ ReferenceText: 'I think.', Granularity: 'Phoneme' });
    expect(seen.headers['ocp-apim-subscription-key']).toBe('secret-azure-key');
  });

  it('falls back to recognition, and says the result is not validated, when Azure fails', async () => {
    h.main.always(AZURE, { status: 401, text: 'no' });
    h.main.always('/audio/transcriptions', transcription('I think'));
    expect(await assess({ text: 'I think.' })).toMatchObject({ validated: false, accuracy: null, provider: 'custom' });
  });
});
