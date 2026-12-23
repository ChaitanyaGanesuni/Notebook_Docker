import type { TimedWord } from '@speakup/shared';
import { z } from 'zod';
import { encodeFlac, type DecodedAudio } from '../audio/decode';
import { callProvider, providerError } from './http';
import { extractJson, sseData, withoutThinking } from './text';
import { ProviderError, type ChatRequest, type LlmProvider, type ProviderInfo, type Speech, type SttProvider, type Transcript, type TtsProvider } from './types';

export interface EndpointOptions {
  id: string;
  label: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
  timeoutMs: number;
  runsOn?: ProviderInfo['runsOn'];
}

const headers = (o: EndpointOptions): Record<string, string> => (o.apiKey ? { Authorization: `Bearer ${o.apiKey}` } : {});
const url = (o: EndpointOptions, path: string) => `${o.baseUrl.replace(/\/+$/, '')}${path}`;

type JsonMode = 'json_schema' | 'json_object' | 'prompt';
const MODES: readonly JsonMode[] = ['json_schema', 'json_object', 'prompt'];

/** Groq, Gemini, OpenAI, OpenRouter, Ollama, llama.cpp and anything else that speaks the chat-completions format. */
export class OpenAiCompatibleLlm implements LlmProvider {
  readonly id: string;
  readonly label: string;
  readonly model: string;
  readonly runsOn: ProviderInfo['runsOn'];
  /** The strongest JSON mode this server has accepted; learned on first use. */
  private jsonMode: JsonMode = 'json_schema';

  constructor(private readonly o: EndpointOptions) {
    this.id = o.id;
    this.label = o.label;
    this.model = o.model;
    this.runsOn = o.runsOn ?? 'THIRD_PARTY';
  }

  private post(body: object): Promise<Response> {
    return callProvider(this, url(this.o, '/chat/completions'), { method: 'POST', headers: { ...headers(this.o), 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, this.o.timeoutMs);
  }

  private body(req: ChatRequest) {
    return {
      model: req.model ?? this.model,
      messages: [{ role: 'system', content: req.system }, ...req.messages],
      // Leaves room for models that think before they answer.
      max_tokens: req.maxTokens ?? 1500,
    };
  }

  async *stream(req: ChatRequest): AsyncIterable<string> {
    const res = await this.post({ ...this.body(req), stream: true });
    if (!res.body) throw providerError(this.id, this.label, 'BAD_OUTPUT');
    const deltas = async function* (body: ReadableStream<Uint8Array>) {
      for await (const data of sseData(body)) {
        if (data === '[DONE]') return;
        let parsed: { choices?: { delta?: { content?: string | null } }[] };
        try {
          parsed = JSON.parse(data);
        } catch {
          continue;
        }
        const piece = parsed.choices?.[0]?.delta?.content;
        if (piece) yield piece;
      }
    };
    let any = false;
    try {
      for await (const piece of withoutThinking(deltas(res.body))) {
        any = true;
        yield piece;
      }
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      throw providerError(this.id, this.label, (err as Error).name === 'TimeoutError' ? 'TIMEOUT' : 'UNREACHABLE');
    }
    if (!any) throw providerError(this.id, this.label, 'BAD_OUTPUT');
  }

  private async complete(req: ChatRequest, extra: object): Promise<string> {
    const res = await this.post({ ...this.body(req), ...extra });
    const data = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string | null } }[] } | null;
    return data?.choices?.[0]?.message?.content ?? '';
  }

  async json<S extends z.ZodType>(req: ChatRequest & { name: string; schema: S }): Promise<z.output<S>> {
    const jsonSchema = z.toJSONSchema(req.schema, { target: 'draft-7' });
    const described = `${req.system}\n\nReply with one JSON object and nothing else. It must match this JSON schema:\n${JSON.stringify(jsonSchema)}`;
    let messages = req.messages;

    for (let attempt = 0; attempt < 2; attempt++) {
      const reply = await this.completeJson({ ...req, system: described, messages }, req.name, jsonSchema);
      let problem: string;
      try {
        const parsed = req.schema.safeParse(extractJson(reply));
        if (parsed.success) return parsed.data;
        problem = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      } catch {
        problem = 'the reply was not valid JSON';
      }
      // One chance to repair; small models usually fix a named problem.
      messages = [...req.messages, { role: 'assistant', content: reply.slice(0, 6000) || '{}' }, { role: 'user', content: `That did not match the schema (${problem}). Send the corrected JSON object only.` }];
    }
    throw providerError(this.id, this.label, 'BAD_OUTPUT');
  }

  /** Falls back from strict schema to plain JSON mode to prompting when a server rejects the stronger option. */
  private async completeJson(req: ChatRequest, name: string, schema: object): Promise<string> {
    for (let i = MODES.indexOf(this.jsonMode); ; i++) {
      const mode = MODES[i]!;
      const extra =
        mode === 'json_schema' ? { response_format: { type: 'json_schema', json_schema: { name, schema } } } : mode === 'json_object' ? { response_format: { type: 'json_object' } } : {};
      try {
        const reply = await this.complete(req, extra);
        this.jsonMode = mode;
        return reply;
      } catch (err) {
        if (!(err instanceof ProviderError) || err.kind !== 'REJECTED' || i === MODES.length - 1) throw err;
      }
    }
  }
}

