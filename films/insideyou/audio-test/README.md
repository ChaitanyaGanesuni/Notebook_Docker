# Free audio test (16 Dec 2026)

The same Short #1 hook read by every free voice tool, plus the current paid voice (ElevenLabs "Tom") as a reference.
The takes are shuffled as `voice_01`-`voice_09`, all trimmed and levelled to -16 LUFS. Listen on a phone speaker and
pick your top two **before** opening `blind_key.json`.

Line: "Midnight energy drink? By five A M, about half of it can still be in your blood. I'm your liver. But what did it cost you?"

| Tool | Licence (model card) | Takes | Time per take on this 4-core CPU | Words check (Whisper) |
| --- | --- | --- | --- | --- |
| ElevenLabs Tom (reference, paid) | ElevenLabs terms | 1 | about 3 s (cloud) | all words |
| Kokoro-82M | Apache 2.0 | 3 voices: michael, puck, fenrir | about 5 s | all words |
| Chatterbox (Resemble AI) | MIT | normal, dramatic | 20-40 s | all words |
| Dia 1.6B (Nari Labs) | Apache 2.0 | 1 (with a sigh tag) | about 9 min | all words |
| Orpheus 3B (Q4 GGUF) | Apache 2.0 | dan, leo | 80-110 s | dan says "I am" for "I'm"; leo's "By" sounds like "But" |

Music: `music_bed_acestep.mp3` is a 32 s original bed from ACE-Step 1.5 turbo (MIT), made here in about 100 s with
8-bit weights (full precision ran out of memory). `short1_tom_with_new_music.mp3` is Short #1's real narration over that bed,
ducked under the voice, at about -15 LUFS. Compare it with the current Short #1 mix.

Rebuild: the scripts are in `../tools/audio_tests/`. Each tool needs its own Python 3.11 venv; see the comments in the scripts.
Nothing here used paid credits.
