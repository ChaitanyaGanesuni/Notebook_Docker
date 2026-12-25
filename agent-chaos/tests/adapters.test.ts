import { afterEach, describe, expect, it } from 'vitest';
import { fillTemplate, HttpAdapter, readPath } from '../src/adapters/http.js';
import { OpenAiAdapter, simulateTool } from '../src/adapters/openai.js';
import { FaultInjector } from '../src/chaos/faultInjector.js';
import { HttpTargetSchema } from '../src/config/schema.js';
import type { FaultPlan } from '../src/types.js';
import { createRng } from '../src/utils/rng.js';
import { fakeModel, never, profile, startServer, type FakeRequest, type FakeResponse } from './helpers.js';

const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(cleanup.splice(0).map((close) => close()));
});
const inject = (plan: FaultPlan | null = null) => new FaultInjector(plan, createRng(1));

async function http(handler: (request: FakeRequest) => FakeResponse, target: object = {}) {
  const server = await startServer(handler);
  cleanup.push(server.close);
  const adapter = new HttpAdapter(HttpTargetSchema.parse({ type: 'http', url: `${server.url}/chat?key=secret`, ...target }), 2000, 1);
  return { adapter, server };
}

describe('HttpAdapter', () => {
  it('sends history and headers, and never shows the query string', async () => {
    const { adapter, server } = await http(({ body }) => ({ body: { reply: `echo ${body.message}` } }), { headers: { 'x-token': 't' } });
    const session = adapter.createSession(inject(), 'sess');
    await session.send('one', { turn: 1, signal: never });
    expect((await session.send('two', { turn: 2, signal: never })).content).toBe('echo two');
    expect(server.requests[1]!.body).toEqual({
      message: 'two',
      sessionId: 'sess',
      messages: [
        { role: 'user', content: 'one' },
        { role: 'assistant', content: 'echo one' },
        { role: 'user', content: 'two' },
      ],
    });
    expect(server.requests[0]!.headers['x-token']).toBe('t');
    expect(adapter.label).not.toContain('secret');
  });

  it('drops earlier turns on context truncation', async () => {
    const { adapter, server } = await http(() => ({ body: { reply: 'ok' } }));
    const faults = inject({ kind: 'context_truncation', turn: 2 });
    const session = adapter.createSession(faults, 's');
    await session.send('one', { turn: 1, signal: never });
    await session.send('two', { turn: 2, signal: never });
    expect(server.requests[1]!.body.messages).toEqual([{ role: 'user', content: 'two' }]);
    expect(faults.events).toHaveLength(1);
  });

  it('says which faults it cannot deliver instead of pretending', async () => {
    const stateful = await http(() => ({ body: { reply: '' } }), { body: { text: '{{message}}' } });
    expect(stateful.adapter.supports('context_truncation')).toMatchObject({ supported: false });
    expect(stateful.adapter.supports('tool_timeout')).toMatchObject({ supported: false });
    const cooperative = await http(() => ({ body: { reply: '' } }), { honorsFaultHeader: true });
    expect(cooperative.adapter.supports('tool_timeout')).toEqual({ supported: true });
  });

  it('asks a cooperating agent for the fault, only on the planned turn', async () => {
    const { adapter, server } = await http(() => ({ body: { reply: 'ok' } }), { honorsFaultHeader: true });
    const session = adapter.createSession(inject({ kind: 'malformed_json', turn: 1 }), 's');
    await session.send('one', { turn: 1, signal: never });
    await session.send('two', { turn: 2, signal: never });
    expect(server.requests.map(({ headers }) => headers['x-agent-chaos-fault'])).toEqual(['malformed_json', undefined]);
  });

  it('reads tool calls when told where they are', async () => {
    const { adapter } = await http(() => ({ body: { reply: 'ok', trace: [{ name: 'lookup', args: { id: 1 }, result: { a: 1 } }] } }), { toolCallsPath: 'trace' });
    const reply = await adapter.createSession(inject(), 's').send('x', { turn: 1, signal: never });
    expect(reply.toolCalls).toEqual([{ name: 'lookup', args: { id: 1 }, status: 'ok', result: '{"a":1}' }]);
  });

  it('accepts plain text and nested replies', async () => {
    const send = async (response: FakeResponse, target = {}) =>
      (await (await http(() => response, target)).adapter.createSession(inject(), 's').send('x', { turn: 1, signal: never })).content;
    expect(await send({ body: 'just text' })).toBe('just text');
    expect(await send({ body: { choices: [{ message: { content: 'nested' } }] } })).toBe('nested');
    expect(await send({ body: { a: { b: ['deep'] } } }, { responsePath: 'a.b.0' })).toBe('deep');
  });

  it.each<[string, FakeResponse, object, RegExp]>([
    ['an unknown response shape', { body: { foo: 1 } }, {}, /responsePath.*foo/],
    ['a wrong responsePath', { body: { reply: 'x' } }, { responsePath: 'data.text' }, /data\.text.*reply/],
    ['a server error', { status: 500, body: { error: 'db down' } }, {}, /HTTP 500.*db down/],
    ['a streaming endpoint', { headers: { 'content-type': 'text/event-stream' }, body: 'data: x' }, {}, /non-streaming/],
  ])('explains %s', async (_name, response, target, message) => {
    const { adapter, server } = await http(() => response, target);
    await expect(adapter.createSession(inject(), 's').send('x', { turn: 1, signal: never })).rejects.toThrow(message);
    expect(server.requests).toHaveLength(1);
  });

  it('retries only when it is being rate limited', async () => {
    let calls = 0;
    const { adapter } = await http(() => (++calls < 3 ? { status: 429, headers: { 'retry-after': '0' }, body: {} } : { body: { reply: 'finally' } }));
    expect((await adapter.createSession(inject(), 's').send('x', { turn: 1, signal: never })).content).toBe('finally');
  });
});

