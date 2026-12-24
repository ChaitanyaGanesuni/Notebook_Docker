# VoiceFlow AI

Press a shortcut in any Windows app, say what you mean, and get finished text: clean notes, an email, a Jira ticket, a translation. It is written into the app you were using.

![Recording: the hills rise with your voice](docs/images/recording.jpg)

- **Works where you work.** `Ctrl+Shift+Space` starts and stops dictation in every app. `Escape` discards it.
- **Private by default.** Speech recognition can run entirely on your computer. No account is needed.
- **Does not make things up.** The app compares every AI result with what you said, and points out names, numbers and dates that you did not say.
- **Your choice of AI.** Use OpenAI, Groq, a model on your own computer, or any other OpenAI-compatible service.

| | |
| --- | --- |
| ![The Dictate page](docs/images/dictate.jpg) | ![A result, ready to insert](docs/images/result.jpg) |
| ![Recording in the dark theme](docs/images/recording-dark.jpg) | ![Usage in the dark theme](docs/images/usage-dark.jpg) |

What has been tested, and what has not, is in [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

## Install on Windows

1. Run `VoiceFlow AI_0.1.0_x64-setup.exe`. The CI build attaches it to each run, or [build it yourself](#build-it-yourself). It installs for your user and needs no administrator rights.
2. Windows may show “Windows protected your PC”, because the installer is not signed yet. Choose **More info**, then **Run anyway**. [Signing it](docs/DEPLOYMENT.md#sign-the-windows-app) removes the warning.
3. Follow the four steps in the app: microphone, speech recognition, AI, and a try with the shortcut.

### Speech recognition

| Choice | Needs | Good for |
| --- | --- | --- |
| On this computer | One download, from 60 MB to 575 MB | Privacy, and English on any laptop |
| Your own service | An API key from OpenAI or Groq, or another compatible service | Hindi and Telugu, and slow computers |
| VoiceFlow Cloud | An account on a server that [you or your company run](docs/DEPLOYMENT.md) | Teams |

Telugu needs the *Large turbo* model or a service. Choose Telugu as the spoken language, because automatic detection often mistakes it for another language.

### AI rewriting

Without an AI provider the app still removes filler words and tidies punctuation by simple rules. Emails, tickets, summaries and translations need a provider.

| Service | Where to get a key | Address |
| --- | --- | --- |
| OpenAI | https://platform.openai.com/api-keys | `https://api.openai.com/v1` |
| Groq | https://console.groq.com/keys | `https://api.groq.com/openai/v1` |
| Ollama, on your computer | none | `http://localhost:11434/v1` |
| LM Studio, on your computer | none | `http://localhost:1234/v1` |

Enter the key in **Settings → Providers** and press **Test**. The key goes into Windows Credential Manager. It is never written to a file or shown again.

## Everyday use

| To | Do this |
| --- | --- |
| Dictate into an app | Click where the text should go, press `Ctrl+Shift+Space`, speak, press it again |
| Read the text first | This is the default. The widget shows it, and **Insert** puts it in |
| Skip that step | Settings → Shortcut and typing → *Insert it straight away* |
| Change what comes out | On the Dictate page, click the underlined words: “Speak *any language*, get *an email* in *English*” |
| Fix a name it gets wrong | Dictionary → add the word and how it is misheard |
| Turn a recording into notes | Meetings → record, or import an audio file |

If the window you started in has closed, nothing is sent anywhere. The text waits in the widget and on the clipboard.

## Build it yourself

On Windows 11 you need [Node.js 22](https://nodejs.org), [pnpm 10](https://pnpm.io/installation), [Rust](https://rustup.rs), the [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with *Desktop development with C++*, [CMake](https://cmake.org/download/) and [LLVM](https://github.com/llvm/llvm-project/releases) (for `libclang`).

```powershell
cd voiceflow-ai
pnpm install
pnpm dev      # runs the app from source
pnpm build    # makes the installer in target\release\bundle\nsis
```

Linux works for development and tests. It needs `libwebkit2gtk-4.1-dev libasound2-dev libxdo-dev libayatana-appindicator3-dev librsvg2-dev cmake clang`. Inserting text needs an X11 session.

## Run VoiceFlow Cloud (optional)

The server adds accounts, sync between computers, shared team templates and a web dashboard. You need [uv](https://docs.astral.sh/uv/).

```bash
cd voiceflow-ai
cp .env.example .env            # every setting is explained in the file
pnpm install && pnpm build:web  # the dashboard
cd services && uv sync
uv run voiceflow-admin migrate
uv run python -m voiceflow_api  # http://127.0.0.1:8000, API documentation at /api/v1/docs
```

Then enter the address in the desktop app under **Settings → Account**. For a real deployment with PostgreSQL and HTTPS, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Tests

```bash
pnpm test                                     # interface
cargo test                                    # audio, transcription, text engine, database, insertion rules
cd services && uv run pytest                  # server; VOICEFLOW_TEST_DATABASE_URL runs it on PostgreSQL
pnpm --filter @voiceflow/web build && pnpm --filter @voiceflow/web e2e   # dashboard in a browser
scripts/virtual-desktop.sh node tests/desktop/e2e.mjs                    # the real app, see the file for its needs
scripts/test-sync.sh                          # two desktop databases and the real server
```

## How it is built

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains the parts and why they are the way they are.

| Folder | Contents |
| --- | --- |
| `apps/desktop` | The app: React interface and Tauri shell |
| `apps/web` | The web dashboard |
| `crates/vf-core` | Audio, transcription, text engine, database, export |
| `crates/vf-platform` | Inserting text into other apps |
| `services` | The server |
| `packages/ui` | The design, shared by both interfaces |
| `packages/shared` | Prompts and test cases, shared by Rust and Python |
| `database` | Tables of the desktop and the server |

## Privacy

- The app records only while you see it recording. It shows where your voice will be processed before and during a recording.
- Audio is thrown away after transcription, unless you choose to keep it for some days.
- Your history stays on your computer. Sync is off until you sign in and turn it on, transcripts have their own switch, and audio is never synced.
- Recording a meeting asks you to confirm that everyone agreed.
- The app sends no usage statistics to anyone.
