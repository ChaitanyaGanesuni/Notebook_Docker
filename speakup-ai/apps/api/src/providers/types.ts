import type { AssessedWord, TimedWord } from '@speakup/shared';
import type { z } from 'zod';
import type { DecodedAudio } from '../audio/decode';

export type ProviderKind = 'LLM' | 'STT' | 'TTS' | 'PRONUNCIATION';
export type FailureKind = 'AUTH' | 'RATE_LIMIT' | 'TIMEOUT' | 'UNREACHABLE' | 'REJECTED' | 'BAD_OUTPUT';

/** Never carries keys, headers or raw upstream bodies, so it is safe to log and show. */
export class ProviderError extends Error {
  constructor(readonly provider: string, readonly kind: FailureKind, message: string) {
    super(message);
  }
}

export interface ProviderInfo {
  id: string;
  label: string;
  model: string;
  /** Where the learner's words or voice go. Shown on the privacy screen. */
  runsOn: 'THIS_SERVER' | 'THIRD_PARTY';
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRequest {
  system: string;
  messages: ChatMessage[];
  model?: string;
  maxTokens?: number;
}

export interface LlmProvider extends ProviderInfo {
  stream(req: ChatRequest): AsyncIterable<string>;
  json<S extends z.ZodType>(req: ChatRequest & { name: string; schema: S }): Promise<z.output<S>>;
}

export interface Transcript {
  text: string;
  words: TimedWord[];
  /** Mean recognition confidence 0..1, when the provider reports one. */
  confidence: number | null;
}

export interface SttProvider extends ProviderInfo {
  transcribe(audio: DecodedAudio, opts?: { model?: string }): Promise<Transcript>;
}

export interface Speech {
  audio: Buffer;
  mime: string;
}

export interface TtsProvider extends ProviderInfo {
  synthesize(text: string, opts?: { model?: string; slow?: boolean }): Promise<Speech>;
}

export interface PronunciationResult {
  heardText: string;
  accuracy: number;
  fluency: number | null;
  completeness: number | null;
  words: AssessedWord[];
}

export interface PronunciationProvider extends ProviderInfo {
  assess(audio: DecodedAudio, target: string): Promise<PronunciationResult>;
}
