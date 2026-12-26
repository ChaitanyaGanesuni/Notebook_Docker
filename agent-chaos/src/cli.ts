#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { setMaxListeners } from 'node:events';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import chalk from 'chalk';
import { Command, InvalidArgumentError, Option } from 'commander';
import ora from 'ora';
import { z } from 'zod';
import { CONFIG_FILE, ConfigError, loadConfig, loadDotEnv, type ConfigOverrides } from './config/load.js';
import { starterConfig } from './config/init.js';
import { ConfigSchema, PROVIDER_PRESETS, PROVIDERS, type Provider } from './config/schema.js';
import { renderHtmlReport } from './reporter/htmlReport.js';
import { renderTerminalReport } from './reporter/terminalReport.js';
import { demoPlan, executeRun, livePlan, writeArtifacts, type RunPlan } from './run.js';
import { FAULT_KINDS, LABELS, PERSONA_IDS, RunResultSchema, type FaultKind, type PersonaId, type RunResult } from './types.js';
import { errorMessage, plural, sanitizeForTerminal } from './utils/text.js';
import { VERSION } from './version.js';

const EXIT = { ok: 0, belowThreshold: 1, error: 2, interrupted: 130 } as const;

interface RunFlags {
  demo?: boolean;
  config?: string;
  url?: string;
  responsePath?: string;
  description?: string;
  scenarios?: number;
  concurrency?: number;
  maxTurns?: number;
  seed?: number;
  persona?: PersonaId[];
  fault?: (FaultKind | 'none')[];
  offline?: boolean;
  failUnder?: number;
  out?: string;
  open?: boolean;
}

function number(value: string): number {
  const parsed = Number(value);
  if (value.trim() === '' || !Number.isFinite(parsed)) throw new InvalidArgumentError('Expected a number.');
  return parsed;
}

const program = new Command()
  .name('agent-chaos')
  .description('Chaos Monkey for AI agents: stress-test an agent, score its reliability, and get a prompt patch.')
  .version(VERSION)
  .showHelpAfterError('Run with --help to see all options.')
  .configureOutput({ outputError: (text, write) => write(chalk.red(text)) });

program
  .command('run')
  .description('stress-test an agent and write a Reliability Scorecard')
  .option('--demo', 'test the built-in flawed support agent (no setup, no API key, no network)')
  .option('-c, --config <file>', `config file (default: ${CONFIG_FILE})`)
  .option('--url <url>', 'agent endpoint that accepts a JSON POST')
  .option('--response-path <path>', 'where the reply text is in the response, such as data.reply')
  .option('--description <text>', 'what your agent does; scenarios are generated from this')
  .option('-n, --scenarios <count>', 'number of conversations to simulate', number)
  .option('-p, --concurrency <count>', 'conversations to run in parallel', number)
  .option('--max-turns <count>', 'longest conversation, in user messages', number)
  .option('--seed <number>', 'repeat the same mix of users, tasks, and faults', number)
  .addOption(new Option('--persona <ids...>', 'only use these simulated users').choices(PERSONA_IDS))
  .addOption(new Option('--fault <kinds...>', 'only inject these faults').choices([...FAULT_KINDS, 'none']))
  .option('--offline', 'use templates and rule-based checks instead of a judge model')
  .option('--fail-under <score>', 'exit with code 1 when the score is lower than this', number)
  .option('-o, --out <dir>', 'folder for the report files')
  .option('--open', 'open the scorecard when finished')
  .action(async (flags: RunFlags) => {
    const cwd = process.cwd();
    const { plan, outDir, failUnder } = prepare(flags, cwd);
    const result = await runWithProgress(plan);
    const artifacts = writeArtifacts(result, path.resolve(cwd, outDir));

    const show = (file: string): string => chalk.cyan(path.relative(cwd, file) || file);
    console.log(`\n${renderTerminalReport(result)}\n`);
    console.log(`Scorecard     ${show(artifacts.scorecard)}`);
    if (artifacts.patch) console.log(`Prompt patch  ${show(artifacts.patch)}`);
    console.log(`Raw results   ${show(artifacts.results)}`);
    if (result.usage) {
      const { calls, inputTokens, outputTokens } = result.usage;
      console.log(chalk.dim(`\nJudge model usage: ${plural(calls, 'call')}, ${inputTokens.toLocaleString('en')} input and ${outputTokens.toLocaleString('en')} output tokens`));
    }
    if (flags.open) openFile(artifacts.scorecard);
    process.exitCode = exitCodeFor(result, failUnder);
  });

