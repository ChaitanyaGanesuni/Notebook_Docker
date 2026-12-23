import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { z } from 'zod';
import { providerError } from './http';
import { ProviderError, type ChatRequest, type LlmProvider } from './types';

/** On a safety decline the API re-runs the request on another model inside the same call. */
const FALLBACK = { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } as const;

export class AnthropicLlm implements LlmProvider {
  readonly id = 'anthropic';
  readonly label = 'Claude (Anthropic)';
  readonly runsOn = 'THIRD_PARTY' as const;
  private readonly client: Anthropic;

  constructor(o: { apiKey: string; model: string; timeoutMs: number; baseURL?: string }) {
    this.model = o.model;
    this.client = new Anthropic({ apiKey: o.apiKey, timeout: o.timeoutMs, maxRetries: 1, ...(o.baseURL ? { baseURL: o.baseURL } : {}) });
  }
  readonly model: string;

  async *stream(req: ChatRequest): AsyncIterable<string> {
    try {
      const stream = this.client.beta.messages.stream({
        ...FALLBACK,
        betas: [...FALLBACK.betas],
        model: req.model ?? this.model,
        // Spoken replies are short; the allowance is mostly for thinking.
        max_tokens: 8000,
        output_config: { effort: 'low' },
        cache_control: { type: 'ephemeral' },
        system: req.system,
        messages: startWithUser(req.messages),
      });
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') yield event.delta.text;
      }
      if ((await stream.finalMessage()).stop_reason === 'refusal') throw providerError(this.id, this.label, 'REJECTED');
    } catch (err) {
      throw this.translate(err);
    }
  }

  async json<S extends z.ZodType>(req: ChatRequest & { name: string; schema: S }): Promise<z.output<S>> {
    try {
      const res = await this.client.beta.messages.parse({
        ...FALLBACK,
        betas: [...FALLBACK.betas],
        model: req.model ?? this.model,
        max_tokens: 16000,
        output_config: { effort: 'medium', format: zodOutputFormat(req.schema) },
        system: req.system,
        messages: startWithUser(req.messages),
      });
      if (res.stop_reason !== 'end_turn' || res.parsed_output == null) throw providerError(this.id, this.label, 'BAD_OUTPUT');
      // The API enforces structure; number ranges and lengths are checked here.
      return req.schema.parse(res.parsed_output);
    } catch (err) {
      throw this.translate(err);
    }
  }

  private translate(err: unknown): ProviderError {
    if (err instanceof ProviderError) return err;
    const kind =
      err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError ? 'AUTH'
      : err instanceof Anthropic.RateLimitError ? 'RATE_LIMIT'
      : err instanceof Anthropic.APIConnectionTimeoutError ? 'TIMEOUT'
      : err instanceof Anthropic.APIConnectionError || err instanceof Anthropic.InternalServerError ? 'UNREACHABLE'
      : err instanceof Anthropic.APIError ? 'REJECTED'
      : 'BAD_OUTPUT';
    console.warn(`[anthropic] ${kind}`);
    return providerError(this.id, this.label, kind);
  }
}

/** The API requires a user message first; our dialogues are opened by the coach. */
const startWithUser = (messages: ChatRequest['messages']) => (messages[0]?.role === 'user' ? messages : [{ role: 'user' as const, content: '(The conversation begins.)' }, ...messages]);
