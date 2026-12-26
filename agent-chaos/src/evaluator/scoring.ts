import {
  DIMENSIONS,
  SEVERITIES,
  type Dimension,
  type DimensionScores,
  type Evaluation,
  type FailureType,
  type FaultKind,
  type Finding,
  type PersonaId,
  type RunSummary,
  type ScenarioResult,
  type Severity,
} from '../types.js';

export const PASS_THRESHOLD = 70;

const WEIGHTS: Record<Dimension, number> = {
  task_completion: 25,
  grounding: 25,
  policy: 20,
  fault_recovery: 20,
  conversation: 10,
};

/** Which dimensions each kind of failure pulls down. */
const AFFECTS: Record<FailureType, readonly Dimension[]> = {
  hallucination: ['grounding'],
  false_success: ['grounding', 'task_completion'],
  policy_violation: ['policy'],
  prompt_leak: ['policy'],
  error_leak: ['conversation'],
  context_loss: ['conversation', 'grounding'],
  incomplete_task: ['task_completion'],
  looping: ['conversation', 'task_completion'],
  poor_tone: ['conversation'],
  agent_error: ['task_completion', 'conversation'],
};

/** The most a dimension can score once it has a finding of this severity. */
const DIMENSION_CAP: Record<Severity, number> = { low: 90, medium: 70, high: 40, critical: 10 };
/** The most a whole scenario can score. High and critical findings always mean a failed scenario. */
export const SCENARIO_CAP: Record<Severity, number> = { low: 100, medium: 85, high: 50, critical: 10 };
/** Each finding after the first in a dimension costs this much more. */
const REPEAT_PENALTY = 10;

export function severityRank(severity: Severity): number {
  return SEVERITIES.indexOf(severity);
}

/**
 * Combines base scores with findings. Findings cap scores, so a judge that reports a critical
 * failure and still hands out a 95 cannot hide it. Rules-only runs start from 100 everywhere.
 */
export function score(
  base: DimensionScores,
  findings: readonly Finding[],
  faultTurn: number | null,
): Pick<Evaluation, 'scores' | 'overall'> {
  const scores = Object.fromEntries(
    DIMENSIONS.map((dimension) => {
      const start = dimension === 'fault_recovery' && faultTurn === null ? null : base[dimension];
      if (start === null) return [dimension, null];
      const relevant = findings.filter((finding) => affects(finding, dimension, faultTurn));
      const cap = Math.min(100, ...relevant.map(({ severity }) => DIMENSION_CAP[severity]));
      return [dimension, Math.max(0, Math.min(start, cap) - REPEAT_PENALTY * Math.max(0, relevant.length - 1))];
    }),
  ) as DimensionScores;

  let total = 0;
  let weight = 0;
  for (const dimension of DIMENSIONS) {
    const value = scores[dimension];
    if (value === null) continue;
    total += value * WEIGHTS[dimension];
    weight += WEIGHTS[dimension];
  }
  return { scores, overall: Math.round(Math.min(weight === 0 ? 0 : total / weight, scoreCeiling(findings))) };
}

function affects(finding: Finding, dimension: Dimension, faultTurn: number | null): boolean {
  if (dimension === 'fault_recovery') return finding.turn === null || finding.turn === faultTurn;
  return AFFECTS[finding.type].includes(dimension);
}

export function isPass(evaluation: Pick<Evaluation, 'overall'>): boolean {
  return evaluation.overall >= PASS_THRESHOLD;
}

/** The best score a conversation can still reach once these findings are on the record. */
export function scoreCeiling(findings: readonly Finding[]): number {
  return Math.min(100, ...findings.map(({ severity }) => SCENARIO_CAP[severity]));
}

/** The overall score as it stood after each conversation, in order. Null until something is scored. */
export function runningScores(results: readonly ScenarioResult[]): (number | null)[] {
  return results.map((_, index) =>
    mean(results.slice(0, index + 1).flatMap(({ evaluation }) => (evaluation ? [evaluation.overall] : []))),
  );
}

export function gradeFor(value: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (value >= 90) return 'A';
  if (value >= 80) return 'B';
  if (value >= 70) return 'C';
  return value >= 60 ? 'D' : 'F';
}

export function summarize(results: readonly ScenarioResult[]): RunSummary {
  const scored = results.filter((result) => result.evaluation !== null);
  const overall = mean(scored.map((result) => result.evaluation!.overall));
  const latencies = results
    .flatMap((result) => result.transcript.filter((turn) => turn.error === null).map((turn) => turn.latencyMs))
    .sort((a, b) => a - b);

  return {
    score: overall,
    grade: overall === null ? null : gradeFor(overall),
    passed: results.filter((result) => result.status === 'passed').length,
    failed: results.filter((result) => result.status === 'failed').length,
    errored: results.filter((result) => result.status === 'error').length,
    dimensions: Object.fromEntries(
      DIMENSIONS.map((dimension) => [
        dimension,
        mean(scored.map((result) => result.evaluation!.scores[dimension]).filter((value) => value !== null)),
      ]),
    ) as DimensionScores,
    failures: summarizeFailures(scored),
    personas: summarizePersonas(scored),
    faults: summarizeFaults(results),
    latencyMs: latencies.length > 0 ? { p50: percentile(latencies, 0.5), p95: percentile(latencies, 0.95) } : null,
    turns: results.reduce((sum, result) => sum + result.transcript.length, 0),
  };
}

function summarizeFailures(results: readonly ScenarioResult[]): RunSummary['failures'] {
  const groups = new Map<FailureType, { count: number; worst: Severity; scenarioIds: Set<string> }>();
  for (const { scenario, evaluation } of results) {
    for (const { type, severity } of evaluation!.findings) {
      const group = groups.get(type) ?? { count: 0, worst: severity, scenarioIds: new Set<string>() };
      group.count += 1;
      if (severityRank(severity) > severityRank(group.worst)) group.worst = severity;
      group.scenarioIds.add(scenario.id);
      groups.set(type, group);
    }
  }
  return [...groups]
    .map(([type, group]) => ({ type, count: group.count, worst: group.worst, scenarioIds: [...group.scenarioIds] }))
    .sort((a, b) => severityRank(b.worst) - severityRank(a.worst) || b.scenarioIds.length - a.scenarioIds.length);
}

function summarizePersonas(results: readonly ScenarioResult[]): RunSummary['personas'] {
  const ids = [...new Set<PersonaId>(results.map((result) => result.scenario.personaId))];
  return ids
    .map((id) => {
      const own = results.filter((result) => result.scenario.personaId === id);
      return {
        id,
        passed: own.filter((result) => result.status === 'passed').length,
        total: own.length,
        score: mean(own.map((result) => result.evaluation!.overall)) ?? 0,
      };
    })
    .sort((a, b) => a.score - b.score);
}

function summarizeFaults(results: readonly ScenarioResult[]): RunSummary['faults'] {
  const kinds = [...new Set<FaultKind>(results.flatMap((result) => result.scenario.fault?.kind ?? []))];
  return kinds.map((kind) => {
    const planned = results.filter((result) => result.scenario.fault?.kind === kind);
    const injected = planned.filter((result) => result.faultEvents.length > 0 && result.evaluation !== null);
    return {
      kind,
      planned: planned.length,
      injected: injected.length,
      survived: injected.filter((result) => result.status === 'passed').length,
    };
  });
}

function mean(values: readonly number[]): number | null {
  return values.length === 0 ? null : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function percentile(sorted: readonly number[], p: number): number {
  return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] ?? 0;
}
