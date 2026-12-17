# Day 30 Club #1: 100 push-ups a day for 30 days

- `out/short.mp4`: the upload master (1080x1920, 30 fps, 50.6 s, -14 LUFS, true peak -1.6 dBTP). This is v2; see AUDIT.md.
- `out/preview.mp4`: the same picture at a lower bitrate (about 20 MB).
- `out/stills.jpg`: a frame every 2 s. `out/loop_seam.jpg`: the last frame next to the first.
- `out/captions.srt`: line captions to upload to YouTube.
- `packaging/upload_kit.md`: title, description with sources and a safety note, hashtags, pinned comment and
  settings. `packaging/cover.jpg` is the cover; the channel's profile photo and banner are in `../brand/`.

## Script (15 lines; the facts and their sources are in `script.json`)
Hook ("What happens to your body if you do 100 push-ups a day for 30 days?", hookscore 59, the best of 9
variants) -> form check -> sagging hips -> week 1 plan -> knee push-ups for beginners -> chest X-ray and triceps ->
soreness is normal -> week 2 -> the spot-fat myth -> week 4 -> Day 1 vs Day 30 -> the joke -> the turn fact
with its citation on screen (Yang et al. 2019, JAMA Network Open, PMID 30768197) -> "a link, not proof" -> the
CTA, which loops back into the hook ("...and find out" -> "What happens to your body...").

## Rebuild (all free; VENV = a Python 3.11 venv with kokoro, torch CPU, faster-whisper, soundfile, scipy)
    VENV/bin/python ../../insideyou/tools/prosody_voice.py . voice.json   # the approved Kokoro 60/40 Michael:Puck blend
    VENV/bin/python ../../insideyou/tools/words_json.py .                  # Whisper word times; fails on a wrong word
    VENV/bin/python build_audio.py                                         # align.json, SFX cues, FreePD bed (music/Inspiration.mp3), mix
    (cd ../three3d && npm i && node render.js scene_short1.js /tmp/pic.mp4)   # about 13 min (0.53 s a frame)
    python3 finish.py /tmp/pic.mp4                                         # mux, preview, captions, stills
