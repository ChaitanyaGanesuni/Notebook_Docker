import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const blankToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const text = z.preprocess(blankToUndefined, z.string().trim().optional());
const list = z.preprocess(blankToUndefined, z.string().optional()).transform((v) => v?.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) ?? []);
const flag = (fallback: boolean) => z.preprocess(blankToUndefined, z.enum(['true', 'false']).optional()).transform((v) => (v === undefined ? fallback : v === 'true'));
const int = (fallback: number, min: number, max: number) => z.preprocess(blankToUndefined, z.coerce.number().int().min(min).max(max).default(fallback));

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).catch('development'),
  PORT: int(4000, 0, 65535),
  HOST: z.preprocess(blankToUndefined, z.string().default('0.0.0.0')),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATA_DIR: z.preprocess(blankToUndefined, z.string().default('./data')),
  WEB_DIST: text,
  CORS_ORIGINS: list,
  TRUST_PROXY: int(0, 0, 10),

  AUTH_MODE: z.preprocess(blankToUndefined, z.enum(['personal', 'accounts']).default('personal')),
  PERSONAL_ACCESS_CODE: text,
  PERSONAL_NAME: z.preprocess(blankToUndefined, z.string().max(60).default('there')),
  JWT_SECRET: text,

  FFMPEG_PATH: text,
  MAX_AUDIO_MB: int(30, 1, 100),
  AI_TIMEOUT_MS: int(60_000, 5_000, 600_000),

  LLM_ORDER: list,
  STT_ORDER: list,
  TTS_ORDER: list,

  GROQ_API_KEY: text, GROQ_MODEL: text, GROQ_STT_MODEL: text, GROQ_TTS_MODEL: text, GROQ_TTS_VOICE: text,
  GEMINI_API_KEY: text, GEMINI_MODEL: text,
  OPENAI_API_KEY: text, OPENAI_MODEL: text, OPENAI_STT_MODEL: text, OPENAI_TTS_MODEL: text, OPENAI_TTS_VOICE: text,
  OPENROUTER_API_KEY: text, OPENROUTER_MODEL: text,
  ANTHROPIC_API_KEY: text, ANTHROPIC_MODEL: text,
  OLLAMA_MODEL: text, OLLAMA_BASE_URL: text,
  LLM_BASE_URL: text, LLM_API_KEY: text, LLM_MODEL: text,
  STT_BASE_URL: text, STT_API_KEY: text, STT_MODEL: text,

  LOCAL_STT: flag(false),
  LOCAL_STT_MODEL: z.preprocess(blankToUndefined, z.string().default('onnx-community/whisper-base.en_timestamped')),
  LOCAL_TTS: flag(false),
  LOCAL_TTS_VOICE: z.preprocess(blankToUndefined, z.string().default('af_heart')),
  MODEL_CACHE_DIR: text,

  AZURE_SPEECH_KEY: text,
  AZURE_SPEECH_REGION: text,
});

export type Config = z.output<typeof EnvSchema> & { jwtSecret: Uint8Array; audioDir: string; modelCacheDir: string };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid configuration:\n${parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n')}`);
  }
  const c = parsed.data;
  const dataDir = path.resolve(c.DATA_DIR);

  if (c.NODE_ENV === 'production') {
    if (!c.JWT_SECRET || c.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters in production.');
    if (c.AUTH_MODE === 'personal' && (!c.PERSONAL_ACCESS_CODE || c.PERSONAL_ACCESS_CODE.length < 8))
      throw new Error('PERSONAL_ACCESS_CODE must be at least 8 characters in production. Without it, anyone who finds your server could read your sessions.');
  }

  return {
    ...c,
    jwtSecret: new TextEncoder().encode(c.JWT_SECRET ?? devSecret(dataDir, c.NODE_ENV)),
    audioDir: path.join(dataDir, 'audio'),
    modelCacheDir: path.resolve(c.MODEL_CACHE_DIR ?? path.join(dataDir, 'models')),
  };
}

/** Development only: a random secret kept on disk so a restart does not sign you out. */
function devSecret(dataDir: string, mode: string): string {
  if (mode === 'test') return randomBytes(32).toString('hex');
  const file = path.join(dataDir, '.jwt-secret');
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  mkdirSync(dataDir, { recursive: true });
  const secret = randomBytes(32).toString('hex');
  writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}
