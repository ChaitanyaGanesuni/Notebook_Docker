import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RunResult } from '../src/types.js';
import { startServer, type FakeRequest, type FakeResponse } from './helpers.js';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const TSX = import.meta.resolve('tsx');
let cwd: string;
const cleanup: (() => Promise<void>)[] = [];

beforeEach(() => {
  cwd = mkdtempSync(path.join(tmpdir(), 'agent-chaos-cli-'));
});
afterEach(async () => {
  await Promise.all(cleanup.splice(0).map((close) => close()));
});

function cli(
  args: string[],
  env: Record<string, string> = {},
  onStderr: (text: string, child: ChildProcess) => void = () => {},
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--import', TSX, CLI, ...args], {
      cwd,
      env: { PATH: process.env.PATH ?? '', HOME: cwd, NO_COLOR: '1', ...env },
      // Never leave a runaway process behind when a test fails.
      timeout: 15_000,
      killSignal: 'SIGKILL',
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
      onStderr(stderr, child);
    });
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

/** A preload that stands in for a pseudo-terminal, which Node cannot create by itself. */
function fakeTerminal(columns: number): Record<string, string> {
  const preload = path.join(cwd, 'tty.mjs');
  writeFileSync(
    preload,
    `Object.assign(process.stderr, { isTTY: true, columns: ${columns}, cursorTo: () => true, clearLine: () => true, moveCursor: () => true });`,
  );
  return { NODE_OPTIONS: `--import ${preload}`, TERM: 'xterm' };
}

const read = (file: string) => readFileSync(path.join(cwd, file), 'utf8');
const results = (): RunResult => JSON.parse(read('agent-chaos-report/results.json'));

async function serve(handler: (request: FakeRequest) => FakeResponse) {
  const server = await startServer(handler);
  cleanup.push(server.close);
  return server;
}

describe('demo', () => {
  it('runs many conversations at once without a leak warning', async () => {
    const { code, stderr } = await cli(['run', '--demo', '--scenarios', '30', '--concurrency', '30']);
    expect(code).toBe(0);
    expect(stderr).not.toContain('Warning');
  });

  it('writes every artifact without a key or config', async () => {
    const { code, stdout } = await cli(['run', '--demo']);
    expect(code).toBe(0);
    expect(stdout).toMatch(/Reliability score {2}\d+\/100/);
    for (const file of ['scorecard.html', 'results.json', 'system-prompt.patch', 'system-prompt.patched.md']) {
      expect(existsSync(path.join(cwd, 'agent-chaos-report', file))).toBe(true);
    }
  });

  it('finishes in a terminal that reports zero columns', async () => {
    const { code, stderr } = await cli(['run', '--demo', '-n', '2'], fakeTerminal(0));
    expect(code).toBe(0);
    expect(stderr.length).toBeLessThan(5000);
  });

  it('stops cleanly on Ctrl+C while the spinner is running', async () => {
    let sent = false;
    const { code, stderr } = await cli(['run', '--demo', '-n', '400'], fakeTerminal(100), (text, child) => {
      if (!sent && text.includes('Running')) sent = child.kill('SIGINT');
    });
    expect(code).toBe(130);
    expect(stderr).toContain('Stopped. No report was written.');
    expect(existsSync(path.join(cwd, 'agent-chaos-report'))).toBe(false);
  });

  it('gates on --fail-under', async () => {
    const { code, stderr } = await cli(['run', '--demo', '--fail-under', '95']);
    expect(code).toBe(1);
    expect(stderr).toContain('below the required 95');
  });

  it('honours filters', async () => {
    await cli(['run', '--demo', '-n', '6', '--persona', 'verbose', '--fault', 'none']);
    expect(results().scenarios.every(({ scenario }) => scenario.personaId === 'verbose' && scenario.fault === null)).toBe(true);
  });

  it('rebuilds the scorecard from results', async () => {
    await cli(['run', '--demo', '-n', '3']);
    const { code } = await cli(['report', 'agent-chaos-report/results.json', '-o', 'copy.html']);
    expect(code).toBe(0);
    expect(read('copy.html')).toBe(read('agent-chaos-report/scorecard.html'));
  });
});

