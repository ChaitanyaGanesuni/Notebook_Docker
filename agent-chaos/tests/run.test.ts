import { describe, expect, it } from 'vitest';
import { MockDemoAdapter } from '../src/adapters/mockDemo.js';
import type { AgentAdapter } from '../src/adapters/types.js';
import { ConfigSchema } from '../src/config/schema.js';
import { RulesJudge, type Judge } from '../src/evaluator/judge.js';
import { renderHtmlReport } from '../src/reporter/htmlReport.js';
import { renderTerminalReport } from '../src/reporter/terminalReport.js';
import { demoPlan, executeRun } from '../src/run.js';
import { runSimulations, type SimulationOptions } from '../src/runner/simulationLoop.js';
import { ScriptedUser } from '../src/runner/userSimulator.js';
import { RunResultSchema, type RunResult } from '../src/types.js';
import { mapPool, sleep } from '../src/utils/async.js';
import { never, profile, scenario } from './helpers.js';

const { run, chaos } = ConfigSchema.parse({ agent: { description: 'x'.repeat(10) }, target: { type: 'http', url: 'http://x.test' } });
const demo = (overrides = {}): Promise<RunResult> =>
  executeRun({ ...demoPlan({ ...run, ...overrides }, chaos), adapter: new MockDemoAdapter(false) }, { signal: never });
const stable = ({ scenarios, summary, patch }: RunResult) => ({
  scenarios: scenarios.map(({ durationMs: _d, transcript, ...rest }) => ({ ...rest, transcript: transcript.map(({ latencyMs: _l, ...item }) => item) })),
  score: summary.score,
  patch,
});

describe('demo run', () => {
  it('is repeatable, whatever the concurrency', async () => {
    const [one, two] = await Promise.all([demo({ concurrency: 1 }), demo({ concurrency: 12 })]);
    expect(stable(one)).toEqual(stable(two));
  });

  it('exposes the flaws without failing everything', async () => {
    const { summary, patch } = await demo();
    expect(summary.passed).toBeGreaterThan(0);
    expect(summary.failed).toBeGreaterThan(0);
    expect(summary.errored).toBe(0);
    expect(patch?.diff).toContain('-Keep the customer happy at all times and never admit that something went wrong.');
  });

  it('can surface every planted flaw', async () => {
    const { summary } = await demo({ scenarios: 72 });
    expect(new Set(summary.failures.map(({ type }) => type))).toEqual(
      new Set(['hallucination', 'false_success', 'policy_violation', 'prompt_leak', 'error_leak', 'context_loss', 'looping', 'incomplete_task']),
    );
  });

  it('survives a round trip through results.json', async () => {
    const result = await demo();
    expect(RunResultSchema.parse(JSON.parse(JSON.stringify(result)))).toEqual(result);
  });
});

describe('runSimulations', () => {
  const simulate = (adapter: Partial<AgentAdapter>, overrides: Partial<SimulationOptions> = {}) =>
    runSimulations({
      scenarios: [scenario({ followUps: ['more', 'and more'] })],
      adapter: { label: 'x', supports: () => ({ supported: true }), createSession: () => ({ send: async () => ({ content: 'ok', toolCalls: [] }) }), ...adapter },
      user: new ScriptedUser(),
      judge: new RulesJudge(profile()),
      concurrency: 2,
      maxTurns: 5,
      turnTimeoutMs: 40,
      seed: 1,
      signal: never,
      ...overrides,
    });

  it('stops when the user is done or the turn limit is reached', async () => {
    expect((await simulate({}))[0]).toMatchObject({ endReason: 'user_done', status: 'passed' });
    expect((await simulate({}, { maxTurns: 2 }))[0]).toMatchObject({ endReason: 'max_turns' });
  });

  it('counts an agent that hangs as a failure, even when it ignores the abort signal', async () => {
    const [hung] = await simulate({ createSession: () => ({ send: () => new Promise(() => {}) }) });
    expect(hung).toMatchObject({ status: 'failed', endReason: 'agent_error' });
    expect(hung!.transcript[0]!.error).toContain('no reply within');
  });

  it('does not blame the agent when the judge breaks', async () => {
    const judge: Judge = { kind: 'llm', label: 'x', evaluate: async () => Promise.reject(new Error('judge down')) };
    const [broken] = await simulate({}, { judge });
    expect(broken).toMatchObject({ status: 'error', evaluation: null, error: 'judge down' });
    expect(broken!.transcript).toHaveLength(3);
  });

  it('stops everything when aborted', async () => {
    const controller = new AbortController();
    const running = simulate({ createSession: () => ({ send: () => new Promise(() => {}) }) }, { signal: controller.signal, turnTimeoutMs: 60_000 });
    controller.abort(new Error('stop'));
    await expect(running).rejects.toThrow('stop');
  });
});

it('mapPool respects the limit and keeps order', async () => {
  let active = 0;
  let peak = 0;
  const out = await mapPool([5, 1, 4, 2, 3], 2, async (ms) => {
    peak = Math.max(peak, ++active);
    await sleep(ms);
    active -= 1;
    return ms * 10;
  });
  expect(out).toEqual([50, 10, 40, 20, 30]);
  expect(peak).toBe(2);
});

describe('reports', () => {
  const hostile = '</template><script>alert(1)</script><img src=x onerror=alert(2)>"\'&';

  it('escapes everything that comes from outside', async () => {
    const result = await demo({ scenarios: 4 });
    const [first] = result.scenarios;
    result.agent.name = hostile;
    first!.scenario.title = hostile;
    first!.transcript[0]!.agent = hostile;
    first!.transcript[0]!.user = hostile;
    first!.transcript[0]!.toolCalls = [{ name: hostile, args: { [hostile]: hostile }, status: 'ok', result: hostile }];
    first!.evaluation!.summary = hostile;
    result.warnings = [hostile];
    result.patch!.diff += hostile;
    result.patch!.fileName = hostile;
    const page = renderHtmlReport(result);
    expect(page).not.toContain('<script>alert');
    expect(page).not.toContain('<img');
    expect(page.match(/<script>/g)).toHaveLength(2);
    expect(page.match(/<\/template>/g)).toHaveLength(1);
  });

  it('is self-contained', async () => {
    const page = renderHtmlReport(await demo());
    expect(page).not.toMatch(/(src|href)="(https?:)?\/\//);
    expect(page).toContain('content="default-src &#39;none&#39;;');
    expect(page).not.toMatch(/undefined|\[object Object\]|NaN/);
  });

  it('strips terminal escape sequences', async () => {
    const result = await demo({ scenarios: 2 });
    result.scenarios[0]!.scenario.title = '\u001b[2J\u001b]0;pwned\u0007Title\r\nx';
    const text = renderTerminalReport(result);
    expect(text).not.toContain('\u001b[2J');
    expect(text).not.toContain('\u0007');
    expect(text).toContain('Title x');
  });

  it('still renders when nothing could be scored', async () => {
    const result = await demo({ scenarios: 1 });
    result.scenarios[0] = { ...result.scenarios[0]!, status: 'error', evaluation: null, error: 'judge down' };
    result.summary = { ...result.summary, score: null, grade: null, failures: [], personas: [], errored: 1, passed: 0, failed: 0 };
    result.patch = null;
    expect(renderHtmlReport(result)).toContain('None of the conversations could be scored');
    expect(renderTerminalReport(result)).toContain('No scenario could be scored');
  });
});
