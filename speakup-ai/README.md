# SpeakUp AI

**Stop translating. Start thinking. Speak with confidence.**

A personal English speaking coach for Android and the web. You talk, an AI partner answers aloud, and afterwards you see where you hesitated, what to say instead, and what to practise next. It is made for people who read and understand English well but freeze when they have to speak.

![Home, your turn, your partner's turn, feedback and the 30-day plan](docs/images/app.png)

*Real screens with sample data. The microphone is a sun: it warms the sky and moves the lines with your voice while you speak, and turns blue while your partner does.*

## What you can do

| | |
|---|---|
| **Conversation** | Speak with a partner about 10 everyday topics at three levels. It remembers the conversation and asks follow-up questions. |
| **Think in English** | 10 exercises with fresh prompts. The time you get before you must start shrinks from 10 seconds to 2 as you improve. |
| **Workplace English** | 10 situations such as stand-ups, incidents and disagreement. The AI plays your colleague or manager. |
| **Mock interview** | HR, Java, Spring Boot, microservices, system design, behavioural, project and managerial. One question at a time. The report keeps how you spoke apart from what you know. |
| **Stories and speeches** | From one minute to ten. |
| **Pronunciation** | Listen, record, compare, and see which words came through. Sounds, stress and intonation. |
| **Feedback** | Eight scores, the shape of your voice with every long pause marked, better sentences with the changed words highlighted, new words, and the next challenge. |
| **30-day plan** | A daily lesson that changes with your results. |
| **Progress** | Charts for 7, 15 and 30 days, streak, history and export. |

The coach never interrupts you to correct a mistake. Solo exercises also work without a connection: recordings wait on your device and are sent later.

## Start in ten minutes

You need [Node.js 22 or newer](https://nodejs.org), [ffmpeg](https://ffmpeg.org/download.html), and either [Docker](https://docs.docker.com/get-docker/) or your own PostgreSQL.

```bash
cd speakup-ai
npm install
npm run setup        # writes .env with new secrets, starts PostgreSQL in Docker, creates the tables
```

Put one AI key in `.env`. A free [Groq key](https://console.groq.com/keys) covers conversation, feedback and speech to text:

```
GROQ_API_KEY=your-key
```

Then:

```bash
npm run build:web
npm run dev:api      # open http://localhost:4000 in Chrome or Edge
```

Enter the access code that `npm run setup` printed. It is also in `.env`.

**On your Android phone:** build the app once ([docs/ANDROID_BUILD.md](docs/ANDROID_BUILD.md)), then enter your computer's address, such as `192.168.1.20:4000`. A phone *browser* only allows the microphone on `https://` pages, so use the app, or put the server behind HTTPS ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

**Everything in Docker:** `npm run setup`, add a key, then `docker compose up -d --build`.

## Which AI to use

Set the keys you have. The first is used and the others take over when it fails. You can switch and test them in the app under Settings, AI providers.

| Job | Free | Paid |
|---|---|---|
| Conversation and feedback | Groq or Google Gemini (free tiers with limits), some OpenRouter models, [Ollama](https://ollama.com) on your own computer | OpenAI, Anthropic |
| Speech to text | Built-in Whisper (on by default), Groq, or the phone's own recogniser | OpenAI |
| The partner's voice | Built-in Kokoro (on by default), or the phone's own voice | OpenAI, Groq |
| Scores for single sounds | – | Azure Speech |

- **Nothing leaves your computer** if you use Ollama with the built-in Whisper and Kokoro. Use a model of about 8 billion parameters or more: a 3-billion model worked in testing, but its corrections were often weak.
- The built-in voice and Whisper download about 170 MB once and use about 1 GB of memory.
- Free tiers change. Check the current limits in each provider's console.

## What the scores mean

Every score says where it comes from:

- **Measured from your recording:** fluency, response speed, confidence indicators. The server finds your voice and silences in the sound itself.
- **AI estimate from your transcript:** grammar, vocabulary, sentence construction, clarity.
- **Assessed by a pronunciation service:** only with an Azure Speech key.
- **Rough estimate:** pronunciation without Azure. Ordinary speech to text shows which words were understood. It cannot hear single sounds, and the app says so.

*Confidence indicators* describe how your speech sounds from outside: pauses, length of answers, fillers. They say nothing about how you felt. When something could not be judged, the app shows a dash and the reason. Speed is never the main score: 105 to 165 words per minute all count as good.

## Commands

| Command | What it does |
|---|---|
| `npm run setup` | Prepares `.env` and the database. Safe to run again. |
| `npm run dev:api` | The server, restarting when code changes |
| `npm run dev:app` | Expo, for a development build on your phone |
| `npm run dev:web` | The web app, reloading when code changes |
| `npm run build:web` | The web app the server delivers |
| `npm test` | All unit, API, database and component tests |
| `npm run test:e2e` | Whole workflows in a real browser with a recorded voice as microphone |
| `npm run typecheck` | Type checks everywhere |

The API tests need a separate database, because they empty it. By default that is `speakup_test` on localhost with user and password `speakup`; set `TEST_DATABASE_URL` for another one. `npm run test:e2e` also needs Playwright: `npm install --no-save playwright && npx playwright install chromium`.

## Where things are

```
packages/shared   Scoring, metrics, exercises, the 30-day plan. No dependencies on app or server.
apps/api          Express server: sessions, AI providers, audio analysis, PostgreSQL through Prisma.
apps/mobile       Expo app for Android and web.
e2e               Browser tests of complete workflows.
```

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how a spoken answer becomes feedback, and how to add a provider
- [docs/DESIGN.md](docs/DESIGN.md): the idea behind the look, its rules, and where it lives in the code
- [docs/PRIVACY.md](docs/PRIVACY.md): what goes where, and how to delete it
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): your own server, HTTPS, backups, several learners
- [docs/ANDROID_BUILD.md](docs/ANDROID_BUILD.md): the phone app
- [PROJECT_STATUS.md](PROJECT_STATUS.md): what is tested, what is not, and which keys are needed

## If something does not work

| You see | Do this |
|---|---|
| "The server cannot read audio because ffmpeg is not installed" | Install ffmpeg, or set `FFMPEG_PATH` in `.env`. |
| "The AI partner cannot answer right now" | Settings, AI providers, Test it now. It shows the reason, such as a wrong key or a used-up limit. |
| The microphone does nothing on a phone browser | The page is not `https://`. Use the Android app or set up HTTPS. |
| The phone cannot reach the server | Same Wi-Fi? Firewall open for port 4000? Use the computer's address, not `localhost`. |
| No voice | Settings, Your partner's voice. "Best available" uses the server's voice when it has one. |
