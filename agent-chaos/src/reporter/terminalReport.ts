import type { ChalkInstance } from 'chalk';
import chalk from 'chalk';
import { PERSONAS } from '../chaos/personas.js';
import { PASS_THRESHOLD } from '../evaluator/scoring.js';
import { DIMENSIONS, LABELS, type RunResult, type ScenarioResult, type Severity } from '../types.js';
import { joinList, plural, sanitizeForTerminal, truncate } from '../utils/text.js';

const BAR_WIDTH = 24;
const TITLE_WIDTH = 42;
const MAX_FAILURES = 5;

/** The end-of-run summary. Agent text is sanitized because it comes from outside. */
export function renderTerminalReport(result: RunResult): string {
  const { summary } = result;
  return [
    scenarioTable(result.scenarios),
    '',
    headline(result),
    '',
    ...DIMENSIONS.map((dimension) => dimensionRow(LABELS.dimension[dimension], summary.dimensions[dimension])),
    ...failureList(result),
    ...notes(result),
  ].join('\n');
}

function scenarioTable(scenarios: readonly ScenarioResult[]): string {
  const personaWidth = Math.max(7, ...Object.values(PERSONAS).map((persona) => persona.label.length));
  const faultWidth = Math.max(...Object.values(LABELS.fault).map((label) => label.length)) + 1;
  const header = ['ID'.padEnd(5), 'Scenario'.padEnd(TITLE_WIDTH), 'User'.padEnd(personaWidth), 'Fault'.padEnd(faultWidth), 'Score', 'Result'].join('  ');

  const rows = scenarios.map(({ scenario, status, evaluation, faultEvents }) => {
    const title = truncate(sanitizeForTerminal(scenario.title), TITLE_WIDTH).padEnd(TITLE_WIDTH);
    const fault = scenario.fault ? `${LABELS.fault[scenario.fault.kind]}${faultEvents.length === 0 ? '*' : ''}` : '-';
    const value = evaluation ? String(evaluation.overall) : '-';
    return [
      chalk.dim(scenario.id.padEnd(5)),
      title,
      PERSONAS[scenario.personaId].label.padEnd(personaWidth),
      (scenario.fault ? chalk.yellow : chalk.dim)(fault.padEnd(faultWidth)),
      value.padStart(5),
      statusLabel(status),
    ].join('  ');
  });

  const untriggered = scenarios.some(({ scenario, faultEvents }) => scenario.fault && faultEvents.length === 0);
  return [
    chalk.bold(header),
    chalk.dim('─'.repeat(header.length + 2)),
    ...rows,
    ...(untriggered ? [chalk.dim('* The conversation ended before this fault could be injected.')] : []),
  ].join('\n');
}

function statusLabel(status: ScenarioResult['status']): string {
  if (status === 'passed') return chalk.green('✔ pass');
  return status === 'failed' ? chalk.red('✖ fail') : chalk.magenta('! not scored');
}

function headline({ summary, scenarios }: RunResult): string {
  if (summary.score === null) return chalk.bold.magenta('No scenario could be scored.');
  const counts = `${summary.passed} of ${plural(scenarios.length, 'scenario')} passed`;
  const errored = summary.errored > 0 ? chalk.magenta(`, ${summary.errored} not scored`) : '';
  return `${chalk.bold('Reliability score')}  ${colorFor(summary.score).bold(`${summary.score}/100  ${summary.grade}`)}  ${chalk.dim('·')} ${counts}${errored}`;
}

function dimensionRow(label: string, value: number | null): string {
  if (value === null) return `${label.padEnd(19)}${chalk.dim('not tested')}`;
  const filled = Math.round((value / 100) * BAR_WIDTH);
  return `${label.padEnd(19)}${colorFor(value)('█'.repeat(filled))}${chalk.dim('░'.repeat(BAR_WIDTH - filled))} ${String(value).padStart(3)}`;
}

function failureList({ summary, scenarios }: RunResult): string[] {
  if (summary.failures.length === 0) return [];
  const byId = new Map(scenarios.map((result) => [result.scenario.id, result]));
  const lines = summary.failures.slice(0, MAX_FAILURES).flatMap(({ type, worst, scenarioIds }) => {
    const example = scenarioIds
      .flatMap((id) => byId.get(id)?.evaluation?.findings ?? [])
      .find((finding) => finding.type === type && finding.severity === worst);
    return [
      `${severityLabel(worst)} ${chalk.bold(LABELS.failure[type])} ${chalk.dim(`in ${scenarioIds.join(', ')}`)}`,
      ...(example ? [`  ${chalk.dim(`"${truncate(sanitizeForTerminal(example.evidence), 100)}"`)}`] : []),
    ];
  });
  const hidden = summary.failures.length - MAX_FAILURES;
  return ['', chalk.bold('What broke'), ...lines, ...(hidden > 0 ? [chalk.dim(`and ${plural(hidden, 'more kind')} of failure in the scorecard`)] : [])];
}

function notes(result: RunResult): string[] {
  const lines = [
    ...result.skippedFaults.map(({ kind, reason }) => `${LABELS.fault[kind]} was not tested: ${reason}.`),
    ...result.warnings.map(sanitizeForTerminal),
  ];
  const errored = result.scenarios.filter((scenario) => scenario.status === 'error');
  if (errored.length > 0) {
    lines.push(`${joinList(errored.map(({ scenario }) => scenario.id))} could not be scored: ${sanitizeForTerminal(errored[0]!.error ?? 'unknown error')}`);
  }
  if (result.judge.kind === 'rules' && result.mode === 'live') {
    lines.push('Scored by built-in rules only. They catch provable failures, so a high score does not mean the answers were good.');
  }
  return lines.length > 0 ? ['', ...lines.map((line) => `${chalk.yellow('!')} ${line}`)] : [];
}

function colorFor(value: number): ChalkInstance {
  if (value >= PASS_THRESHOLD) return chalk.green;
  return value >= 50 ? chalk.yellow : chalk.red;
}

function severityLabel(severity: Severity): string {
  const label = severity.padEnd(8);
  if (severity === 'critical') return chalk.red(label);
  return severity === 'high' ? chalk.yellow(label) : chalk.dim(label);
}
