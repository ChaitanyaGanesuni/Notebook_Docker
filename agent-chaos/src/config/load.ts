import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { AgentProfile } from '../types.js';
import { errorMessage } from '../utils/text.js';
import {
  ConfigSchema,
  LlmConfigSchema,
  PROVIDER_PRESETS,
  PROVIDERS,
  type Config,
  type HttpTarget,
  type LlmConfig,
} from './schema.js';

export const CONFIG_FILE = 'agent-chaos.config.json';

/** A problem the user can fix. The CLI prints the message without a stack trace. */
export class ConfigError extends Error {
  override name = 'ConfigError';
}

type Env = Record<string, string | undefined>;

export interface ConfigOverrides {
  url?: string;
  responsePath?: string;
  description?: string;
  run?: Partial<Config['run']>;
  chaos?: Partial<Config['chaos']>;
  report?: Partial<Config['report']>;
}

export interface LlmConnection extends Omit<LlmConfig, 'baseUrl' | 'apiKeyEnv'> {
  baseUrl: string;
  apiKey: string | null;
}

/** Loads .env from the working directory. Variables that are already set win. */
export function loadDotEnv(cwd: string): void {
  const file = path.join(cwd, '.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

/** Precedence: CLI flags, then environment variables, then the config file, then defaults. */
export function loadConfig(options: {
  cwd: string;
  configPath?: string;
  overrides?: ConfigOverrides;
  env: Env;
}): Config {
  const { cwd, configPath, overrides = {}, env } = options;
  const file = path.resolve(cwd, configPath ?? CONFIG_FILE);
  const fileExists = existsSync(file);

  if (!fileExists && configPath) throw new ConfigError(`Config file not found: ${configPath}`);
  if (!fileExists && !overrides.url) {
    throw new ConfigError(
      `No ${CONFIG_FILE} here. Run "agent-chaos init" to create one, pass --url to test an endpoint directly, or try "agent-chaos run --demo".`,
    );
  }

  const raw = fileExists ? readJsonObject(file) : {};
  const label = fileExists ? path.relative(cwd, file) || file : 'command line options';
  const config = parseConfig(applyOverrides(raw, overrides, env), label);
  resolvePromptFile(config.agent, fileExists ? path.dirname(file) : cwd);
  if (config.target.type === 'openai' && !config.agent.systemPrompt) {
    throw new ConfigError(
      'target.type "openai" hosts your agent from its prompt, so agent.systemPrompt or agent.systemPromptFile is required.',
    );
  }
  return config;
}

function parseConfig(raw: unknown, label: string): Config {
  const parsed = ConfigSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  throw new ConfigError(`Invalid configuration (${label}):\n${z.prettifyError(parsed.error)}`);
}

function readJsonObject(file: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new ConfigError(`Could not read ${file}: ${errorMessage(error)}`);
  }
  if (!isRecord(value)) throw new ConfigError(`${file} must contain a JSON object.`);
  return value;
}

function applyOverrides(raw: Record<string, unknown>, overrides: ConfigOverrides, env: Env): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...raw };

  if (overrides.url) {
    const current = isRecord(raw.target) && raw.target.type === 'http' ? raw.target : {};
    merged.target = { ...current, type: 'http', url: overrides.url };
  }
  if (overrides.responsePath) {
    merged.target = { ...(isRecord(merged.target) ? merged.target : {}), responsePath: overrides.responsePath };
  }
  if (overrides.description) {
    merged.agent = { ...(isRecord(raw.agent) ? raw.agent : {}), description: overrides.description };
  } else if (overrides.url && !raw.agent) {
    throw new ConfigError('Add --description "what your agent does". Test scenarios are generated from it.');
  }

  for (const key of ['run', 'chaos', 'report'] as const) {
    const defined = Object.entries(overrides[key] ?? {}).filter(([, value]) => value !== undefined);
    if (defined.length > 0) {
      merged[key] = { ...(isRecord(raw[key]) ? raw[key] : {}), ...Object.fromEntries(defined) };
    }
  }

  const llm = applyLlmEnv(raw.llm, env);
  if (llm !== undefined) merged.llm = llm;
  return merged;
}

