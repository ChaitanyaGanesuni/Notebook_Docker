import type { Config } from '../config';
import { AnthropicLlm } from './anthropic';
import { AzurePronunciation } from './azurePronunciation';
import { LocalKokoro, LocalWhisper } from './local';
import { OpenAiCompatibleLlm, OpenAiCompatibleStt, OpenAiCompatibleTts } from './openaiCompatible';
import { ProviderError, type LlmProvider, type PronunciationProvider, type ProviderInfo, type SttProvider, type TtsProvider } from './types';

export interface Providers {
  llm: LlmProvider[];
  stt: SttProvider[];
  tts: TtsProvider[];
  pronunciation: PronunciationProvider[];
}

/** Hosted model names change often, so each default can be replaced with an environment variable. */
const HOSTED = {
  groq: { label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', llm: 'openai/gpt-oss-120b', stt: 'whisper-large-v3-turbo', tts: 'canopylabs/orpheus-v1-english', voice: 'hannah' },
  gemini: { label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', llm: 'gemini-flash-latest' },
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', llm: 'gpt-5-nano', stt: 'whisper-1', tts: 'gpt-4o-mini-tts', voice: 'coral' },
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
} as const;

/** Decides what the privacy screen says, so anything uncertain counts as leaving this computer. */
const staysHere = (url: string) => ['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'].includes(new URL(url).hostname);

/** Builds every provider that has credentials. Order is preference: later ones are used when earlier ones fail. */
export function buildProviders(c: Config): Providers {
  const timeoutMs = c.AI_TIMEOUT_MS;
  const ffmpegPath = c.FFMPEG_PATH ?? 'ffmpeg';
  const llm: LlmProvider[] = [];
  const stt: SttProvider[] = [];
  const tts: TtsProvider[] = [];

  if (c.GROQ_API_KEY) {
    const o = { id: 'groq', label: HOSTED.groq.label, baseUrl: HOSTED.groq.baseUrl, apiKey: c.GROQ_API_KEY, timeoutMs };
    llm.push(new OpenAiCompatibleLlm({ ...o, model: c.GROQ_MODEL ?? HOSTED.groq.llm }));
    stt.push(new OpenAiCompatibleStt({ ...o, ffmpegPath, model: c.GROQ_STT_MODEL ?? HOSTED.groq.stt }));
    // Opt-in: the voice models have their own terms to accept in the Groq console.
    if (c.GROQ_TTS_MODEL || c.TTS_ORDER.includes('groq')) tts.push(new OpenAiCompatibleTts({ ...o, model: c.GROQ_TTS_MODEL ?? HOSTED.groq.tts, voice: c.GROQ_TTS_VOICE ?? HOSTED.groq.voice }));
  }
  if (c.GEMINI_API_KEY) llm.push(new OpenAiCompatibleLlm({ id: 'gemini', label: HOSTED.gemini.label, baseUrl: HOSTED.gemini.baseUrl, apiKey: c.GEMINI_API_KEY, timeoutMs, model: c.GEMINI_MODEL ?? HOSTED.gemini.llm }));
  if (c.ANTHROPIC_API_KEY) llm.push(new AnthropicLlm({ apiKey: c.ANTHROPIC_API_KEY, timeoutMs, model: c.ANTHROPIC_MODEL ?? 'claude-opus-5-6' }));
  if (c.OPENAI_API_KEY) {
    const o = { id: 'openai', label: HOSTED.openai.label, baseUrl: HOSTED.openai.baseUrl, apiKey: c.OPENAI_API_KEY, timeoutMs };
    llm.push(new OpenAiCompatibleLlm({ ...o, model: c.OPENAI_MODEL ?? HOSTED.openai.llm }));
    stt.push(new OpenAiCompatibleStt({ ...o, ffmpegPath, model: c.OPENAI_STT_MODEL ?? HOSTED.openai.stt }));
    if (c.OPENAI_TTS_MODEL || c.TTS_ORDER.includes('openai')) tts.push(new OpenAiCompatibleTts({ ...o, model: c.OPENAI_TTS_MODEL ?? HOSTED.openai.tts, voice: c.OPENAI_TTS_VOICE ?? HOSTED.openai.voice }));
  }
  if (c.OPENROUTER_API_KEY && c.OPENROUTER_MODEL) llm.push(new OpenAiCompatibleLlm({ id: 'openrouter', label: HOSTED.openrouter.label, baseUrl: HOSTED.openrouter.baseUrl, apiKey: c.OPENROUTER_API_KEY, timeoutMs, model: c.OPENROUTER_MODEL }));
  if (c.LLM_BASE_URL && c.LLM_MODEL) llm.push(new OpenAiCompatibleLlm({ id: 'custom', label: 'Custom AI server', baseUrl: c.LLM_BASE_URL, apiKey: c.LLM_API_KEY, timeoutMs, model: c.LLM_MODEL }));
  if (c.OLLAMA_MODEL) {
    const baseUrl = c.OLLAMA_BASE_URL ?? 'http://localhost:11434/v1';
    const local = staysHere(baseUrl) && !c.OLLAMA_MODEL.endsWith('-cloud');
    llm.push(new OpenAiCompatibleLlm({ id: 'ollama', label: local ? 'Ollama on your computer' : 'Ollama', baseUrl, timeoutMs, model: c.OLLAMA_MODEL, runsOn: local ? 'THIS_SERVER' : 'THIRD_PARTY' }));
  }
  if (c.STT_BASE_URL && c.STT_MODEL) stt.push(new OpenAiCompatibleStt({ id: 'custom', label: 'Custom speech server', baseUrl: c.STT_BASE_URL, apiKey: c.STT_API_KEY, timeoutMs, ffmpegPath, model: c.STT_MODEL }));
  if (c.LOCAL_STT) stt.push(new LocalWhisper(c.LOCAL_STT_MODEL, c.modelCacheDir));
  if (c.LOCAL_TTS) tts.push(new LocalKokoro(c.LOCAL_TTS_VOICE, c.modelCacheDir));

  return {
    llm: ordered(llm, c.LLM_ORDER),
    stt: ordered(stt, c.STT_ORDER),
    tts: ordered(tts, c.TTS_ORDER),
    pronunciation: c.AZURE_SPEECH_KEY && c.AZURE_SPEECH_REGION ? [new AzurePronunciation({ key: c.AZURE_SPEECH_KEY, region: c.AZURE_SPEECH_REGION, timeoutMs })] : [],
  };
}

function ordered<T extends ProviderInfo>(items: T[], order: string[]): T[] {
  const rank = (p: T) => (order.includes(p.id) ? order.indexOf(p.id) : order.length);
  return [...items].sort((a, b) => rank(a) - rank(b));
}

export interface Preference {
  provider: string;
  model: string | null;
}

/** Puts the learner's choice first and keeps the rest as fallbacks. A model override applies only to the chosen provider. */
export function preferred<T extends ProviderInfo>(items: readonly T[], pref?: Preference | null): { provider: T; model?: string }[] {
  const chosen = items.find((p) => p.id === pref?.provider);
  return [...(chosen ? [{ provider: chosen, model: pref?.model ?? undefined }] : []), ...items.filter((p) => p !== chosen).map((provider) => ({ provider }))];
}

/** Tries each provider in turn. Rethrows the last failure so the caller can explain it. */
export async function firstAvailable<T extends ProviderInfo, R>(chain: { provider: T; model?: string }[], use: (p: T, model?: string) => Promise<R>): Promise<{ value: R; provider: T }> {
  let last: unknown;
  for (const { provider, model } of chain) {
    try {
      return { value: await use(provider, model), provider };
    } catch (err) {
      if (!(err instanceof ProviderError)) throw err;
      console.warn(`[${provider.id}] ${err.kind}; ${chain.at(-1)?.provider === provider ? 'no provider left' : 'trying the next provider'}`);
      last = err;
    }
  }
  throw last ?? new ProviderError('none', 'UNREACHABLE', 'No provider is configured.');
}
