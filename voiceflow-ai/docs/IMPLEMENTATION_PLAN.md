# Implementation plan

Each phase ends with its tests passing and the app running. Status is in [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md).

| Phase | Work | Verified by |
| --- | --- | --- |
| 1 | Workspace, design system, onboarding, microphone capture | Recording a virtual microphone and comparing the audio |
| 2 | Transcription providers, session states, SQLite history | Real speech through whisper.cpp; HTTP failure tests |
| 3 | Transformation engine, dictionary | Real language model through the OpenAI-compatible client |
| 4 | Global shortcut, widget, text insertion | Full flow in the real app on X11; Notepad on Windows CI |
| 5 | Meetings, export, templates, analytics | Files reopened and inspected; database tests |
| 6 | FastAPI, auth, sync, plans, web dashboard | pytest on SQLite and PostgreSQL; browser tests |
| 7 | Installer, CI, deployment docs | Windows CI installs the finished app and starts it |

## Decisions

| Decision | Reason |
| --- | --- |
| Rust core instead of a Python sidecar | Smaller install, faster start, no localhost port |
| whisper.cpp for on-device speech | Runs on ordinary CPUs, one static library, covers English, Hindi and Telugu |
| Paste by default, typed input as an option | Paste is instant and works in every listed app; typing covers apps that block paste |
| Shared JSON for prompts | One definition for Rust and Python |
| Limits only on cloud processing | Charging for work done on the user's own machine or key would be arbitrary |
