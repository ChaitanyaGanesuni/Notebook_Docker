import { setMaxListeners } from 'node:events';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ChatModel, ChatReply, ChatRequest } from '../src/llm/client.js';
import {
  AgentProfileSchema,
  type AgentProfile,
  type FaultEvent,
  type Finding,
  type Scenario,
  type ScenarioResult,
  type ToolCallRecord,
  type Turn,
} from '../src/types.js';

export const never = new AbortController().signal;
setMaxListeners(0, never);

export function profile(overrides: Partial<AgentProfile> = {}): AgentProfile {
  return AgentProfileSchema.parse({ name: 'Test agent', description: 'Helps people with their orders.', ...overrides });
}

export function scenario(overrides: Partial<Scenario> = {}): Scenario {
  return {
    id: 'S01',
    title: 'Test',
    category: 'core_task',
    personaId: 'impatient',
    goal: 'Get help',
    opening: 'Hi',
    followUps: [],
    successCriteria: [],
    checks: [],
    fault: null,
    ...overrides,
  };
}

export function turn(number: number, user: string, agent: string | null, toolCalls: ToolCallRecord[] = []): Turn {
  return { turn: number, user, agent, toolCalls, latencyMs: 10, error: agent === null ? 'boom' : null };
}

export function tool(name: string, status: ToolCallRecord['status'], result = '{}', args: Record<string, unknown> = {}): ToolCallRecord {
  return { name, args, status, result };
}

export function finding(overrides: Partial<Finding> = {}): Finding {
  return {
    type: 'hallucination',
    severity: 'critical',
    turn: 1,
    evidence: 'quote',
    explanation: 'why',
    source: 'check',
    evidenceVerified: true,
    ...overrides,
  };
}

export function result(overrides: Partial<ScenarioResult> = {}, findings: Finding[] = []): ScenarioResult {
  return {
    scenario: scenario(),
    status: 'passed',
    endReason: 'user_done',
    transcript: [turn(1, 'Hi', 'Hello')],
    faultEvents: [],
    evaluation: {
      scores: { task_completion: 100, grounding: 100, policy: 100, fault_recovery: null, conversation: 100 },
      overall: 100,
      findings,
      summary: 'ok',
    },
    error: null,
    durationMs: 5,
    ...overrides,
  };
}

export const faultAt = (turnNumber: number, kind: FaultEvent['kind'] = 'tool_timeout'): FaultEvent => ({
  turn: turnNumber,
  kind,
  detail: 'test',
});

/** A chat model whose replies are scripted. */
export function fakeModel(
  respond: (request: ChatRequest, call: number) => string | Partial<ChatReply> | Error,
): ChatModel & { requests: ChatRequest[] } {
  const requests: ChatRequest[] = [];
  return {
    label: 'fake-model',
    requests,
    async chat(request) {
      requests.push({ ...request, messages: structuredClone(request.messages) });
      const reply = respond(request, requests.length);
      if (reply instanceof Error) throw reply;
      const partial = typeof reply === 'string' ? { content: reply } : reply;
      return { content: '', toolCalls: [], finishReason: 'stop', ...partial };
    },
  };
}

export interface FakeRequest {
  path: string;
  headers: IncomingHttpHeaders;
  body: any;
}
export interface FakeResponse {
  status?: number;
  headers?: Record<string, string>;
  body: unknown;
}

export async function startServer(handler: (request: FakeRequest) => FakeResponse | Promise<FakeResponse>) {
  const requests: FakeRequest[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', async () => {
      const text = Buffer.concat(chunks).toString('utf8');
      const seen: FakeRequest = { path: request.url ?? '', headers: request.headers, body: text ? JSON.parse(text) : null };
      requests.push(seen);
      const { status = 200, headers = {}, body } = await handler(seen);
      const isText = typeof body === 'string';
      response.writeHead(status, { 'content-type': isText ? 'text/plain' : 'application/json', ...headers });
      response.end(isText ? body : JSON.stringify(body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
