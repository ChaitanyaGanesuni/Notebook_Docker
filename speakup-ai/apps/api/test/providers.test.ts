import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { decodeAudio, encodeWav } from '../src/audio/decode';
import { analysePitch } from '../src/audio/pitch';
import { detectSpeech } from '../src/audio/vad';
import { AnthropicLlm } from '../src/providers/anthropic';
import { OpenAiCompatibleLlm, OpenAiCompatibleStt, OpenAiCompatibleTts } from '../src/providers/openaiCompatible';
import { quiet, samples, voice, wav } from './audio';
import { chatStream, FakeUpstream, type Reply } from './fakeUpstream';

const up = new FakeUpstream();
beforeAll(() => up.start());
afterAll(() => up.stop());
afterEach(() => up.reset());
const read = async (it: AsyncIterable<string>) => {
  let s = '';
  for await (const p of it) s += p;
  return s;
};
const ask = { system: 'Be Sam.', messages: [{ role: 'user' as const, content: 'Hi' }] };

describe('chat-completions providers', () => {
  const llm = (timeoutMs = 5000) => new OpenAiCompatibleLlm({ id: 'x', label: 'X', baseUrl: up.url, apiKey: 'k', model: 'm', timeoutMs });

  it('hides reasoning that a model writes into its answer', async () => {
    up.next('/chat/completions', chatStream('<thi', 'nk>They seem shy.</th', 'ink>', 'Hello ', 'there.'));
    expect((await read(llm().stream(ask))).trim()).toBe('Hello there.');
    expect(up.seen[0]!.headers.authorization).toBe('Bearer k');
  });
  it.each([
    ['AUTH', { status: 401 }],
    ['RATE_LIMIT', { status: 429 }],
    ['UNREACHABLE', { status: 502 }],
    ['REJECTED', { status: 400 }],
    ['BAD_OUTPUT', chatStream()],
  ] as [string, Reply][])('reports %s as a typed failure', async (kind, reply) => {
    up.next('/chat/completions', reply);
    await expect(read(llm().stream(ask))).rejects.toMatchObject({ kind });
  });
  it('gives up on a provider that never answers', async () => {
    up.next('/chat/completions', { hang: true });
    await expect(read(llm(300).stream(ask))).rejects.toMatchObject({ kind: 'TIMEOUT' });
  });
  it('reports an unreachable server', async () => {
    await expect(read(new OpenAiCompatibleLlm({ id: 'x', label: 'X', baseUrl: 'http://127.0.0.1:9', model: 'm', timeoutMs: 2000 }).stream(ask))).rejects.toMatchObject({ kind: 'UNREACHABLE' });
  });
});

describe('Claude', () => {
  const claude = () => new AnthropicLlm({ apiKey: 'k', model: 'claude-test', timeoutMs: 5000, baseURL: up.url });
  const event = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const start = event('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-test', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
  const block = (text: string) => event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) + event('content_block_delta', { index: 0, delta: { type: 'text_delta', text } }) + event('content_block_stop', { index: 0 });
  const end = (stop_reason: string) => event('message_delta', { delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: 5 } }) + event('message_stop', {});

  it('streams a reply', async () => {
    up.next('/v1/messages', { sse: [start, block('Hello there.'), end('end_turn')] });
    expect(await read(claude().stream(ask))).toBe('Hello there.');
    expect(JSON.parse(up.seen[0]!.body)).toMatchObject({ model: 'claude-test', stream: true, system: 'Be Sam.', fallbacks: 'default' });
  });
  it('treats a refusal as a failure so another provider can answer', async () => {
    up.next('/v1/messages', { sse: [start, end('refusal')] });
    await expect(read(claude().stream(ask))).rejects.toMatchObject({ kind: 'REJECTED' });
  });
  it('returns validated JSON and reports a bad key', async () => {
    const message = (text: string) => ({ json: { id: 'm', type: 'message', role: 'assistant', model: 'claude-test', content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    const req = { ...ask, name: 'n', schema: z.object({ n: z.number().max(10) }) };
    up.next('/v1/messages', message('{"n":7}'), message('{"n":70}'), { status: 401, json: { type: 'error', error: { type: 'authentication_error', message: 'no' } } });
    expect(await claude().json(req)).toEqual({ n: 7 });
    await expect(claude().json(req)).rejects.toMatchObject({ kind: 'BAD_OUTPUT' });
    await expect(claude().json(req)).rejects.toMatchObject({ kind: 'AUTH' });
  });
});

describe('speech providers', () => {
  it('uploads compact audio and reads word times and confidence', async () => {
    up.next('/audio/transcriptions', { json: { text: ' Um, hello. ', words: [{ word: 'Um', start: 0.1, end: 0.3 }], segments: [{ start: 0, end: 1, avg_logprob: Math.log(0.8) }] } });
    const stt = new OpenAiCompatibleStt({ id: 'x', label: 'X', baseUrl: up.url, apiKey: 'k', model: 'whisper', timeoutMs: 5000, ffmpegPath: 'ffmpeg' });
    const r = await stt.transcribe({ samples: samples([voice(1000)]), durationMs: 1000 });
    expect(r).toMatchObject({ text: 'Um, hello.', words: [{ text: 'Um', startMs: 100, endMs: 300 }] });
    expect(r.confidence).toBeCloseTo(0.8);
    expect(up.seen[0]!.body).toContain('fLaC');
  });
  it('returns speech, and slows it down when asked', async () => {
    up.next('/audio/speech', { bytes: Buffer.alloc(500, 1), type: 'audio/wav' });
    const tts = new OpenAiCompatibleTts({ id: 'x', label: 'X', baseUrl: up.url, model: 'v', voice: 'a', timeoutMs: 5000 });
    expect(await tts.synthesize('Hello', { slow: true })).toMatchObject({ mime: 'audio/wav' });
    expect(JSON.parse(up.seen[0]!.body)).toMatchObject({ input: 'Hello', speed: 0.75 });
  });
});

describe('audio analysis', () => {
  it('finds where speech starts and stops', () => {
    const s = detectSpeech(samples([quiet(800), voice(1500), quiet(1400), voice(1000), quiet(500)]));
    expect(s).toHaveLength(2);
    expect(Math.abs(s[0]!.startMs - 800)).toBeLessThan(80);
    expect(Math.abs(s[1]!.startMs - 3700)).toBeLessThan(80);
  });
  it('hears nothing in silence', () => expect(detectSpeech(samples([quiet(3000)]))).toEqual([]));
  it.each([['RISING', 130, 190], ['FALLING', 210, 150], ['FLAT', 170, 170]] as const)('hears a %s ending', (ending, from, to) => {
    const clip = samples([quiet(200), voice(900, from), voice(500, from, to), quiet(200)]);
    expect(analysePitch(clip, detectSpeech(clip))!.ending).toBe(ending);
  });
  it('decodes what phones and browsers record', async () => {
    const { execFileSync } = await import('node:child_process');
    const source = wav(quiet(300), voice(1200));
    for (const args of [['-c:a', 'libopus', '-f', 'webm'], ['-c:a', 'aac', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4']]) {
      const encoded = execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', ...args, 'pipe:1'], { input: source });
      const { durationMs, samples: out } = await decodeAudio(encoded, 'ffmpeg');
      expect(Math.abs(durationMs - 1500)).toBeLessThan(120);
      expect(detectSpeech(out)).toHaveLength(1);
    }
    expect(encodeWav(new Float32Array(10)).length).toBe(64);
  });
});
