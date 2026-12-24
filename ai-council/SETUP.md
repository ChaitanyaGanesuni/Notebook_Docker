# Setup

Pick one. All of them run the same app.

| Way | Good for | Cost | Installs as an app on the phone |
| --- | --- | --- | --- |
| [A. GitHub Codespaces](#a-only-a-phone-github-codespaces) | Only a phone | Free within the monthly allowance | Yes |
| [B. A computer at home](#b-a-computer-and-the-phone-on-the-same-wi-fi) | Every day use at home | Free | No, use it in the browser |
| [C. A container on a host](#c-a-container-on-a-host) | Always on, from anywhere | Depends on the host | Yes |
| [D. Termux](#d-on-the-phone-itself-termux) | Experiments | Free | Yes |

Installing needs HTTPS or `localhost`. That is Chrome's rule, not the app's.

## A. Only a phone: GitHub Codespaces

A codespace is a small computer that GitHub runs for you, opened in the browser. The personal free plan includes 120 core-hours a month, which is 60 hours on the smallest machine. Without a payment method you are stopped at the limit, not billed ([GitHub's terms](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces)).

1. In Chrome on the phone, open https://github.com/codespaces/new.
2. Choose this repository and the branch that holds `ai-council`.
3. Under **Dev container configuration**, choose **AI Council**. Keep the 2-core machine. Create it.
4. The first start takes several minutes. The terminal then prints **your passcode** and starts the app.
5. Open the **Ports** tab and tap the address for port 3000. Leave the port **private**: then only you, signed in to GitHub, can reach it.
6. Enter the passcode. In Chrome's menu choose **Add to Home screen**.

When you are done, stop the codespace at https://github.com/codespaces so it does not use up hours. Your meetings stay in it. GitHub deletes a codespace after 30 days without use, so now and then download a backup under **Settings, Privacy and data**.

The Codespaces files follow GitHub's documentation. They have not yet been run in a real codespace.

## B. A computer, and the phone on the same Wi-Fi

```bash
cd ai-council
npm ci
npm run setup     # writes a random passcode to .env.local and prints it
npm run build
npm start
```

The terminal lists the addresses. Open the one under "On your network" on the phone and enter the passcode. If it does not open, allow Node.js through the computer's firewall.

Without a passcode the app answers only on the computer itself. That is deliberate: anyone who can open it can spend your API credit.

For changing the code, use `npm run dev`.

## C. A container on a host

```bash
docker build -t ai-council .
docker run -d --name ai-council -p 3000:3000 -v ai-council:/data \
  -e APP_PASSCODE=choose-a-long-one ai-council
```

Or `APP_PASSCODE=choose-a-long-one docker compose up -d --build`.

The container refuses to start without a passcode. It runs as an ordinary user and keeps everything in `/data`. The health check is `/api/health`.

**On a hosting service** you need:

- a **Docker** service whose root folder is `ai-council`,
- `APP_PASSCODE`, and `APP_SECRET` with 32 or more random characters,
- storage that survives a restart: a disk mounted at `/data`, or `DATABASE_URL` for PostgreSQL,
- HTTPS, which most hosts add for you,
- **one** running copy. Live meetings and request limits are kept in memory.

**Render's free plan** runs it, with two catches: its disk is wiped at every restart, and the service sleeps after 15 minutes without visitors ([Render's terms](https://render.com/docs/free)). Use `DATABASE_URL` there. Render's own free database is deleted after 30 days, so use another provider for anything you want to keep, and read its terms first.

**Vercel and similar platforms are a poor fit.** A meeting works in the background for minutes, and those platforms stop a request sooner than that.

## D. On the phone itself: Termux

Next.js has no build for Android, so plain Termux does not work. A Linux system inside Termux should. **This is untested.**

```bash
pkg install proot-distro
proot-distro install ubuntu && proot-distro login ubuntu
# inside Ubuntu: install Node.js 22.13 or newer and git, clone the repository, then follow B
```

Building needs about 2 GB of free memory. Android may stop Termux in the background during a meeting. If so, press **Resume the meeting**.

## Keys

Add keys in the app under **Settings**, or as environment variables. Keys saved in the app are encrypted on the server, and only the last four characters are ever shown again. A key in the environment is never written to the database.

| Service | Where to get a key | Variable |
| --- | --- | --- |
| Anthropic | https://platform.claude.com | `ANTHROPIC_API_KEY` |
| OpenRouter | https://openrouter.ai/keys | `OPENROUTER_API_KEY` |
| OpenAI-compatible | Your endpoint | `COMPATIBLE_BASE_URL`, `COMPATIBLE_API_KEY` |
| Tavily (web search) | https://tavily.com | `TAVILY_API_KEY` |
| Brave Search | https://brave.com/search/api | `BRAVE_API_KEY` |
| SearXNG (web search, your own server) | None needed | `SEARXNG_URL` |

Wikipedia needs no key either. It suits background facts, not prices or news.

[.env.example](.env.example) lists every variable.

**Claude.** On your own computer you can sign in instead of creating a key:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
ANTHROPIC_PROFILE=default npm start
```

A Claude Pro, Max or Claude Code subscription does not include API use. Two things to know about the default model, Claude Opus 5.6: Anthropic keeps API data for 30 days with it, and if its safety filter declines a request, the app lets Anthropic answer with another Claude model. The record names the model that answered.

**OpenRouter's free models.** Limits and terms change, so check [OpenRouter's page](https://openrouter.ai/docs/api/reference/limits.md). A meeting of five makes about 21 calls plus the opening brief, so a daily limit of 50 allows about two. If you meet the per-minute limit, start the app with `LLM_MAX_CONCURRENT=2` and `LLM_MAX_PER_MINUTE=15`. Some free models cannot follow the required format. **Test the connection** tells you.

**Ollama.** Set the endpoint to `http://127.0.0.1:11434/v1` through `COMPATIBLE_BASE_URL`. The model must be able to write structured JSON. Small ones often fail.

## Several people

```bash
APP_USERS=asha:first-long-passcode,ravi:second-long-passcode npm start
```

Each has separate meetings, settings and keys, and cannot see the others'. Keys in the environment are shared by everyone.

## PostgreSQL

Set `DATABASE_URL=postgres://user:password@host:5432/database`. The tables are created at the first start.

To move from SQLite: **Settings, Privacy and data, Download a backup**, start with `DATABASE_URL`, then restore the file. API keys are not in the backup.

## When something goes wrong

| You see | Do this |
| --- | --- |
| "No AI model is connected yet" | Add a key in Settings, or watch the sample |
| "This server has no passcode, so it only answers on localhost" | Run `npm run setup` and restart |
| A saved key stopped working after a move | The key was encrypted with another `APP_SECRET`. Enter it again |
| The meeting reached its limit | Raise it under **Settings, Limits**, then **Resume with my current settings** |
| "Rate limit" again and again | Lower `LLM_MAX_CONCURRENT` and `LLM_MAX_PER_MINUTE` |
| "Could not reach" a provider, on an office or school network | Set `HTTPS_PROXY` to that network's proxy and restart. The app picks it up |
| Port 3000 is taken | `PORT=3001 npm start` |
| The phone still shows an old version | Close the app fully and open it again |
