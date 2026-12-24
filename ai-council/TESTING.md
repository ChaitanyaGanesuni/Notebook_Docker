# Testing

```bash
npm run check                      # types, lint, unit and integration tests, build
npm run test:e2e                   # builds, then drives the app in a phone-sized browser
npx vitest run tests/unit          # only the fast ones
npx vitest run -t "Devil's"        # tests whose name matches
```

The browser tests need Chromium once: `npx playwright install chromium`. If you already have one, point to it with `CHROMIUM_PATH=/path/to/chromium`.

No test needs a key, spends money or uses the internet.

## The stand-in model

`tests/helpers/model-server.ts` is a small HTTP server that speaks the Anthropic and OpenAI-compatible protocols. The app under test sends it real requests over real sockets, with streaming, and the answers are built from what the app asked. A test can also make it fail: wrong key, no credit, rate limit, timeout, broken JSON, a refusal or a cut connection.

It lives in `tests/` only. The app has no code path that swaps in made-up answers. When a provider fails, the meeting shows the failure.

## What is covered

| Area | File | Examples |
| --- | --- | --- |
| The people | `unit/people.test.ts` | Everyone has principles, a voice and sources. The prompt forbids claiming to be the person. The sample contains none of the real quotations |
| Choosing the council | `unit/selection.test.ts` | Different problems get different experts, three to seven, never two for one seat |
| Debate rules | `unit/debate.test.ts` | At least two rounds, never beyond the maximum, objections tracked until answered |
| Scores and votes | `unit/scoring.test.ts`, `unit/voting.test.ts` | Weights, ties, thin evidence, dissent that the summary left out |
| Validation and limits | `unit/validation.test.ts`, `unit/limits.test.ts` | Repairing model output, budgets, request limits |
| Execution | `unit/execution.test.ts` | Approval gates, task dependencies, projections |
| Security | `unit/security.test.ts` | Prompt injection, private addresses, encryption, cookies, cross-site requests |
| A whole meeting | `integration/meeting.test.ts` | Separate openings, real debate, resuming, spent budget, members who drop out |
| Providers | `integration/providers.test.ts` | Streaming, retries, every kind of failure |
| Research | `integration/research.test.ts` | Citations, invented links removed, hostile pages |
| Storage | `integration/storage.test.ts` | The same tests on SQLite and PostgreSQL, separate owners, backups |
| Reports | `integration/reports.test.ts` | PDF, Markdown, JSON, spreadsheet formulas, the simulation note |
| HTTP API | `integration/api.test.ts` | From a problem to a file, access rules, bad input |
| In the browser | `e2e/*.spec.ts` | The full journey on a phone, playback, installing, offline page, lost connection, passcodes, missing key |

The PostgreSQL tests start their own server when PostgreSQL is installed. You can also set `TEST_DATABASE_URL` to an **empty** database. Without either they are skipped, and the output says so.

## What is not covered

- **Real models.** Whether an answer is wise, or sounds like the person, cannot be asserted in a test. Run a real meeting and read it.
- **Real search services.** Their responses are recorded shapes, not live calls.
- **Other browsers.** The tests use Chromium, which Chrome on Android is built on. Safari and Firefox are untested.

## Checking a real provider by hand

1. Add the key in Settings and press **Test the connection**. This makes one small real call.
2. Start a meeting with three experts and two rounds. Use a cheap model first.
3. In **Full record**, check that the openings differ and that objections name real claims.
4. Compare the usage shown with your provider's own dashboard.
