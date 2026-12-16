# Council round 2: make Short #1 much better (16 Dec 2026)

## Where things stand

- **Short #1, "Midnight energy drink"**: a liver narrates what a midnight energy drink does, hour by hour. 8 lines, 8 animated soft-3D scenes drawn in code. Hook: "Midnight energy drink? By 5 AM, about half of it can still be in your blood." It is a loop: the last line, "So you reach for another...", runs into the first.
- **Script:** `films/insideyou/01-energy-drink/script.json` (frozen v3; facts approved in `council/facts_research.md` and `debate_facts.md`). **Voicing is now free** (Kokoro, local), so script changes no longer cost credits. Every fact change must stay inside the fact editor's approved wording.
- **Two candidate versions**, identical except the voice:
  - `films/insideyou/v01-michael/out/short.mp4` (Kokoro "am_michael", 31.1 s)
  - `films/insideyou/v01-puck/out/short.mp4` (Kokoro "am_puck", 26.1 s)
  - A third, older version: `films/insideyou/01-energy-drink/out/short.mp4` (ElevenLabs "Tom", 29.2 s, synthesised score).
  - The owner has not yet chosen between Michael and Puck.
- **Music:** `films/insideyou/music/acestep_bed_01.flac` (ACE-Step 1.5, MIT, approved by the owner). Mix at -14 LUFS (`tools/mix_with_bed.sh`).
- **Tools:**
  - **Voice:** `tools/kokoro_voice.py PROJECT VOICE` (per-line speed and pause tables inside; Python at `/tmp/claude-0/s/363911642875/scratchpad/tts/venv/bin/python`).
  - **Sound:** `tools/mix_with_bed.sh PROJECT BED.wav`.
  - **Render:** `python3 .claude/skills/toon-short/scripts/toon_short.py render --project PROJECT` (about 3 min; `--draft` is faster) and `stills`.
  - **Art:** `films/insideyou/organs.py` (characters) and `01-energy-drink/draw_scenes.py` (scenes; the v01-* folders symlink to it).
  - **Engine:** `.claude/skills/toon-short/SKILL.md`.
- **Earlier council work:** `council/decisions.md`, `audit.md`, `hooks_retention.md`, `visual_notes.md`, `sound_plan.md`, `packaging_growth.md`.

## How to look at a video here

Extract frames with ffmpeg (for example 2 frames a second: `ffmpeg -i X.mp4 -vf fps=2,scale=270:480 dir/%03d.jpg`) and look at them with the Read tool, or as a contact sheet. Get the audio's words with faster-whisper, at `/tmp/claude-0/s/363911642875/scratchpad/tts/venv/bin/python`. Measure audio with ffmpeg (ebur128, astats, silencedetect). yt-dlp is installed for public competitor research (public listings only, no logins; YouTube sometimes blocks caption or video downloads with a bot check: report it, don't work around it).

## Rules for this round

- Evidence beats opinion. Every proposal comes with a concrete fix and the file it touches.
- Spend no paid credits (no ElevenLabs, no Higgsfield).
- **Round 1:** do NOT edit shared files (`script.json`, `draw_scenes.py`, `organs.py`, `tools/`). Write your own file `council/r2_<role>.md` and experiment in your own scratch folder (`/tmp/claude-0/s/363911642875/scratchpad/r2_<role>/`). A copy of a project folder there is fine.
- Keep it practical: whatever we change must be buildable in this repo, today, for free.
