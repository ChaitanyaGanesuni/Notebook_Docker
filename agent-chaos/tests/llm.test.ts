import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ChatClient } from '../src/llm/client.js';
import { completeStructured, extractJson, StructuredOutputError } from '../src/llm/structured.js';
import { HttpError } from '../src/utils/http.js';
import { fakeModel, never, startServer, type FakeRequest, type FakeResponse } from './helpers.js';

const Schema = z.object({ score: z.int().min(0).max(100) });
const ask = (model: Parameters<typeof completeStructured>[0], extra = {}) =>
  completeStructured(model, { schema: Schema, name: 'verdict', messages: [{ role: 'user', content: 'go' }], signal: never, ...extra });

describe('extractJson', () => {
  it.each([
    ['plain', '{"a":1}', { a: 1 }],
    ['fenced', '```json\n{"a":1}\n```', { a: 1 }],
    ['wrapped in prose', 'Here you go: {"a":{"b":"}"}} hope that helps {x}', { a: { b: '}' } }],
    ['after a stray brace', 'set {x} then {"a":"\\"{"}', { a: '"{' }],
    ['missing', 'no json here', undefined],
    ['a bare number', '42', undefined],
  ])('handles JSON that is %s', (_name, text, expected) => {
    expect(extractJson(text)).toEqual(expected);
  });
});

describe('completeStructured', () => {
  it('feeds validation errors back until the reply is valid', async () => {
    const model = fakeModel((_request, call) => ['oops', '{"score": 900}', '{"score": 90}'][call - 1]!);
    expect(await ask(model)).toEqual({ score: 90 });
    expect(model.requests[1]!.messages.at(-1)!.content).toContain('not valid JSON');
    expect(model.requests[2]!.messages.at(-1)!.content).toContain('score');
  });

  it('gives up with a clear error instead of returning something invalid', async () => {
    await expect(ask(fakeModel(() => '{"score":"high"}'))).rejects.toThrow(StructuredOutputError);
    await expect(ask(fakeModel(() => ({ content: '{"score":1', finishReason: 'length' })))).rejects.toThrow(/output token limit/);
  });

  it('runs the extra validation', async () => {
    const model = fakeModel((_request, call) => `{"score": ${call}}`);
    expect(await ask(model, { validate: ({ score }: { score: number }) => (score < 2 ? 'too low' : null) })).toEqual({ score: 2 });
  });

  it('steps down to simpler formats once, then remembers what works', async () => {
    const model = fakeModel(({ responseFormat }) => (responseFormat ? new HttpError(400, 'response_format not supported', 'x') : '{"score":1}'));
    await ask(model);
    await ask(model);
    expect(model.requests.map(({ responseFormat }) => (responseFormat as { type: string } | undefined)?.type)).toEqual(['json_schema', 'json_object', undefined, undefined]);
  });

  it('does not mistake an auth failure for a format problem', async () => {
    const model = fakeModel(() => new HttpError(401, 'bad key', 'x'));
    await expect(ask(model)).rejects.toThrow(/401/);
    expect(model.requests).toHaveLength(1);
  });
});

describe('ChatClient', () => {
  let close: (() => Promise<void>) | undefined;
  afterEach(() => close?.());
  const client = async (handler: (request: FakeRequest) => FakeResponse, extra = {}) => {
    const server = await startServer(handler);
    close = server.close;
    const connection = { provider: 'custom' as const, model: 'm', baseUrl: `${server.url}/v1`, apiKey: 'k', timeoutMs: 1000, maxRetries: 2, ...extra };
    return { server, client: new ChatClient(connection, 1) };
  };
  const completion = { choices: [{ finish_reason: 'stop', message: { content: 'hi' } }], usage: { prompt_tokens: 5, completion_tokens: 2 } };
  const messages = [{ role: 'user' as const, content: 'x' }];

  it('retries overloads, counts usage, and only sends what was configured', async () => {
    let calls = 0;
    const { client: chat, server } = await client(() => (++calls === 1 ? { status: 503, body: {} } : { body: completion }));
    expect((await chat.chat({ messages, signal: never })).content).toBe('hi');
    expect(chat.usage).toEqual({ calls: 1, inputTokens: 5, outputTokens: 2 });
    expect(server.requests[1]!.path).toBe('/v1/chat/completions');
    expect(server.requests[1]!.headers.authorization).toBe('Bearer k');
    // Some models reject temperature, so it must stay out unless the user asked for it.
    expect(Object.keys(server.requests[1]!.body)).toEqual(['model', 'messages']);
  });

  it('does not retry a bad request', async () => {
    const { client: chat, server } = await client(() => ({ status: 400, body: { error: 'nope' } }));
    await expect(chat.chat({ messages, signal: never })).rejects.toThrow(/400.*nope/);
    expect(server.requests).toHaveLength(1);
  });

  it('explains a reply that is not a completion', async () => {
    const { client: chat } = await client(() => ({ body: { hello: 'world' } }));
    await expect(chat.chat({ messages, signal: never })).rejects.toThrow(/did not return a chat completion/);
  });
});
