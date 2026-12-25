import { z } from 'zod';
import { AgentProfileSchema, FAULT_KINDS, FaultKindSchema, PERSONA_IDS, PersonaIdSchema } from '../types.js';

export const PROVIDERS = ['openai', 'anthropic', 'gemini', 'ollama', 'custom'] as const;
export type Provider = (typeof PROVIDERS)[number];

/** Every provider is reached through its OpenAI-compatible chat completions endpoint. */
export const PROVIDER_PRESETS: Record<Provider, { baseUrl: string | null; apiKeyEnv: string; keyRequired: boolean }> = {
  openai: { baseUrl: 'https://api.openai.com/v1', apiKeyEnv: 'OPENAI_API_KEY', keyRequired: true },
  anthropic: { baseUrl: 'https://api.anthropic.com/v1', apiKeyEnv: 'ANTHROPIC_API_KEY', keyRequired: true },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    apiKeyEnv: 'GEMINI_API_KEY',
    keyRequired: true,
  },
  ollama: { baseUrl: 'http://localhost:11434/v1', apiKeyEnv: 'OLLAMA_API_KEY', keyRequired: false },
  custom: { baseUrl: null, apiKeyEnv: 'AGENT_CHAOS_API_KEY', keyRequired: false },
};

const HttpUrl = z.url({ protocol: /^https?$/, error: 'must be an http(s) URL' });

const llmFields = {
  provider: z.enum(PROVIDERS).default('openai'),
  model: z.string().min(1),
  /** Overrides the provider preset. Required for "custom". */
  baseUrl: HttpUrl.optional(),
  /** Name of the environment variable that holds the key. Never the key itself. */
  apiKeyEnv: z
    .string()
    .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'must be the NAME of an environment variable, not the key itself')
    .optional(),
  temperature: z.number().min(0).max(2).optional(),
  timeoutMs: z.number().int().min(1000).default(60_000),
  maxRetries: z.number().int().min(0).max(10).default(3),
};

export const LlmConfigSchema = z.strictObject(llmFields);
export type LlmConfig = z.infer<typeof LlmConfigSchema>;

export const DEFAULT_HTTP_BODY = {
  message: '{{message}}',
  sessionId: '{{sessionId}}',
  messages: '{{messages}}',
} as const;

export const HttpTargetSchema = z.strictObject({
  type: z.literal('http'),
  /** `url` and header values may reference environment variables as ${NAME}. */
  url: z.string().min(1),
  headers: z.record(z.string(), z.string()).default({}),
  /** JSON template. Placeholders: {{message}}, {{messages}}, {{sessionId}}, {{turn}}. */
  body: z.record(z.string(), z.unknown()).default({ ...DEFAULT_HTTP_BODY }),
  /** Dot path to the reply text, such as "choices.0.message.content". Auto-detected when omitted. */
  responsePath: z.string().min(1).optional(),
  /** Dot path to an array of { name, args, status, result } so tool use can be checked. */
  toolCallsPath: z.string().min(1).optional(),
  /** Set when your agent acts on the X-Agent-Chaos-Fault header. Enables tool faults over HTTP. */
  honorsFaultHeader: z.boolean().default(false),
});
export type HttpTarget = z.infer<typeof HttpTargetSchema>;

export const OpenAiTargetSchema = z.strictObject({ type: z.literal('openai'), ...llmFields });
export type OpenAiTarget = z.infer<typeof OpenAiTargetSchema>;

export const ConfigSchema = z.strictObject({
  $schema: z.string().optional(),
  agent: AgentProfileSchema,
  target: z.discriminatedUnion('type', [HttpTargetSchema, OpenAiTargetSchema]),
  /** Model used for scenario generation, simulated users, judging, and prompt patches. */
  llm: LlmConfigSchema.optional(),
  run: z
    .strictObject({
      scenarios: z.number().int().min(1).max(500).default(12),
      concurrency: z.number().int().min(1).max(64).default(4),
      maxTurns: z.number().int().min(1).max(30).default(6),
      turnTimeoutMs: z.number().int().min(100).default(60_000),
      seed: z.number().int().min(0).default(42),
    })
    .prefault({}),
  chaos: z
    .strictObject({
      personas: z.array(PersonaIdSchema).min(1).default([...PERSONA_IDS]),
      faults: z.array(FaultKindSchema).default([...FAULT_KINDS]),
      /** Share of core-task scenarios that get a fault. */
      faultRate: z.number().min(0).max(1).default(0.67),
    })
    .prefault({}),
  report: z
    .strictObject({
      outDir: z.string().min(1).default('agent-chaos-report'),
      /** Exit with code 1 when the reliability score is below this. */
      failUnder: z.number().min(0).max(100).optional(),
    })
    .prefault({}),
});
export type Config = z.infer<typeof ConfigSchema>;
export type ConfigInput = z.input<typeof ConfigSchema>;
export type RunSettings = Config['run'];
export type ChaosSettings = Config['chaos'];
