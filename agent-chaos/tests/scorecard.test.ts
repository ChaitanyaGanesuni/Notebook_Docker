import { createHash } from 'node:crypto';
import { Script } from 'node:vm';
import { applyPatch, createTwoFilesPatch } from 'diff';
import { describe, expect, it } from 'vitest';
import { MockDemoAdapter } from '../src/adapters/mockDemo.js';
import { ConfigSchema } from '../src/config/schema.js';
import { runningScores, scoreCeiling, summarize } from '../src/evaluator/scoring.js';
import { promptLines } from '../src/reporter/html/promptDiff.js';
import { SCRIPT } from '../src/reporter/html/script.js';
import { renderHtmlReport } from '../src/reporter/htmlReport.js';
import { demoPlan, executeRun } from '../src/run.js';
import type { PromptPatch, RunResult, ScenarioResult } from '../src/types.js';
import { faultAt, finding, never, result, scenario, tool, turn } from './helpers.js';

const { run, chaos } = ConfigSchema.parse({ agent: { description: 'x'.repeat(10) }, target: { type: 'http', url: 'http://x.test' } });
const demo = (): Promise<RunResult> => executeRun({ ...demoPlan(run, chaos), adapter: new MockDemoAdapter(false) }, { signal: never });

/** A real run with its conversations swapped for hand-written ones. */
async function reportOf(...scenarios: ScenarioResult[]): Promise<string> {
  return renderHtmlReport({ ...(await demo()), scenarios, summary: summarize(scenarios), patch: null });
}
const scored = (overall: number, findings = [finding()], extra: Partial<ScenarioResult> = {}): ScenarioResult => {
  const base = result(extra, findings);
  return { ...base, status: overall >= 70 ? 'passed' : 'failed', evaluation: { ...base.evaluation!, overall } };
};
const all = (page: string, pattern: RegExp): string[] => [...page.matchAll(pattern)].map((match) => match[1]!);
const unescape = (text: string): string => text.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');

