# AI Mythology Video Generator

Topic in, narrated 1080x1920 Hindi or English short out. Python 3.12, FFmpeg, SQLite, Streamlit. AI models are optional.

## Commands

Run from this folder with the virtual environment active.

- `python -m src.main doctor`: what works on this computer
- `python -m src.main dashboard`: open the dashboard
- `python -m src.main make "topic" --duration 30 --scenes 6 --approve`: whole video without the dashboard
- `python -m src.main cut config/films/nandanar.yaml --clips folder`: finished video from ready-made clips
- `python -m pytest -q`: all tests (several minutes; `-m "not render"` skips the ones that encode video)
- `ruff check .` and `python scripts/validate_project.py`: run both before committing

## How it fits together

`src/container.py` is the only place that picks concrete classes. Engines in `src/` hold the rules; `providers/` hold everything
that can be swapped (stories, images, animation, speech) behind the interfaces in `providers/base.py`.

`src/orchestrator.py` runs the stages listed in `src/models.py` (`STAGES`). Each `_stage_<name>` method saves its result, and every
file has a fingerprint of its inputs. Running a job again reuses files whose fingerprint still matches, so resuming, retrying and
"regenerate one shot" are the same operation.

A scene is one narrated moment. `Scene.shots` splits it into the main shot (`scene_01`) and up to two close-ups (`scene_01_b`,
`scene_01_c`). Images and clips are stored per shot; narration is stored per scene. `Timeline.cuts` holds the edit.

## 3D scenes

`providers/blender_provider.py` starts Blender with `blender/render.py`, which runs inside Blender's own Python (no project imports there).
`characters.py` builds bodies, faces and skeletons, `cast.py` the characters, `temple.py` and `hall.py` the places, `acting.py` poses,
expressions and ropes, `stages.py` and `stages_nandi.py` one function per shot. A stage prepares the scene and returns `play(t, p)`, called for every frame.

To add a stage: write the function with `@stage`, list it in `STAGES` in the provider, and name it in a story (`stage:` for the main shot,
fifth part of a `cuts` entry). To add a character: add it to `cast.py` and to `CAST` in the provider. A test keeps the lists in step.
Any change in `blender/` makes every 3D file out of date, so do not edit it while a video is being produced.

## Realistic film look, voices and sound

`providers/film_provider.py` starts `studio/realistic.py` in ComfyUI's Python (no project imports there), once per phase: text, draw, decode.
The phases are separate programs because the models do not fit in 16 GB of memory together. `prepare()` on a provider gets all shots of a video
at once, so that the models load once. Results are kept in `data/film_cache` under a hash of everything that changes them.

`providers/studio_voice.py` starts `studio/speak.py` in VoxCPM's Python the same way. A provider with `follows_directions` gets a
`Direction` (how the line is said, by whom) for every scene.

`src/music_engine.py` mixes. A sound is looked up in the user's `assets/sound_effects`, then `assets/sound_library` (CC0 recordings), then
`src/audio_synth.py`. `boom@2` starts with the second shot of its scene. Sounds listed in `HITS` also shake the picture (`VideoEditor`).

## Films from ready-made clips

`src/film_cutter.py` works without a job or a database: a film file in `config/films/` names shots, lines, sounds and music, all placed
relative to a shot. It reuses the voices, the mixing functions of `MusicEngine` and the captions of `SubtitleEngine`. The clips themselves
are never committed. See `docs/own_clips.md`.

## Rules

- Time is counted in whole frames (`src/timeline.py`). Never add up seconds; the video must match the requested length exactly.
- If something changes a file's content, it belongs in that file's fingerprint. When you change how a provider draws, raise its version
  in `settings_key()`.
- Raise `TransientError` only for failures that may pass on a retry. Other `AppError`s stop the job and are shown to the user as written.
- Placeholder output must stay labelled: `is_placeholder` on the provider, a warning on the job, and `provenance` in the report.
- Never narrate in another language or voice when the requested one is missing. Report it.
- Do not download models or voices unless the user asked for that download.
- Do not commit media, models, databases, `.env` or anything under `output/`.
- Hindi text must pass `SubtitleEngine.check_text`; the bundled Mukta font covers Devanagari and Latin.
- Wan 2.1 stays off unless `ENABLE_WAN_ANIMATION=true` and `wan-test` passed on this computer.

## Adding a story

Add an entry to a file in `config/story_templates/`. It needs 8 beats, each with two sentences in Hindi and English. `drop: 1` and
`drop: 2` mark the beats left out of 7 and 6 scene videos. `say` names the character who speaks the line. `cuts` lists close-ups as
`angle | movement | characters | what we see | 3D scene`; the last part is optional. `detail` uses
the same format and says what to show when the second sentence gets a scene of its own (9 and 10 scene videos). For the realistic
look, write a separate story with `look: realistic`: a line break in a text starts a new breath, `tone` directs each line, and the sixth part
of a `cuts` entry says what moves. Mark `source_type` honestly: `traditional_retelling` or `original_fiction`.
