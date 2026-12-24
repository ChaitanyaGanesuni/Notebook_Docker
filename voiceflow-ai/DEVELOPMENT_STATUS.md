# Development status

Version 0.1.0. This page says what was checked, how, and what was not. “Checked” means that it ran and gave the right result, not that the code exists.

## Phases

| Phase | State |
| --- | --- |
| 1. Desktop base, design, microphone | Done |
| 2. Transcription, session, history | Done |
| 3. Text engine, dictionary | Done |
| 4. Shortcut, widget, insertion | Done on X11 and with Notepad. Other Windows apps are not checked, see below |
| 5. Meetings, documents, export, templates, usage | Done |
| 6. Server, accounts, sync, plans, dashboard | Done. No payment provider is connected |
| 7. Tests, installer, CI, guides | Done. Every push builds and checks the Windows installer |

## Definition of done

| Requirement | Result | Evidence |
| --- | --- | --- |
| The desktop app starts | Checked | End-to-end test on Linux, install and start on Windows CI |
| The microphone records real audio | Checked on Linux with a virtual microphone, not on Windows | The same words come out that were played in |
| Real transcription | Checked with whisper.cpp on the device | English, Hindi and Telugu speech from the FLEURS set. On Windows CI, an English sentence |
| Real AI rewriting | Checked with Qwen 2.5 3B through the OpenAI-compatible client | Scenarios A to G below |
| Data stays on the computer | Checked | History is there after a restart |
| Global shortcut | Checked | Pressed in another app, on Linux and Windows CI |
| Widget | Checked | It does not take the focus, stays where it is dragged, and is there again after a restart |
| Text goes into another app | Checked with Mousepad on Linux and Notepad on Windows CI | The text is copied back out and compared |
| Errors are handled | Checked | See the list of tests |
| Windows installer | Checked | Installed, started and removed on Windows CI |

## Not checked

These need a person, an account or a machine that was not available. Please try them before you rely on them.

- **A Windows 11 desktop with a real microphone.** CI runs Windows Server without a microphone.
- **Insertion into Chrome, Edge, Outlook, VS Code, Slack and WhatsApp Desktop.** They get the same paste as Notepad, and are expected to accept it, but nobody has tried. If one of them refuses it, choose *Type it out* in Settings.
- **OpenAI and Groq themselves.** Their addresses were not reachable from the build machine and no key was available. The client is tested against a server that behaves like them, including their errors.
- **macOS.** The code is separated for it, but there is no macOS build and no text insertion for it.
- **The Docker image itself.** There was no Docker to build it with. Every step in the file was run by hand in an empty folder, and the server started in production mode with PostgreSQL 16.
- **A signed installer.** Windows warns about unsigned ones.

## How good the results are

- **English** is transcribed almost without errors by the *Small* model.
- **Hindi** is good with *Large turbo* and understandable with *Small*.
- **Telugu** is usable only with *Large turbo*, and only when Telugu is chosen as the spoken language.
- *Large turbo* took about three times as long as the recording on a 4-core server without a graphics card.
- A **small AI model** on your own computer follows the rules less well than a large one. Qwen 2.5 3B translated “कल” (tomorrow) as “today”, dropped a detail from a ticket and suggested a severity nobody mentioned. The built-in checks catch invented names, numbers and dates and missing parts, but not such mistakes. Use a larger model for work that matters.

## Tests

| Tests | Count | Where they ran |
| --- | --- | --- |
| Rust: audio, transcription, text engine, dictionary, database, export, sync client, insertion rules, widget placement | 90 | Linux, Windows CI |
| Insertion into a real editor | 4 | Linux, Windows CI |
| Two computers syncing through the real server | 1 | Linux |
| Interface | 29 | Linux, CI |
| Server | 109 | SQLite and PostgreSQL 16 |
| Dashboard in a browser, with the real server | 11 | Linux, CI |
| The real desktop app, from the first start to a restart | 23 checks | Linux |
| Speech recognition on Windows, with a sentence spoken by Windows | 1 | Windows CI |
| The installed Windows app: start, widget, shortcut over Notepad, removal | 14 checks | Windows CI |

The tests cover: a missing or refused microphone, starting, pausing, stopping and cancelling, empty, long and noisy recordings, failures of the speech and AI services, lost connections, timeouts, wrong keys, a shortcut that another app uses, a locked clipboard, a target window that was closed, exports, and one user not seeing another's data.

### The scenarios with a real model

| Scenario | Result with Qwen 2.5 3B |
| --- | --- |
| A. Email | Subject and email, nothing invented |
| B. Jira ticket | All sections. Steps to reproduce say `[Not provided]` when nobody gave them |
| C. Meeting notes | Summary, participants, decision, task with owner and date, open question |
| D. Hinglish and Hindi to English | Meaning kept, except for “कल” as described above |
| E. Developer documentation | All sections. The model invented an example request, and the names in it were flagged as not said |
| F. Task list | Three tasks, with “tomorrow” and the 5 pm deadline on the right ones |
| G. Long draft | Heading and text. The model dropped a sentence, and the app says that a part may be missing |

## Decisions worth knowing

- **Limits apply only to VoiceFlow Cloud.** Work on your own computer or with your own key is not counted.
- **The text is shown before it is inserted.** Inserting at once is a setting.
- **No payments.** The upgrade button says that this server does not take payments. An administrator can change a plan.
- **No automatic updates and no password reset by email.** Both need a service that you would have to choose: a place to publish updates, and a mail provider. Until then an administrator can set a new password.
