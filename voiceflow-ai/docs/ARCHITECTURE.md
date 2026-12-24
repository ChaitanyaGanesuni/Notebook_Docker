# Architecture

VoiceFlow AI is a local-first desktop app. The desktop works with no account and no server. The cloud API adds accounts, sync, plan limits and hosted processing.

```
apps/desktop            React UI (two windows: main and widget)
  src-tauri             Tauri shell: windows, tray, global shortcut, commands
crates/vf-core          Audio, transcription, transformation, dictionary, SQLite, export
crates/vf-platform      Window-aware text insertion (Win32, X11) behind traits
apps/web                Account, history and subscription dashboard
services/voiceflow_api  FastAPI: auth, history, documents, sync, usage, plans
services/voiceflow_ai   Transformation engine (Python)
services/voiceflow_stt  Transcription providers (Python)
packages/shared         Mode definitions, prompts and test vectors used by Rust and Python
packages/ui             Design tokens and fonts used by both front ends
database/local          SQLite schema, embedded in the desktop binary
database/cloud          Alembic migrations for PostgreSQL and SQLite
```

## Why the desktop does not need the Python service

Shipping a Python runtime beside the app would add hundreds of megabytes, a second process to supervise and a localhost port to secure. Capture, transcription and AI calls run in Rust inside the app process. Python runs only on the server.

Prompts would normally be duplicated by that choice. They are not: both engines load `packages/shared/transformations.json`, and both run the same fidelity test vectors.

## Dictation flow

```
shortcut ─► remember the foreground window ─► show widget (never takes focus)
        ─► cpal stream ─► mono 16 kHz ─► level events ─► widget waveform
shortcut ─► stop ─► trim silence (VAD) ─► reject if no speech
        ─► transcriber (retry, timeout, chunking) ─► dictionary correction
        ─► transform (optional) ─► fidelity check ─► save to SQLite
        ─► preview, or insert into the remembered window
```

The Rust `SessionMachine` owns the state. Both windows render the state they are sent and hold none of their own, so they cannot disagree.

## Inserting text safely

`TextInserter` depends on three traits (`Windows`, `Clipboard`, `Keyboard`), so its rules are tested without an operating system:

1. The target is captured when recording starts, not when the text is ready.
2. If the target has closed, nothing is sent. The text goes to the clipboard and the user is told.
3. The target is brought forward and must be confirmed as the foreground window. The check runs again immediately before the paste keystroke.
4. A window running as administrator is refused with an explanation, because Windows silently drops input sent to it.
5. The previous clipboard contents are restored, unless something else changed the clipboard in the meantime.
6. The temporary clipboard entry is excluded from Windows clipboard history and cloud clipboard.

## Provider abstraction

| Interface | Implementations |
| --- | --- |
| `Transcriber` (Rust) | whisper.cpp on device, any OpenAI-compatible endpoint, VoiceFlow Cloud |
| `ChatModel` (Rust) | any OpenAI-compatible endpoint (OpenAI, Groq, Ollama, LM Studio), VoiceFlow Cloud |
| `Transcriber` (Python) | faster-whisper, any OpenAI-compatible endpoint |
| `PaymentProvider` (Python) | none configured by default; checkout answers `payment_provider_not_configured` |

Errors are typed. Only timeouts, network failures, HTTP 429 and 5xx are retried.

## Meaning preservation

Prompts forbid invention, but a prompt is not a guarantee. After each transformation a deterministic check compares numbers, dates and names in the output with the source and shows anything the speaker did not say. It warns; it does not rewrite.

## Data and privacy

- Local data is in SQLite in the user's app-data folder. API keys are in Windows Credential Manager, never in the database or the UI.
- Audio is discarded after transcription unless the user turns retention on. Expired recordings are deleted at startup and daily.
- Audio leaves the device only when the selected provider is remote. The UI names the destination before and during recording.
- Sync is off until the user signs in and enables it. Transcripts have their own switch.

## Plan limits

Limits apply to VoiceFlow Cloud processing, where usage has a cost, and the server enforces them. On-device processing and the user's own API keys are not metered.
