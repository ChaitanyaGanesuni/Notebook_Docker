# You Walked to the South Pole. Someone Got There First.

A 2:51 second-person documentary for SecondPersonStories, made with the `cinematic-film` skill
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
