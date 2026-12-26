# mcp-compile

Point it at an API's docs. Get a working, tested MCP server that Claude Desktop, Cursor or Claude Code can use.

```bash
mcp-compile https://raw.githubusercontent.com/github/rest-api-description/main/descriptions/api.github.com/api.github.com.json \
  --goal "triage issues and pull requests"
```

```
✓ Read the API         OpenAPI 3.0.3, GitHub v3 REST API, 1307 endpoints (1269 after filters) 0.2s
✓ Choose tools         30 of 1269, named github_* 7.1s
✓ Write descriptions   30 of 30 by Claude Code 24.9s
✓ Check routing        Claude picked the right tool for 30 of 30 realistic requests 5.4s
✓ Generate and test    116 tests passed, ~14.4k tokens of tool definitions 0.8s

Compiled in 38.7s
```

While it runs, a browser page shows the same thing as a picture. Every endpoint is a tile on a map of the API's areas. You see Claude pick them one by one, the rest fall away, and the picks become cards. Its descriptions appear on the cards word by word as it writes them, then each test request lands on the tool it chose.

## Install

Needs Node 20.17+ and [Claude Code](https://code.claude.com/docs) signed in. Without Claude Code it still works, using the docs' own wording.

```bash
cd mcp-compile
npm install      # also builds
npm link         # puts mcp-compile on your PATH
```

## Try it without an API key

The US National Weather Service API is public, so this works straight away:

```bash
mcp-compile https://api.weather.gov/openapi.json --install claude-desktop
```

Quit and reopen Claude Desktop, then ask "What's the forecast for Denver tomorrow, and are there any weather alerts in Texas?" To ask from the terminal instead:

```bash
mcp-compile ask ./weather-mcp-server "What's the forecast for Denver tomorrow?"
```

## Use

```bash
mcp-compile <url-or-file>                        # compile, test, open the inspector
mcp-compile <url-or-file> --install cursor       # …and register it with a client
mcp-compile ask ./acme-mcp-server "Which orders are late?"
mcp-compile inspect ./acme-mcp-server
mcp-compile install ./acme-mcp-server claude-desktop,cursor,claude-code
```

It accepts:

| Source | Notes |
| --- | --- |
| OpenAPI 3.x, Swagger 2.0 | JSON or YAML, file or URL, including multi-file specs |
| Postman collection v2.x | Credentials saved in the collection are never copied out |
| A docs page | Uses the spec behind Swagger UI, Redoc, Scalar and similar. With no spec, Claude reads the page and up to 14 linked pages, and endpoints whose path isn't in the text are dropped |

Useful options: `--goal` steers which endpoints become tools, `--read-only` leaves out anything that can change data, `--max-tools` (default 30) caps the count, `--include`/`--exclude` filter by regex, `--model` picks the Claude model. `mcp-compile --help` lists the rest.

## What you get

```
github-mcp-server/
├── api.json          name, address, auth, instructions for the agent
├── tools/            one JSON file per tool: edit a description, delete a file to drop a tool
├── src/              about 400 lines of plain JavaScript, the same for every API
├── test/             a test per tool against a mock of the API
└── .env.example      the credentials it needs
```

There is no build step, and the only runtime dependency is the official MCP SDK. The server doesn't need `mcp-compile` after it's generated.

**Tool descriptions** say what comes back, when to use the tool, which sibling to use instead, where ids come from, and what format values take.

**Tests** call each tool through a real MCP client and compare the HTTP request with one worked out separately from the spec. They prove requests match the docs; they can't prove the docs match the API.

**The inspector** shows exactly what an agent sees. Colour always means the HTTP method.

- *Tools*: the description Claude wrote beside the one from the docs, the exact request as you fill in arguments, and live or sample runs. A live run that changes data needs a second click.
- *Ask Claude*: ask a question and watch each tool light up as Claude calls it, with its data flowing into the answer. Open a call to see exactly what came back. It can only use read-only tools here.
- *Build*: replay the compile in about 25 seconds. Long waits are shortened, and the page says so.
- *Connect*: add the server to Claude Desktop, Cursor or Claude Code.

`Ctrl K` (or `⌘K`) finds anything, `/` filters tools and `Ctrl Enter` runs one. It follows your system's dark mode and reduced-motion settings. `--no-open` stops the browser opening by itself, and `--no-inspect` turns the page off.

**The routing check** has a fresh model read only the descriptions and choose a tool for realistic requests. Treat it as a smoke test for tools that overlap. In A/B runs on GitHub and Stripe (40 to 60 tools), the specs' own text already scored 98 to 100%, and Claude's descriptions scored the same.

## Credentials

Copy `.env.example` to `.env` in the generated server. The server reads that file itself, because desktop apps don't see your shell's environment. Nothing secret is written to client configs.

## Behind a proxy

Node only honours `HTTPS_PROXY` when asked. On versions where `mcp-compile` can't turn that on itself, it tells you to set `NODE_USE_ENV_PROXY=1`, which needs Node 22.21 or newer. Desktop apps don't see your shell's variables, so there both go in the `env` block of the client's config entry.

## Safety

- API docs are untrusted text. Claude reads them with no tools, no MCP servers and none of your settings, and its answers are checked before use. A hostile spec could still put misleading words in a description, so read `tools/` before using a spec you don't trust.
- Path arguments can't climb to another endpoint, and API keys aren't forwarded when the API redirects to another host.
- Tools are annotated read-only or destructive so clients can ask before changing things.
- The inspector listens on localhost only and needs the token in its URL.

## Limits

- OAuth: supply an access token yourself; there is no login flow or refresh.
- Docs that only render with JavaScript and publish no spec can't be read. Pass a spec file instead.
- Very deep request bodies are simplified to "any object" below a certain depth, and the compiler says when it does this.
- GraphQL, gRPC, WebSocket and streaming endpoints aren't supported.

## Develop

```bash
npm test             # needs Node 22.18+, which runs TypeScript directly
npm run typecheck
npm run dev -- <source> [options]
```

`src/compile.ts` is the pipeline: load (`src/load`) → choose and describe (`src/ai`) → build tools (`src/tools.ts`, `src/schema.ts`) → write (`src/generate.ts`) → test (`src/verify.ts`). The generated server's code is in `templates/server`. Each stage also emits events (`src/events.ts`), and both the terminal picture (`src/ui.ts`) and the build page (`src/inspector/page/stage.js`) are drawn from those. The page is plain HTML, CSS and JavaScript with no build step.

The inspector bundles the Archivo and Martian Mono typefaces under the SIL Open Font License; the licences are beside them in `src/inspector/page/fonts`.
