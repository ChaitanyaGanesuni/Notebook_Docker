# Architecture

One Next.js app. The browser shows a meeting, the server runs it, the database keeps a complete record of it. There is no queue and no second service, so it runs on a phone-rented codespace as well as on a server.

```
Browser ── HTTPS ──> src/proxy.ts (who may enter)
                        │
             src/app/api/* (checks, limits, owner)
                        │
        src/orchestration/runner ──> orchestrator ──> src/providers ──> model
                        │                │      └───> src/research ──> web
                        │                └── scoring, voting (plain arithmetic)
              live stream (SSE)          │
                        └──── event log in src/database ────> reports, plan, history
```

## How a meeting runs

| # | Step | Who | Runs |
| --- | --- | --- | --- |
| 1 | Brief: category, stakes, what is missing, expertise needed | Chairman | One call |
| 2 | Council chosen. The person may change it | `agents/selection.ts`, no model | |
| 3 | Research, if turned on | `research/` | Searches, then page reads |
| 4 | Openings. This is debate round 1 | Every member | In parallel, isolated |
| 5 | Follow-up research on gaps the members named | `research/` | |
| 6 | Fault lines: where they disagree, which proposal leads | Chairman | One call |
| 7 | Debate, rounds 2 to 5 | Every member | In turn. Devil's Advocate first, backers of the leading proposal last |
| 8 | Right of reply | Members with unanswered objections | |
| 9 | Alternatives and the motion | Chairman | One call |
| 10 | Ballots: ratings and a vote | Every member | In parallel, isolated |
| 11 | Scores and tally | `scoring/`, `voting/`, no model | |
| 12 | Verdict | Chairman, then the rules below | One call |

**Isolation is structural.** An opening or ballot request contains the case, the sources and, for ballots, the public debate. It never contains another member's opening in progress, or another ballot. The tests check the requests that were really sent.

**Every step is an event.** The orchestrator writes each finished step to the event log before starting the next one, and checks the log before each step. A crash, a spent budget or a closed phone costs nothing already paid for: resuming continues after the last event.

**Nothing on screen is staged.** The live room shows words as the provider sends them. The only messages the server can send are the types in `orchestration/live.ts`, and each reflects something that happened.

## Rules the model cannot talk its way around

These are code, applied after the model has answered.

- **Thin evidence ends in "Need more information".** This applies when fewer than two members voted, when half or more asked for more information, or when average confidence is below 35%. The page then shows what the Chairman had proposed and which rule changed it.
- **Dissent cannot vanish.** If the summary leaves out a minority voter, their reason is added from the ballot.
- **Going against the majority is disclosed,** with the Chairman's reason.
- **A fact needs a source that was retrieved.** Otherwise it is relabelled "unverified assumption". Links that no source contained are removed.
- **Scores are arithmetic.** Members rate, the code multiplies. Ratings of options that do not exist are dropped.
- **High stakes always name something for a person to check.**
- **The debate ends.** Two rounds at least, the configured maximum at most, five in any case. It stops early when no serious objection is open, when nobody moves any more, or when 70% of the budget is used.
- **Tasks that act on the outside world need approval.** Spending, publishing, contacting people and changing live systems cannot be started before a person approves them. The app contains no code that performs such actions.

## The people

`agents/registry.ts` defines the seats: job, instructions, evidence rules, limits. `agents/people.ts` defines who sits there: principles, the question they ask first, manner, rhythm, a few sourced phrases, and links. `agents/prompts.ts` joins them and adds the rules of the simulation.

Some people share a seat, such as Linus Torvalds and Werner Vogels. They are never both chosen automatically. `standsInFor` says which topics the second one takes.

To change a person, edit their entry in `people.ts` and their drawing in `components/portrait.tsx`. People added in Settings get no drawing and no borrowed voice, and may not pose as a real person.

## Modules

