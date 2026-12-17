# Day 30 Club #2: walking 10,000 steps a day, belly Day 1 -> Day 30

**v2:** a new retention script (open loop answered at Day 21, day counter 1/7/14/21/30, a held-back reveal, an ending that loops) and a realism pass (natural walk, relaxed hands, deep-belly X-ray, handheld camera). See `AUDIT.md`.

- `out/short.mp4` (1080x1920, 30 fps, 35.4 s, -14 LUFS, true peak -1.6 dBTP), `out/preview.mp4` (16 MB),
  `out/stills.jpg` (1 frame/s), `out/captions.srt`, `packaging/upload_kit.md`, `packaging/cover.jpg`.
- Built to `../VIRAL_PLAYBOOK.md`: motion from frame 0 (walking at the camera while the calendar and a step counter
  run and the belly shrinks), the sourced fact by 5 s, 39 s long, the payoff at 29 s, on-topic hashtags.
- Body: `human/athlete_belly.glb` (`build_human.py <mh> athlete_belly.glb belly`): Day 1 heavier with a round
  belly, Day 30 lean and flat. The morph is linear, so each week's shot shows the next notch.
- New 3D: a procedural walk cycle (`walk()` in `three3d/athlete.js`: planted feet, knee bend, pelvis bob and sway,
  arm swing) and the shoes' own CC0 skin weights (no stretching while walking).

Rebuild: `prosody_voice.py . voice.json` -> `words_json.py .` -> `build_audio.py` ->
`(cd ../three3d && node render.js scene_short2.js /tmp/pic.mp4)` (about 11 min) -> `python3 finish.py /tmp/pic.mp4`.
