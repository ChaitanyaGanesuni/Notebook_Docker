# Hindi history Shorts: test batch

Three Indian history Shorts told as past-tense stories (the old second-person "तुम" scripts are kept as script_tum.json), animated stick figures drawn in code with the toon-short skill.

| # | Short | Length | Hook |
| - | ----- | ------ | ---- |
| 1 | `01-saragarhi`: 21 soldiers against about 10,000, 1897 (v2: count-up hook, drums, stamp, Morse, the 21 names) | 53 s | 21 सैनिक बनाम + counter |
| 2 | `02-manjhi`: Dashrath Manjhi cuts a road through a hill | 57 s | पहाड़ बनाम एक हथौड़ा |
| 3 | `03-ramanujan`: failed college, Fellow of the Royal Society, 1729 | 68 s | कॉलेज में फेल / गणित का जादूगर |

Each folder has `script.json` (with fact notes, hedges and sources), `draw_scenes.py` (the animated scenes),
`audio/take.mp3` (one ElevenLabs take, voice "Vedish"), and `packaging/upload_kit.md`.

## Rebuild

```bash
cd films/hindi/01-saragarhi
S=../../../.claude/skills/toon-short/scripts/toon_short.py
python3 $S voice --project . --gap 0.2 --target 53   # Saragarhi v2 timing; the others use the defaults
python3 $S audio --project .     # effects, score, ambience
python3 $S render --project .    # out/short.mp4
```

`audio/takes/T01.wav` is ignored by git: rebuild it with
`ffmpeg -i audio/take.mp3 -ar 44100 -ac 1 audio/takes/T01.wav`.

## The two-week test

- Post one every 2-3 days, around 6-9 pm IST. Ramanujan on 22 December (National Mathematics Day).
- After 48 hours, compare: views, "viewed vs swiped away" (aim above 70%), average % viewed (aim above 80%),
  and subscribers per 1,000 views.
- Whichever topic wins (war and courage, ordinary people, or science) sets the next five.
