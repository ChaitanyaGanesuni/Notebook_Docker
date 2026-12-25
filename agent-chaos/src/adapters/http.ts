import type { FaultInjector } from '../chaos/faultInjector.js';
import type { HttpTarget } from '../config/schema.js';
import { ToolCallRecordSchema, type FaultKind, type ToolCallRecord } from '../types.js';
import { describeUrl, HttpError, requestText } from '../utils/http.js';
import type { AgentAdapter, AgentReply, AgentSession, FaultSupport, TurnContext } from './types.js';

interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

const REPLY_PATHS = [
  'reply',
  'response',
  'message',
  'content',
  'output',
  'answer',
  'text',
  'message.content',
  'data.reply',
  'choices.0.message.content',
];

/** Talks to any agent that accepts a JSON POST and answers with JSON or plain text. */
export class HttpAdapter implements AgentAdapter {
  readonly label: string;
  private readonly sendsHistory: boolean;

  constructor(
    private readonly target: HttpTarget,
    private readonly timeoutMs: number,
    private readonly baseDelayMs?: number,
  ) {
    this.label = describeUrl(target.url);
    this.sendsHistory = JSON.stringify(target.body).includes('{{messages}}');
  }

  supports(fault: FaultKind): FaultSupport {
    if (this.target.honorsFaultHeader) return { supported: true };
    if (fault === 'context_truncation') {
      return this.sendsHistory
        ? { supported: true }
        : { supported: false, reason: 'the agent keeps its own history (target.body has no {{messages}})' };
    }
    return {
      supported: false,
      reason: 'tools run inside your agent; act on the X-Agent-Chaos-Fault header and set target.honorsFaultHeader',
    };
  }

  createSession(faults: FaultInjector, sessionId: string): AgentSession {
    let history: HistoryMessage[] = [];
    return {
      send: async (message, context) => {
        const headers: Record<string, string> = { ...this.target.headers };
        if (this.target.honorsFaultHeader) {
          const fault = faults.requestCooperativeFault(context.turn);
          if (fault) headers['x-agent-chaos-fault'] = fault;
          if (fault === 'context_truncation') history = [];
        } else if (faults.shouldTruncateContext(context.turn)) {
          history = [];
        }

        const messages: HistoryMessage[] = [...history, { role: 'user', content: message }];
        const reply = await this.post(
          fillTemplate(this.target.body, { message, messages, sessionId, turn: context.turn }),
          headers,
          context,
        );
        history = [...messages, { role: 'assistant', content: reply.content }];
        return reply;
      },
    };
  }

  private async post(body: unknown, headers: Record<string, string>, context: TurnContext): Promise<AgentReply> {
    const { text, contentType } = await requestText({
      url: this.target.url,
      headers,
      body,
      signal: context.signal,
      timeoutMs: this.timeoutMs,
      // Only back off when our own load caused the refusal. Other failures are the agent's to own.
      maxRetries: 3,
      shouldRetry: (error) => error instanceof HttpError && error.status === 429,
      ...(this.baseDelayMs !== undefined && { baseDelayMs: this.baseDelayMs }),
    });
    if (contentType.includes('text/event-stream')) {
      throw new Error('the endpoint returned an event stream; agent-chaos needs a non-streaming response');
    }

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      if (contentType.includes('json') || this.target.responsePath) throw new Error('the endpoint returned invalid JSON');
      return { content: text, toolCalls: [] };
    }
    return { content: this.readReply(json), toolCalls: this.readToolCalls(json) };
  }

  private readReply(json: unknown): string {
    if (typeof json === 'string') return json;
    const paths = this.target.responsePath ? [this.target.responsePath] : REPLY_PATHS;
    for (const path of paths) {
      const value = readPath(json, path);
      if (typeof value === 'string') return value;
    }
    const keys = typeof json === 'object' && json !== null ? Object.keys(json).slice(0, 8).join(', ') : typeof json;
    throw new Error(
      this.target.responsePath
        ? `no text at responsePath "${this.target.responsePath}" (top-level keys: ${keys})`
        : `could not find the reply text; set target.responsePath (top-level keys: ${keys})`,
    );
  }

  private readToolCalls(json: unknown): ToolCallRecord[] {
    if (!this.target.toolCallsPath) return [];
    const value = readPath(json, this.target.toolCallsPath);
    if (!Array.isArray(value)) return [];
    return value.map((entry) => {
      const raw = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>;
      const parsed = ToolCallRecordSchema.safeParse({
        name: raw.name,
        args: raw.args ?? {},
        status: raw.status ?? 'ok',
        result: typeof raw.result === 'string' ? raw.result : JSON.stringify(raw.result ?? null),
      });
      if (!parsed.success) {
        throw new Error(`entries at toolCallsPath "${this.target.toolCallsPath}" must look like { name, args, status, result }`);
      }
      return parsed.data;
    });
  }
}

export function readPath(value: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => {
    if (typeof current !== 'object' || current === null || !Object.hasOwn(current, key)) return undefined;
    return (current as Record<string, unknown>)[key];
  }, value);
}

/** A string that is exactly one placeholder keeps the value's type. Otherwise it is interpolated. */
export function fillTemplate(template: unknown, values: Record<string, unknown>): unknown {
  if (typeof template === 'string') {
    const whole = /^\{\{(\w+)\}\}$/.exec(template);
    if (whole && Object.hasOwn(values, whole[1]!)) return values[whole[1]!];
    return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
      if (!Object.hasOwn(values, key)) return match;
      const value = values[key];
      return typeof value === 'string' ? value : JSON.stringify(value);
    });
  }
  if (Array.isArray(template)) return template.map((item) => fillTemplate(item, values));
  if (typeof template === 'object' && template !== null) {
    return Object.fromEntries(Object.entries(template).map(([key, value]) => [key, fillTemplate(value, values)]));
  }
  return template;
}
