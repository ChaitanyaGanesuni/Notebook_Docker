# Privacy

The app shows this information, built from your server's real settings, before anything is recorded and at any time under Settings, Privacy.

## What goes where

| Data | Goes to | Kept |
|---|---|---|
| Your voice | Your server, and the speech-to-text service first in line. With the built-in Whisper it stays on your server. | Deleted once processed, unless you turn on "Keep my recordings". Then 7, 30 or 90 days, as you choose. |
| Your words | Your server's database, and the AI service that answers and gives feedback. With Ollama on your computer they stay there. | Until you delete them |
| The partner's words | The voice service, if one is set | Not kept by SpeakUp |
| Live captions | The speech service of your phone or browser, which may send sound to its maker, such as Google or Apple | Not kept by SpeakUp. You can turn captions off. |
| Scores and numbers | Your server's database | Until you delete them |
| The shape of your voice drawn for each session: up to 160 loudness values | Your server's database, with the scores | Until you delete the session. It cannot be played or turned back into speech. |

Outside services have their own rules about what they keep and whether they train on it, and free tiers are often less strict than paid ones. Read the terms of each service you add a key for. There is no tracking or analytics in SpeakUp.

## Your controls

- Nothing is recorded or sent before you agree on the first screen, and the server refuses it too.
- The microphone is on only while its button is lit. It pauses when the app goes to the background.
- Delete one session, its recordings, or its transcript on the feedback page.
- Delete all recordings, all transcripts, or everything under Settings, Privacy. Deleting transcripts also removes quotes in feedback, pronunciation attempts and unfinished conversations. Scores stay.
- Export everything as JSON, or your sessions as a table.
- Conversations that were left open are deleted after a day.

## How it is protected

- API keys exist only in the server's `.env`. The app never receives them.
- Every request except the health check, status and sign-in needs a token. Learners can reach only their own data.
- In production the server does not start without a strong token secret and, in personal mode, an access code.
- Passwords are stored as scrypt hashes. Sign-in attempts are limited.
- Backups of the database contain your transcripts. Store them accordingly.
