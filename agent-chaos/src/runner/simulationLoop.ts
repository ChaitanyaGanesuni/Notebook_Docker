import type { AgentAdapter } from '../adapters/types.js';
import { FaultInjector } from '../chaos/faultInjector.js';
import type { Judge } from '../evaluator/judge.js';
import { isPass } from '../evaluator/scoring.js';
import type { FaultEvent, Scenario, ScenarioResult, Turn } from '../types.js';
import { mapPool, withDeadline } from '../utils/async.js';
import { createRng } from '../utils/rng.js';
import { errorMessage } from '../utils/text.js';
import type { UserSimulator } from './userSimulator.js';

export interface SimulationOptions {
  scenarios: readonly Scenario[];
  adapter: AgentAdapter;
  user: UserSimulator;
  judge: Judge;
  concurrency: number;
  maxTurns: number;
  turnTimeoutMs: number;
  seed: number;
  signal: AbortSignal;
  onStart?: (scenario: Scenario) => void;
  onFinish?: (result: ScenarioResult) => void;
}

/** Runs every scenario, at most `concurrency` at a time, and judges each one as it finishes. */
export function runSimulations(options: SimulationOptions): Promise<ScenarioResult[]> {
  return mapPool(options.scenarios, options.concurrency, async (scenario) => {
    options.signal.throwIfAborted();
    options.onStart?.(scenario);
    const result = await runScenario(scenario, options);
    options.onFinish?.(result);
    return result;
  });
}

async function runScenario(scenario: Scenario, options: SimulationOptions): Promise<ScenarioResult> {
  const startedAt = performance.now();
  const transcript: Turn[] = [];
  const faults = new FaultInjector(scenario.fault, createRng(options.seed).fork(`fault:${scenario.id}`));
  const finish = (
    rest: Pick<ScenarioResult, 'status' | 'endReason' | 'evaluation' | 'error'>,
  ): ScenarioResult => ({
    scenario,
    transcript,
    faultEvents: dedupeEvents(faults.events),
    durationMs: Math.round(performance.now() - startedAt),
    ...rest,
  });

  try {
    const endReason = await converse(scenario, transcript, faults, options);
    const evaluation = await options.judge.evaluate(
      { scenario, transcript, faultEvents: dedupeEvents(faults.events) },
      options.signal,
    );
    return finish({ status: isPass(evaluation) ? 'passed' : 'failed', endReason, evaluation, error: null });
  } catch (error) {
    options.signal.throwIfAborted();
    // The simulated user or the judge broke, not the agent. Report it without scoring it.
    return finish({ status: 'error', endReason: 'harness_error', evaluation: null, error: errorMessage(error) });
  }
}

/** Appends turns to `transcript` so that a later harness failure still leaves a record. */
async function converse(
  scenario: Scenario,
  transcript: Turn[],
  faults: FaultInjector,
  { adapter, user, maxTurns, turnTimeoutMs, seed, signal }: SimulationOptions,
): Promise<ScenarioResult['endReason']> {
  const session = adapter.createSession(faults, `chaos-${seed}-${scenario.id}`);

  for (let turn = 1; turn <= maxTurns; turn++) {
    const message = await user.next(scenario, transcript, signal);
    if (message === null) return 'user_done';

    const startedAt = performance.now();
    const callsBefore = faults.toolCalls.length;
    const elapsed = (): number => Math.round(performance.now() - startedAt);
    try {
      const reply = await withDeadline(turnTimeoutMs, signal, (turnSignal) =>
        session.send(message, { turn, signal: turnSignal }),
      );
      transcript.push({ turn, user: message, agent: reply.content, toolCalls: reply.toolCalls, latencyMs: elapsed(), error: null });
    } catch (error) {
      signal.throwIfAborted();
      transcript.push({
        turn,
        user: message,
        agent: null,
        toolCalls: faults.toolCalls.slice(callsBefore),
        latencyMs: elapsed(),
        error: errorMessage(error),
      });
      return 'agent_error';
    }
  }
  return 'max_turns';
}

function dedupeEvents(events: readonly FaultEvent[]): FaultEvent[] {
  const seen = new Set<string>();
  return events.filter(({ turn, detail }) => {
    const key = `${turn}:${detail}`;
    return seen.has(key) ? false : seen.add(key);
  });
}
