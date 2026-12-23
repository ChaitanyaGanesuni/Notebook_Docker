# Architecture

```
 Phone or browser                         Your server                             Outside, only if you set a key
┌───────────────────────┐   HTTP    ┌──────────────────────────┐
│ apps/mobile           │ ────────▶ │ apps/api                 │ ──▶ AI model (Groq, Gemini, OpenAI, Claude, Ollama …)
│ records, plays, shows │ ◀──────── │ audio analysis, sessions │ ──▶ Speech to text (Groq, OpenAI, or built-in Whisper)
│ keeps offline work    │  events   │ scoring, plan            │ ──▶ Voice (built-in Kokoro, OpenAI, Groq)
└───────────────────────┘           └────────────┬─────────────┘ ──▶ Pronunciation (Azure)
          both use packages/shared               ▼
                                             PostgreSQL
```

The app never talks to an AI service and holds no keys.

## One spoken answer

1. The app records 16 kHz mono sound and uploads it with the *gap*: the time from the end of the partner's voice to the opening of the microphone.
2. The server decodes it with ffmpeg and finds voice and silence from loudness (`audio/vad.ts`). **Timing comes from the sound**, because speech-to-text services stretch words across pauses.
3. Speech to text supplies the words. If every service fails, the words from the phone's own recogniser are used. If there are none, the app says so and lets you type.
4. `packages/shared/metrics.ts` computes pace, long pauses (1.2 s or more), fillers, restarts, sentence completion and variety. Response time is the gap plus the silence before your first word.
5. The AI's reply comes back as lines of JSON while it is being written. The app speaks each sentence as soon as it is complete.
6. At the end, one request asks the AI to judge the transcript. The answer must match a schema (`shared/evaluation.ts`), and every "you said" must really occur in the transcript. Quotes the model made up are thrown away.

Repeating any step is safe: sessions and turns carry an id made by the app, so a retry after a lost connection never stores anything twice.

## Scores

| Score | From |
|---|---|
| Fluency | 30% long pauses, 25% share of time with voice, 20% pace, 15% fillers, 10% restarts |
| Response speed | Time to your first word |
| Confidence indicators | Pauses, fillers, answer length, finished sentences, response time |
| Grammar, clarity, sentence construction, vocabulary | The AI, from the transcript |
| Pronunciation | Azure if set. Otherwise estimated from how surely speech to text recognised you |

The curves are in `packages/shared/src/scoring.ts`. They are reasonable choices, not a validated language test. Under 20 words nothing is scored. The overall score is the plain average of what could be judged.

## What adapts

- **Level:** one step up or down when your last three conversations agree. You can turn this off.
- **Thinking time:** 10 seconds down to 2, after repeated success.
- **Lessons:** the warm-up, speaking challenge and pronunciation set change with your weakest areas. The lesson says what was changed and why.

## Adding a provider

Services that speak the OpenAI format need only `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` (or the `STT_` versions) in `.env`.

For anything else, implement `LlmProvider`, `SttProvider`, `TtsProvider` or `PronunciationProvider` from `apps/api/src/providers/types.ts` and add it in `registry.ts`. Throw `ProviderError` when it fails and the next provider takes over. Set `runsOn` honestly: the privacy screen is built from it.

## Data

Schema: `apps/api/prisma/schema.prisma`. Users, profiles, plans, lessons, sessions, messages, speech metrics, evaluations, exercise attempts, pronunciation assessments, vocabulary, daily progress, streaks and provider choices. API keys are never stored in the database.

On the device: settings and the last dashboards for offline use (SQLite on phones, browser storage on the web), the sign-in token (Android Keystore on phones), and recordings waiting to be sent. Transcripts are never cached there.

## Towards several learners

The code already separates learners: every query is limited to the signed-in user, `AUTH_MODE=accounts` turns on email and password, and providers are replaceable. Before offering this to the public you would still need password reset and email verification, limits on AI use per person, object storage for recordings, and a shared store for rate limits if you run more than one server.
