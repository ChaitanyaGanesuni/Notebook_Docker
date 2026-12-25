import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { ConfigError, expandHttpTarget, loadConfig, resolveLlm } from '../src/config/load.js';
import { ConfigSchema, HttpTargetSchema, LlmConfigSchema, PROVIDERS } from '../src/config/schema.js';
import { starterConfig } from '../src/config/init.js';

const base = {
  agent: { description: 'Helps people with their orders.' },
  target: { type: 'http', url: 'http://localhost:3000/chat' },
};
let cwd: string;
const write = (value: unknown, file = 'agent-chaos.config.json') => {
  writeFileSync(path.join(cwd, file), typeof value === 'string' ? value : JSON.stringify(value));
};
const load = (options: Partial<Parameters<typeof loadConfig>[0]> = {}) => loadConfig({ cwd, env: {}, ...options });

beforeEach(() => {
  cwd = mkdtempSync(path.join(tmpdir(), 'agent-chaos-'));
});

describe('loadConfig', () => {
  it('applies defaults', () => {
    write(base);
    const config = load();
    expect(config.run).toEqual({ scenarios: 12, concurrency: 4, maxTurns: 6, turnTimeoutMs: 60_000, seed: 42 });
    expect(config.chaos.personas).toHaveLength(5);
  });

  it('lets flags win over the file without dropping other file values', () => {
    write({ ...base, run: { scenarios: 3, concurrency: 2 } });
    expect(load({ overrides: { run: { scenarios: 9 } } }).run).toMatchObject({ scenarios: 9, concurrency: 2 });
  });

  it('works from flags alone', () => {
    const config = load({ overrides: { url: 'http://x.test/chat', description: 'Books meeting rooms.', responsePath: 'a.b' } });
    expect(config.target).toMatchObject({ type: 'http', url: 'http://x.test/chat', responsePath: 'a.b' });
  });

  it.each([
    ['no config and no url', undefined, {}, /agent-chaos init/],
    ['url without a description', undefined, { overrides: { url: 'http://x.test' } }, /--description/],
    ['missing explicit config', undefined, { configPath: 'nope.json' }, /not found/],
    ['broken JSON', '{ nope', {}, /Could not read/],
    ['a misspelled key', { ...base, run: { scenarois: 3 } }, {}, /scenarois/],
    ['an API key pasted into apiKeyEnv', { ...base, llm: { model: 'm', apiKeyEnv: 'sk-abc-123' } }, {}, /NAME of an environment variable/],
    ['an invalid regular expression', { ...base, agent: { ...base.agent, tasks: [{ title: 't', opening: 'o', checks: [{ type: 'must_match', pattern: '(', reason: 'r' }] }] } }, {}, /regular expression/],
    ['a hosted agent without a prompt', { ...base, target: { type: 'openai', model: 'm' } }, {}, /systemPrompt/],
  ])('explains %s', (_name, file, options, message) => {
    if (file !== undefined) write(file);
    const attempt = () => load(options as never);
    expect(attempt).toThrow(ConfigError);
    expect(attempt).toThrow(message);
  });

  it('reads the prompt file relative to the config file', () => {
    mkdirSync(path.join(cwd, 'conf'));
    writeFileSync(path.join(cwd, 'conf', 'p.md'), 'Be kind.\n');
    write({ ...base, agent: { ...base.agent, systemPromptFile: 'p.md' } }, 'conf/c.json');
    expect(load({ configPath: 'conf/c.json' }).agent.systemPrompt).toBe('Be kind.\n');
  });

  it('switches provider from the environment without mixing in the old endpoint or model', () => {
    write({ ...base, llm: { provider: 'openai', model: 'old', baseUrl: 'http://old.test/v1', temperature: 0 } });
    const env = { AGENT_CHAOS_PROVIDER: 'ollama', AGENT_CHAOS_MODEL: 'local' };
    expect(load({ env }).llm).toMatchObject({ provider: 'ollama', model: 'local', temperature: 0 });
    expect(load({ env }).llm).not.toHaveProperty('baseUrl');
    expect(() => load({ env: { AGENT_CHAOS_PROVIDER: 'ollama' } })).toThrow(/AGENT_CHAOS_MODEL/);
  });
});

describe('credentials', () => {
  const llm = (value: object) => LlmConfigSchema.parse({ model: 'm', ...value });

  it('reads keys from the environment and names the variable when one is missing', () => {
    expect(resolveLlm(llm({}), { OPENAI_API_KEY: 'k' }, 'llm').apiKey).toBe('k');
    expect(() => resolveLlm(llm({ provider: 'gemini' }), {}, 'llm')).toThrow(/GEMINI_API_KEY/);
    expect(resolveLlm(llm({ provider: 'ollama' }), {}, 'llm').apiKey).toBeNull();
  });

  it('needs a base URL for custom providers', () => {
    expect(() => resolveLlm(llm({ provider: 'custom' }), {}, 'llm')).toThrow(/baseUrl/);
    expect(resolveLlm(llm({ provider: 'custom', baseUrl: 'http://p.test/v1/' }), {}, 'llm').baseUrl).toBe('http://p.test/v1');
  });

  it('expands variables in the target and rejects missing ones', () => {
    const target = HttpTargetSchema.parse({ type: 'http', url: '${HOST}/chat', headers: { Authorization: 'Bearer ${TOKEN}' } });
    expect(expandHttpTarget(target, { HOST: 'https://a.test', TOKEN: 't' })).toMatchObject({
      url: 'https://a.test/chat',
      headers: { Authorization: 'Bearer t' },
    });
    expect(() => expandHttpTarget(target, { HOST: 'https://a.test' })).toThrow(/TOKEN is not set/);
    expect(() => expandHttpTarget(target, { HOST: 'file://x', TOKEN: 't' })).toThrow(/http/);
  });
});

describe('shipped configs', () => {
  it('ships a valid example', () => {
    const example = JSON.parse(readFileSync(new URL('../agent-chaos.config.example.json', import.meta.url), 'utf8'));
    expect(ConfigSchema.safeParse(example).error).toBeUndefined();
  });

  it.each(PROVIDERS.filter((provider) => provider !== 'custom'))('writes a valid starter config for %s', (provider) => {
    const starter = starterConfig({ url: 'http://localhost:1/chat', provider, model: 'm' });
    expect(ConfigSchema.safeParse(starter).error).toBeUndefined();
  });
});