| Folder | Contains |
| --- | --- |
| `src/agents` | Seats, people, prompts, choosing the council |
| `src/orchestration` | The meeting, debate rules, budget, resuming, live messages, output schemas |
| `src/providers` | Anthropic, OpenAI-compatible (OpenRouter and custom), retries, JSON repair, limits, prices, the sample script |
| `src/research` | Search services, page reading, source quality, evidence rules |
| `src/scoring`, `src/voting` | Arithmetic and verdict rules. No model, no input or output |
| `src/execution` | Plans, the 29 document types, projections, approval rules |
| `src/reports` | One list of blocks, rendered as PDF and Markdown. Separate JSON and spreadsheet |
| `src/database` | Migrations, one repository, SQLite and PostgreSQL drivers |
| `src/security` | Access, encryption, untrusted text, outbound requests, request limits |
| `src/server` | Shared by routes and pages |
| `src/app`, `src/components` | Pages, API routes, interface |

`scoring`, `voting`, `agents` and `lib` do not depend on Next.js, so another front end could reuse them.

## Providers

A provider implements `LlmProvider` in `providers/types.ts`: `stream()` and `listModels()`. The gateway adds what they all need: a time limit, retries for passing failures, checking the answer against a schema with up to two requests for repair, and a record of tokens and cost.

There is no fallback to sample text. A failed call becomes a visible error. If one member fails, the meeting continues without them and says so. If too few are left, it stops and can be resumed.

The sample meeting is a provider of its own. Only sessions created as samples can use it, and they are marked for good.

**Adding one:** implement the interface, then register it in `providers/registry.ts` and in the provider list in `lib/settings.ts`. Research services work the same way through `research/types.ts`.

## Data

SQLite uses Node's built-in driver, so nothing needs compiling. `DATABASE_URL` switches to PostgreSQL. The SQL is written to run on both, and the storage tests run on both.

| Table | Holds |
| --- | --- |
| `sessions`, `events` | A meeting and everything said in it |
| `sources`, `research_queries` | What was found, when, and how good it looks |
| `llm_calls` | Model, tokens, cost, time and result of each call |
| `tasks`, `deliverables`, `reports` | Plan, documents, exports |
| `custom_agents`, `templates`, `settings`, `secrets` | The person's own choices and encrypted keys |

A session copies its settings when it starts. Changing Settings later never alters a past meeting.

## Security

| Risk | Answer |
| --- | --- |
| Keys leaking to the browser | Encrypted with AES-256-GCM. No route returns a key, only its last four characters |
| A stranger using your credit | Without a passcode, only `localhost` is served, also behind a tunnel. The container refuses to start |
| Guessing the passcode | 10 attempts per address and 60 in total, per 15 minutes. Compared in constant time |
| One person seeing another's work | Every query goes through a repository bound to one owner. Another owner's id gives "not found" |
| Requests from other websites | `SameSite` cookie and an origin check on every change |
| Web pages or documents giving orders | They are wrapped as untrusted, their tags are defused, and instruction-like sentences are removed and reported. Agents have no tools, so there is nothing to hijack |
| The server fetching private addresses | Refused before connecting and at every redirect, with size and time limits |
| Harmful text on the page | Model text is rendered as text, never as HTML. A content security policy limits the rest |
| Formulas in exported spreadsheets | Text that could run as a formula is escaped |
| Personal data sent by mistake | A warning before anything is sent, for card, Aadhaar and PAN numbers, passwords and keys |
| Runaway cost | Limits on calls, tokens, dollars and time for each meeting |

Known limits: removing instruction-like text is a filter, not a proof. Request limits are per process. The database itself is not encrypted, so protect the disk and the backups.

## Growing beyond one server

- **More people:** `APP_USERS` separates owners today. To add real accounts, replace `security/auth.ts`. Everything else only asks for an owner id.
- **More servers:** PostgreSQL already lets any copy show a meeting that runs on another. Starting a meeting takes a lease, so two copies never run the same one. Stopping from another copy and shared request limits would need a message channel, such as PostgreSQL `LISTEN`.
- **Longer work:** move `orchestration/runner.ts` to a worker. It needs only the database.