describe('the page', () => {
  it('has a script that parses, and a policy that allows exactly the scripts it contains', async () => {
    expect(() => new Script(SCRIPT)).not.toThrow();
    const page = renderHtmlReport(await demo());
    const hashes = all(page, /<script>([\s\S]*?)<\/script>/g).map((source) => `'sha256-${createHash('sha256').update(source).digest('base64')}'`);
    expect(hashes).toHaveLength(2);
    const policy = unescape(all(page, /Content-Security-Policy" content="([^"]*)"/g)[0]!);
    expect(new Set(policy.match(/'sha256-[^']+'/g))).toEqual(new Set(hashes));
  });

  it('only links to things that are on it', async () => {
    const page = renderHtmlReport(await demo());
    const ids = all(page, /\sid="([^"]+)"/g);
    expect(new Set(ids).size).toBe(ids.length);
    const targets = all(page, /\shref="#([^"]+)"/g);
    expect(targets.length).toBeGreaterThan(30);
    expect(targets.filter((target) => !ids.includes(target))).toEqual([]);
  });

  it('holds every message without the script', async () => {
    const run = await demo();
    const text = unescape(renderHtmlReport(run)).replaceAll('&lt;', '<').replaceAll('&gt;', '>');
    for (const { transcript } of run.scenarios) {
      for (const { user, agent } of transcript) {
        expect(text).toContain(user);
        expect(text).toContain(agent);
      }
    }
  });
});

describe('the trace', () => {
  it('draws one burst per failing turn and ends on the real score', async () => {
    const run = await demo();
    const page = renderHtmlReport(run);
    const failingTurns = run.scenarios.flatMap(({ evaluation }) => [...new Set(evaluation!.findings.map((item) => item.turn).filter((at) => at !== null))]);
    expect(all(page, /class="(burst) /g)).toHaveLength(failingTurns.length);
    const marks = JSON.parse(unescape(all(page, /data-marks="([^"]*)"/g)[0]!)) as { at: number; score: number }[];
    expect(marks).toHaveLength(run.scenarios.length);
    expect(marks.at(-1)).toEqual({ at: 1, score: run.summary.score });
  });

  it('averages only what was scored so far', () => {
    const skipped = result({ status: 'error', evaluation: null });
    expect(runningScores([skipped, scored(100, []), scored(10), skipped, scored(40)])).toEqual([null, 100, 55, 55, 50]);
  });
});

describe('the replay', () => {
  it('lowers the best possible score as findings come in, never raises it, and never undercuts the final score', async () => {
    expect(scoreCeiling([])).toBe(100);
    const run = await demo();
    const page = renderHtmlReport(run);
    for (const { scenario: { id }, evaluation } of run.scenarios) {
      const panel = page.split(`<article class="panel" id="${id}">`)[1]!.split('</article>')[0]!;
      const ceilings = all(panel, /data-ceiling="(\d+)"/g).map(Number);
      expect(ceilings).toHaveLength(evaluation!.findings.length);
      expect(ceilings).toEqual([...ceilings].sort((a, b) => b - a));
      expect(ceilings.at(-1) ?? 100).toBeGreaterThanOrEqual(evaluation!.overall);
      expect(panel).toContain(`data-kind="end" data-score="${evaluation!.overall}"`);
    }
  });

  it('puts the fault right before the call it broke', async () => {
    const page = await reportOf(
      scored(10, [finding()], {
        transcript: [turn(1, 'Hi', 'Done', [tool('first', 'ok'), tool('second', 'timeout')])],
        faultEvents: [faultAt(1)],
        scenario: scenario({ fault: { kind: 'tool_timeout', turn: 1 } }),
      }),
    );
    expect(all(page, /class="step[^"]*" data-kind="(\w+)"/g)).toEqual(['user', 'tool', 'fault', 'tool', 'agent', 'finding', 'end']);
  });

  it('fades what a context wipe erased, and nothing after it', async () => {
    const page = await reportOf(
      scored(50, [finding({ turn: 2, severity: 'high' })], {
        transcript: [turn(1, 'a', 'b'), turn(2, 'c', 'd'), turn(3, 'e', 'f')],
        faultEvents: [faultAt(2, 'context_truncation')],
      }),
    );
    expect(all(page, /class="turn forgotten" id="([^"]+)"/g)).toEqual(['S01-t1']);
  });

  it('copes with conversations that never started or were never scored', async () => {
    const page = await reportOf(
      result({ scenario: scenario({ id: 'S01' }), status: 'error', evaluation: null, error: 'judge down', transcript: [] }),
      result({ scenario: scenario({ id: 'S02' }), transcript: [turn(1, 'Hi', null)] }),
    );
    expect(page).toContain('Not scored: judge down');
    expect(page).toContain('No reply: boom');
    expect(page).not.toMatch(/undefined|\[object Object\]|NaN/);
    expect(await reportOf()).toContain('None of the conversations could be scored');
  });
});

describe('promptLines', () => {
  const body = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`);
  const cases: Record<string, string[]> = {
    'a change in the middle': [...body.slice(0, 9), 'new', ...body.slice(10)],
    'changes far apart': ['top', ...body.slice(1, 19), 'bottom'],
    'only additions at the end': [...body, '', '## Rules', '- one'],
    'only additions at the start': ['intro', ...body],
    'only deletions': [...body.slice(0, 4), ...body.slice(6)],
    'deleting the first line': body.slice(1),
  };

  it.each(Object.entries(cases))('rebuilds both versions after %s', (_, after) => {
    const [before, patched] = [`${body.join('\n')}\n`, `${after.join('\n')}\n`];
    const diff = createTwoFilesPatch('a/prompt.md', 'b/prompt.md', before, patched);
    expect(applyPatch(before, diff)).toBe(patched);
    const lines = promptLines({ source: 'rules', fileName: 'prompt.md', diff, patched, changes: [] } satisfies PromptPatch);
    const text = (skip: string): string => `${lines.filter(({ kind }) => kind !== skip).map((line) => line.text).join('\n')}\n`;
    expect(text('del')).toBe(patched);
    expect(text('add')).toBe(before);
  });
});
