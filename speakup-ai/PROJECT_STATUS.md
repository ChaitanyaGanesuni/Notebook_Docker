# Project status

Last updated: 24 December 2026

All five milestones are built. The web app and the server work end to end with real speech. The Android app builds into an installable APK, but **it has not yet run on a phone**.

## What was tested, and how

| Area | How it was checked |
|---|---|
| Recording → transcript → reply → voice → feedback | In Chromium with a recorded voice as microphone, the real database, built-in Whisper, built-in Kokoro and a small local AI model |
| 13 complete workflows | Browser tests, `npm run test:e2e`. The AI is a scripted stand-in here so that results repeat |
| Pauses, fillers, scores, 30-day plan, the shape of a voice | 43 unit tests |
| Server: sessions, sign-in, privacy, broken AI answers, provider failover, database | 63 tests against a real PostgreSQL |
| App: microphone, conversation, offline queue, sign-in, screens, readable text on every sky | 61 tests with a simulated phone |
| Design | Looked at in light and dark on a 390-point phone and on a wide screen. Home, conversation, solo, practice, lesson and feedback also on a 320-point phone. The sky ran at about 60 frames a second in a browser without a graphics chip; not measured on a phone |
| `npm run setup` | In a fresh copy, with and without a running PostgreSQL |
| Docker | Image built, started with Compose, recording transcribed and analysed, voice produced. The `apt-get` step was replaced in the test because Debian's servers were blocked there |
| Android app | A release APK was built with Gradle (64 MB, 64-bit phones and emulators, test signature). Checked in the file: signature, permissions, the current screens, and that it holds no API keys. It asks for the microphone; the other permissions (internet, network state, audio settings, vibration, screen on, secure storage) need no question. It was not started, because this machine cannot run an emulator |

## Written but not verified

These follow each service's documentation and are tested against simulated answers only. No keys were available.

| Integration | Needs | Note |
|---|---|---|
| Groq: AI, speech to text, voice | `GROQ_API_KEY` | Recommended first key |
| Google Gemini: AI | `GEMINI_API_KEY` | |
| OpenAI: AI, speech to text, voice | `OPENAI_API_KEY` | |
| Anthropic: AI | `ANTHROPIC_API_KEY` | The default model needs 30-day data retention on the account |
| OpenRouter: AI | `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | |
| Ollama: AI | `OLLAMA_MODEL` | Another local server with the same interface was used in testing |
| Azure: pronunciation of single sounds | `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | |
| HTTPS with Caddy | `DOMAIN` | |
| Android on a real phone: recording, live captions, device voice, offline storage | An Android phone | See docs/ANDROID_BUILD.md |

Settings, AI providers, Test it now checks any AI key in a few seconds.

## Known limits

- **Pronunciation without Azure is a rough estimate.** It shows which words were recognised. It cannot say which sound was wrong, and the app says so.
- **Scores are not a language certificate.** They are for comparing you with yourself.
- **Small local models give weak corrections.** With a 3-billion model the feedback was complete but often shallow or wrong. Use a hosted model or a local one of about 8 billion parameters or more.
- **Fillers may be undercounted.** Speech-to-text services tend to leave out "um" and "uh". Pauses are measured from the sound and are not affected.
- **Accounts mode** has no password reset or email verification.
- **Phone browsers** need HTTPS for the microphone.
- **iOS** shares the code but was never built.
- **One server only:** rate limits are kept in memory and recordings on disk.

## Milestones

| | |
|---|---|
| 1 Structure, navigation, dashboard | Done |
| 2 Recording, speech to text with fallback, conversation, voice | Done |
| 3 Speech analysis, feedback, progress, history | Done |
| 4 30-day plan, workplace, interviews, pronunciation | Done |
| 5 Tests, fixes, deployment and Android instructions | Done, except running on a phone |

## Next

1. Add a Groq key and hold a real conversation.
2. Install the Android app on a phone and try recording, live captions, voice and offline use.
3. Use it for a week, then adjust the score curves in `packages/shared/src/scoring.ts` if they feel too strict or too kind.