program
  .command('init')
  .description(`create ${CONFIG_FILE} in this folder`)
  .option('--url <url>', 'your agent endpoint', 'http://localhost:3000/chat')
  .addOption(new Option('--provider <name>', 'judge model provider').choices(PROVIDERS).default('openai'))
  .option('--model <id>', 'judge model', 'your-judge-model')
  .option('--force', 'overwrite an existing config')
  .action((flags: { url: string; provider: Provider; model: string; force?: boolean }) => {
    const file = path.resolve(CONFIG_FILE);
    if (existsSync(file) && !flags.force) throw new ConfigError(`${CONFIG_FILE} already exists. Pass --force to overwrite it.`);
    const config = starterConfig(flags);
    const checked = ConfigSchema.safeParse(config);
    if (!checked.success) throw new ConfigError(z.prettifyError(checked.error));
    writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);

    const { apiKeyEnv, keyRequired } = PROVIDER_PRESETS[flags.provider];
    console.log(`${chalk.green('✔')} Created ${chalk.cyan(CONFIG_FILE)}\n`);
    console.log('Next:');
    console.log('  1. Describe your agent, its policies, and some test data in the config');
    console.log(keyRequired ? `  2. Set ${apiKeyEnv} in your environment or in a .env file` : `  2. Make sure ${flags.provider} is running`);
    console.log(`  3. Run ${chalk.cyan('agent-chaos run')}`);
  });

program
  .command('report')
  .description('rebuild the scorecard from a results.json file')
  .argument('[results]', 'path to results.json', 'agent-chaos-report/results.json')
  .option('-o, --out <file>', 'where to write the HTML (default: scorecard.html next to the results)')
  .option('--open', 'open the scorecard when finished')
  .action((file: string, flags: { out?: string; open?: boolean }) => {
    const source = path.resolve(file);
    const result = readResults(source);
    const target = flags.out ? path.resolve(flags.out) : path.join(path.dirname(source), 'scorecard.html');
    writeFileSync(target, renderHtmlReport(result));
    console.log(`${renderTerminalReport(result)}\n\nScorecard     ${chalk.cyan(path.relative(process.cwd(), target) || target)}`);
    if (flags.open) openFile(target);
  });

function prepare(flags: RunFlags, cwd: string): { plan: RunPlan; outDir: string; failUnder: number | undefined } {
  const overrides: ConfigOverrides = {
    ...(flags.url !== undefined && { url: flags.url }),
    ...(flags.responsePath !== undefined && { responsePath: flags.responsePath }),
    ...(flags.description !== undefined && { description: flags.description }),
    run: definedOnly({
      scenarios: flags.scenarios,
      concurrency: flags.concurrency,
      maxTurns: flags.maxTurns,
      seed: flags.seed,
    }),
    chaos: definedOnly({
      personas: flags.persona,
      faults: flags.fault && flags.fault.filter((fault): fault is FaultKind => fault !== 'none'),
    }),
    report: definedOnly({ outDir: flags.out, failUnder: flags.failUnder }),
  };

  if (flags.demo) {
    if (flags.url || flags.config) throw new ConfigError('--demo uses the built-in agent. Remove --url or --config, or drop --demo.');
    const sections = z
      .object({ run: ConfigSchema.shape.run, chaos: ConfigSchema.shape.chaos, report: ConfigSchema.shape.report })
      .safeParse({ run: overrides.run, chaos: overrides.chaos, report: overrides.report });
    if (!sections.success) throw new ConfigError(`Invalid options:\n${z.prettifyError(sections.error)}`);
    const { run, chaos, report } = sections.data;
    return { plan: demoPlan(run, chaos), outDir: report.outDir, failUnder: report.failUnder };
  }

  loadDotEnv(cwd);
  const config = loadConfig({ cwd, overrides, env: process.env, ...(flags.config !== undefined && { configPath: flags.config }) });
  return {
    plan: livePlan(config, process.env, flags.offline ?? false),
    outDir: config.report.outDir,
    failUnder: config.report.failUnder,
  };
}

function definedOnly<T extends object>(values: T): { [K in keyof T]?: NonNullable<T[K]> } {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as {
    [K in keyof T]?: NonNullable<T[K]>;
  };
}