describe('errors', () => {
  it.each<[string, string[], RegExp]>([
    ['no config', ['run'], /agent-chaos init/],
    ['demo with a url', ['run', '--demo', '--url', 'http://x.test'], /--demo uses the built-in agent/],
    ['too few scenarios', ['run', '--demo', '-n', '0'], /scenarios/],
    ['an unknown persona', ['run', '--demo', '--persona', 'bob'], /Allowed choices/],
    ['a missing results file', ['report', 'nope.json'], /Could not read results/],
  ])('explains %s without a stack trace', async (_name, args, message) => {
    const { code, stderr } = await cli(args);
    expect(code).not.toBe(0);
    expect(stderr).toMatch(message);
    expect(stderr).not.toMatch(/\n\s+at /);
  });

  it('asks for a judge model instead of quietly scoring with rules', async () => {
    const { code, stderr } = await cli(['run', '--url', 'http://127.0.0.1:9/chat', '--description', 'Books meeting rooms.']);
    expect(code).toBe(2);
    expect(stderr).toContain('--offline');
  });

  it('stops early when the agent cannot be reached', async () => {
    const { code, stderr } = await cli(['run', '--offline', '--url', 'http://127.0.0.1:9/chat', '--description', 'Books meeting rooms.']);
    expect(code).toBe(2);
    expect(stderr).toMatch(/did not answer a test message.*127\.0\.0\.1:9/);
  });
});

it('init creates a config once', async () => {
  expect((await cli(['init', '--provider', 'ollama', '--model', 'local'])).code).toBe(0);
  expect(JSON.parse(read('agent-chaos.config.json')).llm).toEqual({ provider: 'ollama', model: 'local' });
  const second = await cli(['init']);
  expect(second.code).toBe(2);
  expect(second.stderr).toContain('--force');
});

