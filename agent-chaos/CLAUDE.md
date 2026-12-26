# agent-chaos

CLI that stress-tests AI agents with simulated users and injected faults, scores them, and suggests a system prompt patch. TypeScript, ESM, Node 20.12+.

## Commands

- `npm run demo`: full run against the built-in agent, from source. Fastest way to see a change.
- `npm run check`: typecheck, tests, build. Must pass before every commit.
- `npx vitest run tests/chaos.test.ts`: one test file.
- `npm run dev -- run --help`: any CLI command from source.

## How a run flows

`cli.ts` parses flags, `config/load.ts` resolves settings and secrets, and `run.ts` drives everything else:

1. `chaos/scenarioGen.ts` plans slots (category, persona, fault, task), then an LLM or a template writes the words.
2. `runner/simulationLoop.ts` runs conversations in parallel. `runner/userSimulator.ts` plays the user and `adapters/*` reach the agent.
3. `chaos/faultInjector.ts` delivers one planned fault per conversation and records whether it landed.
4. `evaluator/checks.ts` finds provable failures, `judge.ts` adds LLM findings, and `scoring.ts` turns both into numbers.
5. `evaluator/patcher.ts` turns failures into prompt edits and computes the diff.
6. `reporter/*` renders the `RunResult`. Reporters never compute scores. `reporter/htmlReport.ts` assembles the page from `reporter/html/*`.

`src/types.ts` owns the domain model. Define a Zod schema there first and infer the type from it.

## Rules that keep results honest

- Never claim a fault that did not happen. An adapter that cannot deliver one returns `supported: false` with a reason, and only entries in `faultEvents` count as injected.
- Keep agent failures and harness failures apart. An agent that errors or hangs fails its scenario. A broken judge or simulated user gives status `error`, which is never scored.
- Never downgrade quietly. Missing judge model, missing key, unreadable output: stop with a `ConfigError` that says how to fix it.
- Rule-based checks prefer missing a problem over inventing one. Every new check needs a test for a reply that looks similar but is fine.
- Findings cap scores. Do not let a judge's number overrule a high or critical finding.
- The same seed must plan the same run at any concurrency. Use `createRng(seed).fork(label)`, never `Math.random()`, in anything that affects results.
- The LLM proposes prompt edits, and our code computes the diff. Never ask a model to write a diff.

## Security

- Transcripts are untrusted. In HTML, interpolate only through the `html` tag. In the terminal, use `sanitizeForTerminal`. In judge prompts, keep them inside the random fence.
- The scorecard loads nothing external, and its CSP allows only our two script hashes. In `html/script.ts`, write text with `textContent`, never `innerHTML`.
- Keys come from the environment. Config stores variable names, and keys must never reach `RunResult`, logs, or error messages.
- `--demo` never touches the network.

## The scorecard

- The server renders everything, including every transcript. The script only hides, reveals, and moves it, so the page must stay readable with JavaScript off.
- Animation shows what happened: the pen, the falling score ceiling, a tool call that hangs. Do not add decoration. Every animation ends in the page's resting state, and `still` (reduced motion) must skip it.
- Warm colors only mean severity, violet only means a fault we injected, and neither appears without an icon, a label, or a height that says the same.
- `html/font.ts` is a generated subset of Archivo. Its license is in `licenses/`.
- Tests cannot see layout. After a visual change, open a demo report at desktop and phone width, and play one conversation.

## Extending

- Fault: add it to `FAULT_KINDS`, then `faultInjector.ts`, each adapter's `supports`, `LABELS`, and `FAULT_ABOUT` in `htmlReport.ts`.
- Persona: add it to `PERSONA_IDS`, then `personas.ts`, `FITTING_PERSONAS`, and `FACES` in `html/markup.ts`. `style` must leave identifiers intact.
- Failure type: add it to `FAILURE_TYPES`, then `LABELS`, `AFFECTS` in `scoring.ts`, and `GUARDRAILS` in `patcher.ts`.
- Changing the shape of `RunResult` breaks `agent-chaos report` for old files, so bump `schemaVersion`.

## Dependencies

- Keep runtime dependencies few and compatible with Node 20. That is why commander, chalk, ora, and vitest are not on their latest majors.
- npm 10 crashes with `Cannot read properties of null (reading 'edgesOut')` when it resolves vitest 4 from scratch. The committed lockfile avoids that. If it appears while adding a package, use `npm install --legacy-peer-deps <package>`.
- The npm package is `agent-chaos-cli`. `agent-chaos` on npm is an unrelated project, so never tell users to run `npx agent-chaos`.
