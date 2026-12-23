# Acted voices

[VoxCPM2](https://huggingface.co/openbmb/VoxCPM2) speaks Hindi and English at 48 kHz, gives every character a voice of their own and follows
directions such as "whispering, full of suspense". It is free (Apache-2.0) and may be used in monetised videos.

## Install

It needs about 8 GB of free memory and 5 GB of disk space. Use a separate Python environment, because its packages are large:

```
python -m venv voices-env
voices-env/bin/pip install voxcpm
voices-env/bin/hf download openbmb/VoxCPM2 --local-dir models/voxcpm2
```

On Windows, write `voices-env\Scripts\` instead of `voices-env/bin/`. Then set `STUDIO_VOICE_PYTHON` in `.env` to that environment's Python.
`python -m src.main doctor` should say "Acted voices: Ready".

A line takes about half a minute on a 4-core server without a graphics card. Finished lines are kept in `data/voice_cache`.

## Where the voices come from

`assets/voices/` holds a short sample for the narrator, Markandeya, Yama and Shiva. VoxCPM2 invented these voices from written descriptions;
they are not recordings or copies of a real person. Using the same sample for every line keeps a character's voice the same.

A character without a sample is spoken from `voice_style` in `config/characters.json`. To fix a voice, put a clean recording of 5 to 12 seconds
in `assets/voices/<character id>.flac` (or `.wav`). Only use your own voice, or one you have permission to use.

## Directing a line

In a story template, `tone` holds one direction per line of the text:

```yaml
hi: ["उसे पता था... आज रात वह मर जाएगा।\nउम्र? सिर्फ़ सोलह साल।", ""]
tone: ["whispering, full of suspense", "low and sad"]
```

Write "..." where the speaker should pause.