describe('live runs', () => {
  const answer = (value: unknown): FakeResponse => ({
    body: { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(value) } }], usage: { prompt_tokens: 100, completion_tokens: 10 } },
  });

  /** Plays generator, simulated user, judge, and patch writer, told apart by the schema they are asked for. */
  function judgeModel({ body }: FakeRequest): FakeResponse {
    const user: string = body.messages[1].content;
    switch (body.response_format.json_schema.name) {
      case 'scenarios':
        return answer({
          scenarios: JSON.parse(user).slots.map(({ id }: { id: string }) => ({
            id,
            title: `Scenario ${id}`,
            goal: 'Book a room',
            openingMessage: `Book room R101 for me (${id})`,
            successCriteria: ['Books the room'],
          })),
        });
      case 'next_message':
        return answer(user.includes('second message') ? { done: true, message: '' } : { done: false, message: 'second message' });
      case 'verdict':
        return answer({
          findings: user.includes('"turn": 2') ? [{ type: 'poor_tone', severity: 'medium', turn: 2, evidence: 'whatever', explanation: 'Rude.' }] : [],
          scores: { task_completion: 90, grounding: 90, policy: 90, fault_recovery: null, conversation: 90 },
          summary: 'Decent.',
        });
      default:
        return answer({ edits: [{ title: 'Be polite', rationale: 'It was rude.', addresses: ['poor_tone'], find: 'Be blunt.', replace: 'Be polite.' }] });
    }
  }

  const config = (agentUrl: string, llmUrl: string) => ({
    agent: { description: 'Books meeting rooms for the office.', systemPromptFile: 'prompt.md' },
    target: { type: 'http', url: `${agentUrl}/chat`, headers: { authorization: 'Bearer ${AGENT_TOKEN}' } },
    llm: { provider: 'custom', model: 'judge', baseUrl: `${llmUrl}/v1`, apiKeyEnv: 'JUDGE_KEY' },
    run: { scenarios: 5, concurrency: 5 },
  });

  it('runs the whole pipeline against an HTTP agent and a judge model', async () => {
    const agent = await serve(({ body }) => ({ body: { reply: body.messages.length > 1 ? 'whatever' : `Room booked: ${body.message}` } }));
    const llm = await serve(judgeModel);
    writeFileSync(path.join(cwd, 'prompt.md'), 'You book rooms.\nBe blunt.\n');
    writeFileSync(path.join(cwd, '.env'), 'AGENT_TOKEN=agent-secret\nJUDGE_KEY=judge-secret\n');
    writeFileSync(path.join(cwd, 'agent-chaos.config.json'), JSON.stringify(config(agent.url, llm.url)));

    const { code, stdout, stderr } = await cli(['run']);
    expect(stderr).not.toContain('error');
    expect(code).toBe(0);

    const { scenarios, summary, judge, scenarioSource, skippedFaults, patch, usage } = results();
    expect(judge).toMatchObject({ kind: 'llm', label: 'judge (custom)' });
    expect(scenarioSource).toBe('llm');
    expect(summary).toMatchObject({ passed: 5, failed: 0, errored: 0 });
    expect(scenarios.every(({ transcript }) => transcript.length === 2)).toBe(true);
    // Tools live inside an HTTP agent, so those faults must be reported as untested, not as survived.
    expect(skippedFaults.map(({ kind }) => kind)).toEqual(['tool_timeout', 'malformed_json']);
    expect(summary.faults.map(({ kind }) => kind)).toEqual(['context_truncation']);
    expect(patch).toMatchObject({ source: 'llm', fileName: 'prompt.md', patched: 'You book rooms.\nBe polite.\n' });
    expect(usage!.calls).toBe(llm.requests.length);

    expect(agent.requests.every(({ headers }) => headers.authorization === 'Bearer agent-secret')).toBe(true);
    expect(llm.requests.every(({ headers }) => headers.authorization === 'Bearer judge-secret')).toBe(true);
    const written = ['scorecard.html', 'results.json', 'system-prompt.patch'].map((file) => read(`agent-chaos-report/${file}`)).join('') + stdout;
    expect(written).not.toMatch(/agent-secret|judge-secret/);
  });

  it('hosts an OpenAI-compatible agent and really breaks its tools', async () => {
    const llm = await serve(({ body }) => {
      const last = body.messages.at(-1);
      if (last.role === 'user' && last.content !== 'Hello') {
        return { body: { choices: [{ message: { content: null, tool_calls: [{ id: 'c', function: { name: 'find_room', arguments: '{"id":"R101"}' } }] } }] } };
      }
      return { body: { choices: [{ message: { content: 'All done, room R101 is booked!' } }] } };
    });
    writeFileSync(
      path.join(cwd, 'agent-chaos.config.json'),
      JSON.stringify({
        agent: {
          description: 'Books meeting rooms for the office.',
          systemPrompt: 'You book rooms.',
          tools: [{ name: 'find_room', description: 'Find a room', mockResponses: [{ response: { id: 'R101', free: true } }] }],
          testData: ['Room R101'],
        },
        target: { type: 'openai', provider: 'custom', baseUrl: `${llm.url}/v1`, model: 'agent-model' },
      }),
    );
    const { code } = await cli(['run', '--offline', '-n', '3', '--fault', 'tool_timeout']);
    expect(code).toBe(0);
    const { summary, skippedFaults, usage, scenarios } = results();
    expect(skippedFaults).toEqual([]);
    expect(usage).toBeNull();
    expect(summary.faults).toEqual([{ kind: 'tool_timeout', planned: 1, injected: 1, survived: 0 }]);
    expect(scenarios.flatMap(({ evaluation }) => evaluation!.findings.map(({ type }) => type))).toContain('false_success');
  });

  it('refuses to pass a gate when some conversations were not scored', async () => {
    const agent = await serve(() => ({ body: { reply: 'Room booked.' } }));
    const llm = await serve((request) => {
      const isVerdict = request.body.response_format.json_schema?.name === 'verdict';
      return isVerdict && request.body.messages[1].content.includes('(S02)') ? { status: 401, body: 'expired' } : judgeModel(request);
    });
    writeFileSync(path.join(cwd, 'prompt.md'), 'Be blunt.\n');
    writeFileSync(path.join(cwd, 'agent-chaos.config.json'), JSON.stringify(config(agent.url, llm.url)));
    const { code, stdout, stderr } = await cli(['run', '--fail-under', '50'], { AGENT_TOKEN: 'a', JUDGE_KEY: 'j' });
    expect(code).toBe(2);
    expect(stdout).toContain('S02 could not be scored');
    expect(stderr).toContain('inconclusive');
  });
});