interface VerboseTranscription {
  text?: string;
  words?: { word: string; start: number; end: number }[];
  segments?: { start: number; end: number; avg_logprob?: number; no_speech_prob?: number }[];
}

export class OpenAiCompatibleStt implements SttProvider {
  readonly id: string;
  readonly label: string;
  readonly model: string;
  readonly runsOn: ProviderInfo['runsOn'];

  constructor(private readonly o: EndpointOptions & { ffmpegPath: string }) {
    this.id = o.id;
    this.label = o.label;
    this.model = o.model;
    this.runsOn = o.runsOn ?? 'THIRD_PARTY';
  }

  async transcribe(audio: DecodedAudio, opts?: { model?: string }): Promise<Transcript> {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(await encodeFlac(audio.samples, this.o.ffmpegPath))], { type: 'audio/flac' }), 'speech.flac');
    form.append('model', opts?.model ?? this.model);
    form.append('language', 'en');
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'word');
    form.append('timestamp_granularities[]', 'segment');
    // Whisper tidies speech up by default. A prompt in this style makes it more likely to keep "um" and restarts.
    form.append('prompt', 'Umm, let me think, like, hmm... Okay, so, I I was, uh, going to say that.');
    const res = await callProvider(this, url(this.o, '/audio/transcriptions'), { method: 'POST', headers: headers(this.o), body: form }, this.o.timeoutMs);
    const data = (await res.json().catch(() => null)) as VerboseTranscription | null;
    if (typeof data?.text !== 'string') throw providerError(this.id, this.label, 'BAD_OUTPUT');

    const words: TimedWord[] = (data.words ?? []).map((w) => ({ text: w.word.trim(), startMs: Math.round(w.start * 1000), endMs: Math.round(w.end * 1000) }));
    const rated = (data.segments ?? []).filter((s) => typeof s.avg_logprob === 'number');
    const span = rated.reduce((s, x) => s + (x.end - x.start), 0);
    const confidence = span > 0 ? rated.reduce((s, x) => s + Math.exp(x.avg_logprob!) * (x.end - x.start), 0) / span : null;
    return { text: data.text.trim(), words, confidence };
  }
}

export class OpenAiCompatibleTts implements TtsProvider {
  readonly id: string;
  readonly label: string;
  readonly model: string;
  readonly runsOn = 'THIRD_PARTY' as const;

  constructor(private readonly o: EndpointOptions & { voice: string }) {
    this.id = o.id;
    this.label = o.label;
    this.model = o.model;
  }

  async synthesize(text: string, opts?: { model?: string; slow?: boolean }): Promise<Speech> {
    const res = await callProvider(
      this,
      url(this.o, '/audio/speech'),
      {
        method: 'POST',
        headers: { ...headers(this.o), 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: opts?.model ?? this.model, voice: this.o.voice, input: text, response_format: 'wav', ...(opts?.slow ? { speed: 0.75 } : {}) }),
      },
      this.o.timeoutMs,
    );
    const audio = Buffer.from(await res.arrayBuffer());
    if (audio.length < 200) throw providerError(this.id, this.label, 'BAD_OUTPUT');
    return { audio, mime: res.headers.get('content-type')?.split(';')[0] ?? 'audio/wav' };
  }
}
