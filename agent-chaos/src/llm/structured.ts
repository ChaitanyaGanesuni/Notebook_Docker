import { z } from 'zod';
import { HttpError } from '../utils/http.js';
import { truncate } from '../utils/text.js';
import type { ChatMessage, ChatModel } from './client.js';

/** Raised when a model keeps returning output that does not match the schema. */
export class StructuredOutputError extends Error {
  override name = 'StructuredOutputError';
}

type FormatMode = 'json_schema' | 'json_object' | 'none';
const MODES: readonly FormatMode[] = ['json_schema', 'json_object', 'none'];

/** The strictest mode each client has accepted so far, so unsupported modes are only tried once. */
const acceptedMode = new WeakMap<ChatModel, FormatMode>();

/**
 * Asks for JSON matching `schema` and never returns anything that fails validation.
 * Uses strict schema mode where the provider supports it, falls back where it does not, and feeds
 * validation errors back to the model for a bounded number of repair attempts.
 */
export async function completeStructured<S extends z.ZodType>(
  model: ChatModel,
  options: {
    schema: S;
    name: string;
    messages: ChatMessage[];
    signal: AbortSignal;
    /** Extra semantic check. Return a message to reject the value and ask for a repair. */
    validate?: (value: z.infer<S>) => string | null;
    attempts?: number;
  },
): Promise<z.infer<S>> {
  const { schema, name, signal, validate, attempts = 3 } = options;
  const jsonSchema = z.toJSONSchema(schema, { target: 'draft-7' });
  delete jsonSchema.$schema;

  const messages: ChatMessage[] = [
    ...options.messages,
    { role: 'user', content: `Reply with only a JSON object that matches this JSON Schema:\n${JSON.stringify(jsonSchema)}` },
  ];
  let problem = 'no attempts were made';

  for (let attempt = 0; attempt < attempts; attempt++) {
    const reply = await chatWithBestFormat(model, messages, name, jsonSchema, signal);
    if (reply.finishReason === 'length') {
      problem = 'the reply was cut off by the output token limit';
    } else {
      const json = extractJson(reply.content);
      if (json === undefined) {
        problem = 'the reply was not valid JSON';
      } else {
        const parsed = schema.safeParse(json);
        const rejected = parsed.success ? (validate?.(parsed.data) ?? null) : z.prettifyError(parsed.error);
        if (parsed.success && rejected === null) return parsed.data;
        problem = rejected ?? 'the reply did not match the schema';
      }
    }
    messages.push(
      { role: 'assistant', content: truncate(reply.content || '(empty)', 4000) },
      { role: 'user', content: `That reply was rejected: ${problem}\nReply again with only the corrected JSON object.` },
    );
  }
  throw new StructuredOutputError(`${model.label} did not return valid ${name} after ${attempts} attempts: ${problem}`);
}

async function chatWithBestFormat(
  model: ChatModel,
  messages: ChatMessage[],
  name: string,
  jsonSchema: unknown,
  signal: AbortSignal,
) {
  let index = MODES.indexOf(acceptedMode.get(model) ?? 'json_schema');
  for (;;) {
    const mode = MODES[index]!;
    try {
      const reply = await model.chat({ messages, signal, ...formatFor(mode, name, jsonSchema) });
      acceptedMode.set(model, mode);
      return reply;
    } catch (error) {
      const unsupported = error instanceof HttpError && [400, 404, 422, 501].includes(error.status);
      if (!unsupported || index >= MODES.length - 1) throw error;
      index += 1;
    }
  }
}

function formatFor(mode: FormatMode, name: string, schema: unknown): { responseFormat?: unknown } {
  if (mode === 'json_schema') {
    return { responseFormat: { type: 'json_schema', json_schema: { name, strict: true, schema } } };
  }
  return mode === 'json_object' ? { responseFormat: { type: 'json_object' } } : {};
}

/** Pulls the first complete JSON object out of a reply that may include prose or code fences. */
export function extractJson(text: string): unknown {
  const direct = parse(text.trim());
  if (direct !== undefined) return direct;
  for (let start = text.indexOf('{'); start !== -1; start = text.indexOf('{', start + 1)) {
    const end = findObjectEnd(text, start);
    if (end === -1) continue;
    const candidate = parse(text.slice(start, end + 1));
    if (candidate !== undefined) return candidate;
  }
  return undefined;
}

function findObjectEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (char === '\\') i++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) return i;
  }
  return -1;
}

function parse(text: string): unknown {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? value : undefined;
  } catch {
    return undefined;
  }
}
