# AI Council

Put a decision to a board of experts. They study it separately, argue, score the options and vote. A Chairman gives the verdict, with the objections left in, and the app turns it into a plan you can work through.

Each seat is played by an AI in the manner of a real, named person: Warren Buffett on money, Linus Torvalds on technology, Charlie Munger as Devil's Advocate, and thirteen more.

| The council | The debate | The verdict |
| --- | --- | --- |
| ![Choosing the council](docs/council.webp) | ![A live debate](docs/debate.webp) | ![The verdict](docs/verdict.webp) |

## Start it

You need Node.js 22.13 or newer.

```bash
cd ai-council
npm ci
npm run build
npm start
```

Open http://localhost:3000 and choose **Watch a sample meeting**. The sample needs no key and costs nothing. It follows a script written in advance, and every screen says so.

No computer? [SETUP.md](SETUP.md) shows how to run it from an Android phone.

## Connect a model

Your own meetings need an AI provider. Add one under **Settings, AI model**, or through the environment:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

After `ant auth login`, start the app with `ANTHROPIC_PROFILE=default`.

**A Claude Pro, Max or Claude Code subscription does not include API use.** The API is billed separately, per use, at https://platform.claude.com.

| Provider | Needs | Cost |
| --- | --- | --- |
| Anthropic | An API key or an `ant` sign-in | Paid per use |
| OpenRouter | An API key | Depends on the model. Some are offered free, with daily limits. The app shows the prices OpenRouter reports |
| Any OpenAI-compatible endpoint | Its address, and a key if it wants one | Yours to know. Ollama on your own computer is free |

Before a meeting starts, the app shows a forecast. For five members, two rounds and no web research it is about 21 model calls:

| Model | Forecast per meeting |
| --- | --- |
| Claude Opus 5.6 | $1.45 |
| Claude Sonnet 5.6 | $0.73 |
| Claude Haiku 5.5 | $0.04 |

These are planning figures from list prices in December 2026, not measurements. A meeting stops at the limit you set, $5 by default.

## What it does

- **Finds the right people.** The Chairman reads the problem, asks about anything essential that is missing, and seats three to seven experts. You can change them.
- **Keeps openings independent.** Every expert answers alone, in a separate call, without seeing the others.
- **Holds a real debate.** At least two rounds. Experts address named claims, must answer serious objections, and can change their minds.
- **Scores and votes.** Members rate each option against weighted criteria. The app does the arithmetic. Votes are cast separately.
- **Gives a verdict that is not a headcount.** The Chairman can go against the majority, but must say so. Dissent is always shown. When the evidence is too thin, the outcome is "Need more information", whatever the model wrote.
- **Shows where claims come from.** Four kinds: sourced fact, interpretation, estimate, unverified assumption. A "fact" without a retrieved source is relabelled, and a link nobody retrieved is removed.
- **Turns the verdict into work.** A task tracker and 29 kinds of document, from budgets to incident timelines. Tasks that spend money, publish or contact people need your approval, and the app never does them itself.
- **Exports** to PDF, Markdown, JSON and a spreadsheet with live formulas.
- **Works on a phone.** Installable, touch-first, light on data. A dropped connection picks up where it left off.

## About the people

The council members are **AI simulations**. They are written from public interviews, books and talks. The real people take no part in this app, have not endorsed it, and have not said what appears in it.

- The prompts forbid claiming to be the person, inventing quotes, memories or private facts, and speaking for them on politics, religion or private life.
- The note is shown on the home screen, when you choose the council, during the meeting, on the verdict and in every export. Exported names are marked "(simulated)".
- The portraits are drawings made for this app, in code. No photographs are used.
- Each person's page lists the sources behind the portrayal. They were found by web search. The pages themselves could not be opened while this was built, so check them before you rely on them.

This suits private use. **Before you publish or sell an app that uses real people's names and likenesses, get permission or legal advice.** Several countries, India among them, protect a person's name, likeness and manner. You can replace anyone in `src/agents/people.ts`, or create your own experts in Settings.

## Limits

- It can be wrong, and it can be wrong with confidence. It is not legal, medical, tax or investment advice.
- Experts share a model unless you give them different ones, so they can share its blind spots.
- Without web research, nobody can check a current price or rule. The app labels such claims.
- A meeting runs inside the server process. If the server restarts, the meeting pauses. Press **Resume the meeting** and it goes on from the last finished step.

## Read more

| Document | Contents |
| --- | --- |
| [SETUP.md](SETUP.md) | Phone, computer, container, PostgreSQL, keys, passcodes, troubleshooting |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How a meeting runs, the modules, the rules enforced in code, security |
| [API.md](API.md) | Every HTTP route |
| [TESTING.md](TESTING.md) | What is tested, how to run it, and what is not covered |
