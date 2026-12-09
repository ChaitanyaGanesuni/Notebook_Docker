# You Reached the South Pole 34 Days Late

(On-screen title: "You Walked to the South Pole. Someone Got There First.")

A 3:14 second-person documentary for SecondPersonStories, made with the `cinematic-film` skill
(`.claude/skills/cinematic-film`). Scott's 1911-12 race to the South Pole, told to "you".

## Files

| File | What it is |
| --- | --- |
| `script.json`, `beats.md` | The 37 narration lines, plus fact notes behind each one |
| `photos.json`, `assets/photos/` | 19 public-domain plates from the 1912-1913 books and newspapers on the Internet Archive, with credits |
| `make_polar.py` | Builds the south-polar map (`assets/prep/map_antarctica.json`) from Natural Earth |
| `scene.py` | The film: board layout, items timed to the narrator's words, camera |
| `audio/eleven/` | The ElevenLabs narration takes (the source voice; regenerating them costs credits) |
| `make_score.py` | The synthesised score (`audio/score.wav`) |
| `tune_cues.py`, `duck_sfx.py` | Sound-effect trims and voice ducking, run between the skill's steps |
| `credits.md` | Every image, font and sound, with sources and licences |
| `shorts/make_shorts.py` | Cuts the five Shorts from the 9:16 render, each with its own hook line, mix and captions |
| `shorts/hooks_*.txt` | The hook candidates scored with `yt-script/hookscore.py` |
| `packaging/` | Titles, thumbnails (`make_thumbnails.py`), description, chapters, tags, pinned comment (`upload_kit.md`) |

## Rebuild

```bash
S=../../.claude/skills/cinematic-film/scripts
python3 $S/split_takes.py --project . && python3 $S/build_narration.py --project .
python3 make_polar.py && python3 $S/prep_assets.py --project .
python3 make_score.py
python3 $S/render.py --project . --cues && python3 tune_cues.py && python3 $S/build_sfx.py --project .
python3 duck_sfx.py audio/narration.m4a audio/sfx.wav audio/sfx_ducked.wav 6
python3 $S/mix_soundtrack.py --project . --sfx audio/sfx_ducked.wav --music audio/score.wav --music-db -4 --sfx-db -3 \
  --duck-ratio 3 --duck-threshold 0.03 --music-level 0.07 --music-eq-dip 4
ffmpeg -y -i audio/mix.m4a -af "alimiter=limit=0.708:attack=3:release=60:level=disabled:asc=1" -c:a pcm_s24le audio/mix_lim.wav
ffmpeg -y -i audio/mix_lim.wav -c:a aac -b:a 256k audio/mix_final.m4a
python3 $S/render.py --project . --size 1920x1080 --out out/final.mp4 --audio audio/mix_final.m4a
python3 $S/burn_captions.py --project . --video out/final.mp4 --audio audio/mix_final.m4a --style highlighter --out out/final_captions.mp4
```

### Version 2: new opening, end card, Shorts

`audio/eleven/T08_new_lines.mp3` is one take of six new lines. Line 0, the opening over the Polar Party photo,
becomes `audio/takes/T00_hook.wav`. Line 38, the end-card call to action, becomes `audio/takes/T08_end.wav`.
The four Shorts hooks become `audio/new/hook_s1..s4.wav`. The cut points are the word times ElevenLabs returned:
0-7.40, 8.25-15.62, 16.10-23.12, 23.55-30.00, 31.00-37.85 and 38.20-41.95 s. Build narration with `--tail 10` for the end card:

```bash
python3 $S/build_narration.py --project . --tail 10        # then the same cues / sfx / score / mix steps as above
python3 $S/render.py --project . --size 1920x1080 --out out/long_v2.mp4 --audio audio/mix_final.m4a
ffmpeg -i out/long_v2.mp4 -c:v libx264 -preset medium -b:v 12M -maxrate 16M -bufsize 24M -pix_fmt yuv420p \
  -c:a copy -movflags +faststart out/south_pole_v2_1080p.mp4          # the upload file
python3 $S/burn_captions.py --project . --srt-only --out out/captions_v2.srt
SP_PORTRAIT=1.75 python3 $S/render.py --project . --size 1080x1920 --out out/vertical.mp4      # the 9:16 film
python3 shorts/make_shorts.py                                # out/shorts/S0..S4
python3 packaging/make_thumbnails.py                         # out/thumbs/
```