async function runWithProgress(plan: RunPlan): Promise<RunResult> {
  const { scenarios: total, concurrency, seed } = plan.run;
  console.log(
    `${chalk.bold('agent-chaos')} ${chalk.dim(VERSION)}\n${sanitizeForTerminal(plan.profile.name)} ${chalk.dim(`· ${plan.adapter.label} · ${plural(total, 'scenario')}, ${concurrency} at a time · seed ${seed}`)}\n`,
  );

  const controller = new AbortController();
  // Every running conversation listens on this signal, and Node 20 calls more than 10 listeners a leak.
  setMaxListeners(0, controller.signal);
  const interrupt = (): void => {
    if (controller.signal.aborted) process.exit(EXIT.interrupted);
    controller.abort(new Interrupted());
  };
  // Not `once`: ora's exit hook kills the process if it finds no other SIGINT listener still attached.
  process.on('SIGINT', interrupt);
  // stdin handling is left to the terminal so Ctrl+C always reaches the handler above.
  // Some CI runners and "docker exec -t" report a terminal 0 columns wide, and ora then never stops drawing.
  const spinner = ora({ discardStdin: false, ...(process.stderr.columns === 0 && { isEnabled: false }) });
  const running = new Map<string, string>();
  let finished = 0;
  let failed = 0;
  const update = (): void => {
    const current = [...running.values()].at(-1);
    spinner.text = `Running ${finished}/${total}${failed > 0 ? chalk.red(` · ${failed} failed`) : ''}${current ? chalk.dim(` · ${current}`) : ''}`;
  };

  try {
    const result = await executeRun(plan, {
      signal: controller.signal,
      onPhase: (phase) => {
        if (phase === 'preflight') spinner.start('Checking that the agent answers');
        if (phase === 'generate') spinner.start(plan.llm ? 'Writing scenarios' : 'Preparing scenarios');
        if (phase === 'simulate') update();
        if (phase === 'patch') spinner.text = 'Looking for prompt fixes';
      },
      onStart: (scenario) => {
        const fault = scenario.fault ? ` + ${LABELS.fault[scenario.fault.kind].toLowerCase()}` : '';
        running.set(scenario.id, sanitizeForTerminal(`${scenario.id} ${scenario.title}${fault}`));
        update();
      },
      onFinish: ({ scenario, status }) => {
        running.delete(scenario.id);
        finished += 1;
        if (status !== 'passed') failed += 1;
        update();
      },
    });
    const spent = result.scenarios.reduce((sum, scenario) => sum + scenario.durationMs, 0);
    spinner.succeed(
      `Ran ${plural(result.summary.turns, 'turn')} across ${plural(total, 'conversation')} in ${seconds(result.durationMs)} ${chalk.dim(`(${seconds(spent)} one at a time)`)}`,
    );
    return result;
  } catch (error) {
    spinner.stop();
    throw error;
  } finally {
    process.removeListener('SIGINT', interrupt);
  }
}

class Interrupted extends Error {
  override name = 'Interrupted';
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function exitCodeFor({ summary }: RunResult, failUnder: number | undefined): number {
  if (summary.score === null) return EXIT.error;
  if (failUnder === undefined) return EXIT.ok;
  if (summary.score < failUnder) {
    console.error(chalk.red(`\nScore ${summary.score} is below the required ${failUnder}.`));
    return EXIT.belowThreshold;
  }
  if (summary.errored > 0) {
    // Passing a gate on partial results would hide whatever the missing scenarios had to say.
    console.error(chalk.red(`\nThe score meets ${failUnder}, but ${plural(summary.errored, 'scenario')} could not be scored, so the gate is inconclusive.`));
    return EXIT.error;
  }
  return EXIT.ok;
}

function readResults(file: string): RunResult {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new ConfigError(`Could not read results: ${errorMessage(error)}`);
  }
  const parsed = RunResultSchema.safeParse(json);
  if (!parsed.success) throw new ConfigError(`${file} is not an agent-chaos results file:\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

function openFile(file: string): void {
  const [command, args] =
    process.platform === 'darwin'
      ? ['open', [file]]
      : process.platform === 'win32'
        ? ['explorer.exe', [file]]
        : ['xdg-open', [file]];
  const child = spawn(command as string, args as string[], { stdio: 'ignore', detached: true });
  child.on('error', () => console.error(chalk.dim(`Could not open a browser. Open ${file} yourself.`)));
  child.unref();
}

try {
  await program.parseAsync();
} catch (error) {
  if (error instanceof Interrupted) {
    console.error('\nStopped. No report was written.');
    process.exitCode = EXIT.interrupted;
  } else {
    const isExpected = error instanceof ConfigError;
    console.error(chalk.red(isExpected ? error.message : `Unexpected error: ${errorMessage(error)}`));
    if (!isExpected && process.env.DEBUG) console.error(error);
    process.exitCode = EXIT.error;
  }
}
