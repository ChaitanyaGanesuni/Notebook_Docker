import { z } from 'zod';
import type { LlmConnection } from '../config/load.js';
import { HttpError, requestText } from '../utils/http.js';
import { truncate } from '../utils/text.js';

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export interface ChatRequest {
  messages: ChatMessage[];
  tools?: unknown[];
  responseFormat?: unknown;
  signal: AbortSignal;
}

export interface ChatReply {
  content: string;
  toolCalls: ToolCall[];
  finishReason: string | null;
}

export interface Usage {
  calls: number;
  inputTokens: number;
  outputTokens: number;
}

/** The part of the client the rest of the app depends on. Tests supply their own. */
export interface ChatModel {
  readonly label: string;
  chat(request: ChatRequest): Promise<ChatReply>;
}

// Providers differ in what they add or leave out, so only the fields we read are validated.
const CompletionSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z
            .array(
              z.object({
                id: z.string().nullish(),
                function: z.object({ name: z.string(), arguments: z.union([z.string(), z.record(z.string(), z.unknown())]).nullish() }),
              }),
            )
            .nullish(),
        }),
      }),
    )
    .min(1),
  usage: z.object({ prompt_tokens: z.number().nullish(), completion_tokens: z.number().nullish() }).nullish(),
});

const RETRYABLE = new Set([408, 409, 425, 429, 500, 502, 503, 504, 529]);

/** Minimal client for any OpenAI-compatible chat completions endpoint. */
export class ChatClient implements ChatModel {
  readonly usage: Usage = { calls: 0, inputTokens: 0, outputTokens: 0 };
  readonly label: string;

  constructor(
    private readonly connection: LlmConnection,
    private readonly baseDelayMs?: number,
  ) {
    this.label = `${connection.model} (${connection.provider})`;
  }

  async chat(request: ChatRequest): Promise<ChatReply> {
    const { baseUrl, apiKey, model, temperature, timeoutMs, maxRetries } = this.connection;
    const { text } = await requestText({
      url: `${baseUrl}/chat/completions`,
      headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {},
      body: {
        model,
        messages: request.messages,
        ...(temperature !== undefined && { temperature }),
        ...(request.tools?.length && { tools: request.tools }),
        ...(request.responseFormat !== undefined && { response_format: request.responseFormat }),
      },
      signal: request.signal,
      timeoutMs,
      maxRetries,
      shouldRetry: (error) => !(error instanceof HttpError) || RETRYABLE.has(error.status),
      ...(this.baseDelayMs !== undefined && { baseDelayMs: this.baseDelayMs }),
    });

    const parsed = CompletionSchema.safeParse(tryParseJson(text));
    if (!parsed.success) {
      throw new Error(`${this.label} did not return a chat completion: ${truncate(text.replace(/\s+/g, ' '), 200)}`);
    }
    this.usage.calls += 1;
    this.usage.inputTokens += parsed.data.usage?.prompt_tokens ?? 0;
    this.usage.outputTokens += parsed.data.usage?.completion_tokens ?? 0;

    const choice = parsed.data.choices[0]!;
    return {
      content: choice.message.content ?? '',
      finishReason: choice.finish_reason ?? null,
      toolCalls: (choice.message.tool_calls ?? []).map((call, index) => ({
        id: call.id || `call_${index}`,
        type: 'function',
        function: {
          name: call.function.name,
          arguments:
            typeof call.function.arguments === 'string'
              ? call.function.arguments
              : JSON.stringify(call.function.arguments ?? {}),
        },
      })),
    };
  }
}

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
