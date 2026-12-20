# 30days Club #5 v3: his liver after 30 days without sugar

v3 fixes all 49 observations in `project/AUDIT_v2.md`; each one is logged in `project/FIX_LOG.md`. It runs about 29.5 s, with 9 lines in 14 shots.

- `output/`: the deliverables
  - `final_youtube_short.mp4`, `cover_thumbnail.jpg`, `final_voiceover.wav`, `subtitles.srt`, `video_metadata.txt`
  - checks: `preview.mp4`, `stills.jpg`, `loop_seam.jpg`
- 3D: `../three3d/scene_short5v3.js` (plus `anatomy.js`, `kitchen.js`, and the smile rig in `athlete.js`)

Rebuild:
1. `prosody_voice.py . voice.json`
2. Pitch -1 semitone: `ffmpeg -af "asetrate=24000*0.9439,aresample=24000,atempo=1.0595"`
3. `words.py`
4. `build_audio.py -3`
5. `node render.js scene_short5v3.js pic.mp4`
6. `scene_short5v3_cover.js --list 76`
7. `finish.py pic.mp4 cover.png`