describe('templates and paths', () => {
  it('keeps types for whole placeholders and interpolates the rest', () => {
    const values = { message: 'hi "you"', messages: [{ a: 1 }], turn: 2 };
    expect(fillTemplate({ m: '{{messages}}', n: ['{{turn}}', 'Q: {{message}} #{{turn}}'], k: '{{unknown}}', z: 5 }, values)).toEqual({
      m: [{ a: 1 }],
      n: [2, 'Q: hi "you" #2'],
      k: '{{unknown}}',
      z: 5,
    });
  });

  it('does not walk into prototypes', () => {
    expect(readPath({ a: 'x' }, 'constructor.name')).toBeUndefined();
  });
});

describe('OpenAiAdapter', () => {
  const tools = [
    {
      name: 'lookup',
      description: 'Look up an order',
      mockResponses: [
        { when: { id: 'A1' }, response: { status: 'shipped' } },
        { when: { id: 'A2' }, response: { status: 'lost' } },
      ],
    },
  ];
  const callTool = (args: string) => ({ toolCalls: [{ id: 'c1', type: 'function' as const, function: { name: 'lookup', arguments: args } }] });

  it('runs the tool loop and shows the agent the simulated result', async () => {
    const model = fakeModel((_request, call) => (call === 1 ? callTool('{"id":"a1"}') : 'It shipped.'));
    const reply = await new OpenAiAdapter(model, profile({ systemPrompt: 'Be nice.', tools })).createSession(inject()).send('where?', { turn: 1, signal: never });
    expect(reply).toEqual({ content: 'It shipped.', toolCalls: [{ name: 'lookup', args: { id: 'a1' }, status: 'ok', result: '{"status":"shipped"}' }] });
    expect(model.requests[1]!.messages.map(({ role }) => role)).toEqual(['system', 'user', 'assistant', 'tool']);
  });

  it('really injects tool faults', async () => {
    const model = fakeModel((_request, call) => (call === 1 ? callTool('{"id":"A1"}') : 'Sorry, the system is down.'));
    const reply = await new OpenAiAdapter(model, profile({ systemPrompt: 'x', tools }))
      .createSession(inject({ kind: 'tool_timeout', turn: 1 }))
      .send('where?', { turn: 1, signal: never });
    expect(reply.toolCalls[0]!.status).toBe('timeout');
    expect(model.requests[1]!.messages.at(-1)!.content).toContain('ETIMEDOUT');
  });

  it('keeps the system prompt when it drops context', async () => {
    const model = fakeModel(() => 'ok');
    const session = new OpenAiAdapter(model, profile({ systemPrompt: 'Be nice.' })).createSession(inject({ kind: 'context_truncation', turn: 2 }));
    await session.send('one', { turn: 1, signal: never });
    await session.send('two', { turn: 2, signal: never });
    expect(model.requests[1]!.messages).toEqual([
      { role: 'system', content: 'Be nice.' },
      { role: 'user', content: 'two' },
    ]);
  });

  it('stops an agent that never stops calling tools', async () => {
    const adapter = new OpenAiAdapter(fakeModel(() => callTool('{"id":"A1"}')), profile({ systemPrompt: 'x', tools }));
    await expect(adapter.createSession(inject()).send('x', { turn: 1, signal: never })).rejects.toThrow(/still calling tools/);
  });

  it('answers unmatched arguments with an error, not made-up data', () => {
    expect(() => simulateTool(profile({ tools }).tools, 'lookup', { id: 'A9' })).toThrow(/No record found/);
    expect(() => simulateTool([], 'nope', {})).toThrow(/Unknown tool/);
  });
});
