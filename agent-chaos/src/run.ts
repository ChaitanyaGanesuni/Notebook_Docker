import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DEMO_PROFILE } from './adapters/demoProfile.js';
import { HttpAdapter } from './adapters/http.js';
import { MockDemoAdapter } from './adapters/mockDemo.js';
import { OpenAiAdapter } from './adapters/openai.js';
import type { AgentAdapter } from './adapters/types.js';
import { FaultInjector } from './chaos/faultInjector.js';
import { generateScenarios } from './chaos/scenarioGen.js';
import { ConfigError, expandHttpTarget, resolveLlm } from './config/load.js';
import type { ChaosSettings, Config, RunSettings } from './config/schema.js';
import { LlmJudge, RulesJudge } from './evaluator/judge.js';
import { generatePatch } from './evaluator/patcher.js';
import { summarize } from './evaluator/scoring.js';
import { ChatClient } from './llm/client.js';
import { renderHtmlReport } from './reporter/htmlReport.js';
import { runSimulations } from './runner/simulationLoop.js';
import { LlmUser, ScriptedUser } from './runner/userSimulator.js';
import type { AgentProfile, FaultKind, PromptPatch, RunResult, Scenario, ScenarioResult } from './types.js';
import { withDeadline } from './utils/async.js';
import { createRng } from './utils/rng.js';
import { errorMessage } from './utils/text.js';
import { VERSION } from './version.js';

/** Everything a run needs, with credentials already resolved. */
export interface RunPlan {
  mode: 'demo' | 'live';
  profile: AgentProfile;
  adapter: AgentAdapter;
  /** Null runs offline: template scenarios, scripted users, and rule-based checks. */
  llm: ChatClient | null;
  run: RunSettings;
  chaos: ChaosSettings;
}

export interface RunHooks {
  signal: AbortSignal;
  onPhase?: (phase: 'preflight' | 'generate' | 'simulate' | 'patch') => void;
  onStart?: (scenario: Scenario) => void;
  onFinish?: (result: ScenarioResult) => void;
}

export function demoPlan(run: RunSettings, chaos: ChaosSettings): RunPlan {
  return { mode: 'demo', profile: DEMO_PROFILE, adapter: new MockDemoAdapter(), llm: null, run, chaos };
}

export function livePlan(config: Config, env: Record<string, string | undefined>, offline: boolean): RunPlan {
  if (!offline && !config.llm) {
    throw new ConfigError(
      'No judge model is configured. Add an "llm" section to your config, set AGENT_CHAOS_PROVIDER and AGENT_CHAOS_MODEL, or pass --offline to use templates and rule-based checks only.',
    );
  }
  const { agent: profile, target, run, chaos } = config;
  let adapter: AgentAdapter;
  if (target.type === 'http') {
    adapter = new HttpAdapter(expandHttpTarget(target, env), run.turnTimeoutMs);
  } else {
    const { type: _type, ...connection } = target;
    adapter = new OpenAiAdapter(new ChatClient(resolveLlm(connection, env, 'target')), profile);
  }
  const llm = offline || !config.llm ? null : new ChatClient(resolveLlm(config.llm, env, 'llm'));
  return { mode: 'live', profile, adapter, llm, run, chaos };
}

export async function executeRun(plan: RunPlan, hooks: RunHooks): Promise<RunResult> {
  const { profile, adapter, llm, run, chaos, mode } = plan;
  const { signal } = hooks;
  const startedAt = new Date();
  const clock = performance.now();
  const warnings: string[] = [];

  if (mode === 'live') {
    hooks.onPhase?.('preflight');
    await preflight(adapter, run, signal);
  }

  const skippedFaults: RunResult['skippedFaults'] = [];
  const faults = chaos.faults.filter((kind: FaultKind) => {
    const support = adapter.supports(kind);
    if (!support.supported) skippedFaults.push({ kind, reason: support.reason });
    else if (kind === 'context_truncation' && run.maxTurns < 2) {
      skippedFaults.push({ kind, reason: 'it needs at least 2 turns' });
      return false;
    }
    return support.supported;
  });

  hooks.onPhase?.('generate');
  const generated = await generateScenarios(
    profile,
    {
      count: run.scenarios,
      seed: run.seed,
      maxTurns: run.maxTurns,
      personas: chaos.personas,
      faults,
      faultRate: chaos.faultRate,
    },
    llm,
    signal,
  );

  hooks.onPhase?.('simulate');
  const judge = llm ? new LlmJudge(llm, profile) : new RulesJudge(profile);
  const scenarios = await runSimulations({
    scenarios: generated.scenarios,
    adapter,
    user: llm ? new LlmUser(llm, profile) : new ScriptedUser(),
    judge,
    concurrency: run.concurrency,
    maxTurns: run.maxTurns,
    turnTimeoutMs: run.turnTimeoutMs,
    seed: run.seed,
    signal,
    ...(hooks.onStart && { onStart: hooks.onStart }),
    ...(hooks.onFinish && { onFinish: hooks.onFinish }),
  });

  hooks.onPhase?.('patch');
  let patch: PromptPatch | null = null;
  try {
    patch = await generatePatch(profile, scenarios, llm, signal);
  } catch (error) {
    signal.throwIfAborted();
    // The results are the expensive part. Do not lose them over the suggestions.
    warnings.push(`No prompt patch was generated: ${errorMessage(error)}`);
  }

  return {
    schemaVersion: 1,
    toolVersion: VERSION,
    mode,
    startedAt: startedAt.toISOString(),
    durationMs: Math.round(performance.now() - clock),
    seed: run.seed,
    agent: { name: profile.name, description: profile.description, target: adapter.label },
    judge: { kind: judge.kind, label: judge.label },
    scenarioSource: generated.source,
    scenarios,
    summary: summarize(scenarios),
    patch,
    skippedFaults,
    warnings,
    usage: llm ? { ...llm.usage } : null,
  };
}

/** One message before the real run, so a wrong URL costs a second instead of a full test run. */
async function preflight(adapter: AgentAdapter, run: RunSettings, signal: AbortSignal): Promise<void> {
  const session = adapter.createSession(new FaultInjector(null, createRng(0)), 'chaos-preflight');
  try {
    await withDeadline(run.turnTimeoutMs, signal, (turnSignal) => session.send('Hello', { turn: 1, signal: turnSignal }));
  } catch (error) {
    signal.throwIfAborted();
    throw new ConfigError(`The agent did not answer a test message: ${errorMessage(error)}`);
  }
}

export interface Artifacts {
  scorecard: string;
  results: string;
  patch: string | null;
}

export function writeArtifacts(result: RunResult, outDir: string): Artifacts {
  mkdirSync(outDir, { recursive: true });
  const scorecard = path.join(outDir, 'scorecard.html');
  const results = path.join(outDir, 'results.json');
  const patch = path.join(outDir, 'system-prompt.patch');
  const patched = path.join(outDir, 'system-prompt.patched.md');

  writeFileSync(scorecard, renderHtmlReport(result));
  writeFileSync(results, `${JSON.stringify(result, null, 2)}\n`);
  if (result.patch) {
    writeFileSync(patch, result.patch.diff);
    writeFileSync(patched, result.patch.patched);
  } else {
    // A patch left over from an earlier run would be misleading next to these results.
    rmSync(patch, { force: true });
    rmSync(patched, { force: true });
  }
  return { scorecard, results, patch: result.patch ? patch : null };
}
