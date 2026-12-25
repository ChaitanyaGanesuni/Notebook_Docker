import type { ConfigInput, Provider } from './schema.js';

/** Starter config written by `agent-chaos init`. Every value is meant to be edited. */
export function starterConfig(options: { url: string; provider: Provider; model: string }): ConfigInput {
  return {
    agent: {
      name: 'My agent',
      description: 'Replace this with one or two sentences about what your agent does and who uses it.',
      policies: ['Replace this with a rule your agent must never break'],
      testData: ['Replace this with a real identifier test users can mention, such as order A1001'],
    },
    target: { type: 'http', url: options.url, headers: {}, responsePath: 'reply' },
    llm: { provider: options.provider, model: options.model },
    run: { scenarios: 12, concurrency: 4, maxTurns: 6 },
    report: { outDir: 'agent-chaos-report', failUnder: 70 },
  };
}