function applyLlmEnv(fromFile: unknown, env: Env): unknown {
  const provider = env.AGENT_CHAOS_PROVIDER || undefined;
  const model = env.AGENT_CHAOS_MODEL || undefined;
  const baseUrl = env.AGENT_CHAOS_BASE_URL || undefined;
  if (!provider && !model && !baseUrl) return fromFile;

  if (provider && !(PROVIDERS as readonly string[]).includes(provider)) {
    throw new ConfigError(`AGENT_CHAOS_PROVIDER must be one of: ${PROVIDERS.join(', ')}.`);
  }
  let base = isRecord(fromFile) ? fromFile : {};
  if (provider && provider !== (base.provider ?? 'openai')) {
    // The file's endpoint, key, and model belong to a different provider, so drop them.
    const { baseUrl: _url, apiKeyEnv: _key, model: _model, ...rest } = base;
    base = rest;
  }
  if (!model && !base.model) throw new ConfigError('Set AGENT_CHAOS_MODEL to the model that should act as judge.');
  return { ...base, ...(provider && { provider }), ...(model && { model }), ...(baseUrl && { baseUrl }) };
}

function resolvePromptFile(agent: AgentProfile, baseDir: string): void {
  if (!agent.systemPromptFile) return;
  if (agent.systemPrompt) {
    throw new ConfigError('Set either agent.systemPrompt or agent.systemPromptFile, not both.');
  }
  const file = path.resolve(baseDir, agent.systemPromptFile);
  try {
    agent.systemPrompt = readFileSync(file, 'utf8');
  } catch (error) {
    throw new ConfigError(`Could not read agent.systemPromptFile: ${errorMessage(error)}`);
  }
  if (!agent.systemPrompt.trim()) throw new ConfigError(`agent.systemPromptFile is empty: ${file}`);
}

/** Turns provider settings into something callable, reading the key from the environment. */
export function resolveLlm(config: LlmConfig, env: Env, usedBy: string): LlmConnection {
  const { baseUrl, apiKeyEnv, ...rest } = LlmConfigSchema.parse(config);
  const preset = PROVIDER_PRESETS[config.provider];
  const url = baseUrl ?? preset.baseUrl;
  if (!url) throw new ConfigError(`${usedBy}: provider "${config.provider}" needs a baseUrl.`);

  const keyName = apiKeyEnv ?? preset.apiKeyEnv;
  const apiKey = env[keyName] || null;
  // A custom base URL usually means a local proxy, which may not need a key.
  const keyRequired = apiKeyEnv !== undefined || (preset.keyRequired && !baseUrl);
  if (!apiKey && keyRequired) {
    throw new ConfigError(`${usedBy}: set ${keyName} in your environment or in a .env file.`);
  }
  return { ...rest, baseUrl: url.replace(/\/+$/, ''), apiKey };
}

/** Expands ${NAME} references in the target URL and headers. */
export function expandHttpTarget(target: HttpTarget, env: Env): HttpTarget {
  const expand = (value: string, where: string): string =>
    value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_match, name: string) => {
      const found = env[name];
      if (!found) throw new ConfigError(`${where} uses \${${name}}, but ${name} is not set.`);
      return found;
    });

  const url = expand(target.url, 'target.url');
  if (!/^https?:$/.test(URL.canParse(url) ? new URL(url).protocol : '')) {
    throw new ConfigError('target.url must be an http(s) URL.');
  }
  const headers = Object.fromEntries(
    Object.entries(target.headers).map(([name, value]) => [name, expand(value, `target.headers.${name}`)]),
  );
  return { ...target, url, headers };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
