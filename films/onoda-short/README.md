# You Kept Fighting World War II Until 1974

SecondPersonStories, episode 2: Hiroo Onoda, as a 1:12 vertical cartoon Short. Built with the
`toon-short` skill: stick-figure scenes drawn in code, one per narration line, camera moves timed
to the narrator, word-by-word captions, a year tag and an ILLUSTRATION label.

The characters are animated. They walk, salute, talk, look up, catch and toss the leaflet, hand
over the sword. The motion runs through the cuts: each line's `in` field in `script.json` sets a
whip, tilt, push, dissolve or flash. The shots are laid out so screen direction holds, and an
action started in one shot finishes in the next. The list of what carries across each cut is at
the top of `draw_scenes.py`.

## Rebuild

```bash
cd films/onoda-short
python3 ../../.claude/skills/toon-short/scripts/toon_short.py stills --project .   # out/stills.jpg
python3 ../../.claude/skills/toon-short/scripts/toon_short.py render --project .   # out/short.mp4, animated (about 5 min on 4 cores)
python3 ../../.claude/skills/toon-short/scripts/toon_short.py render --project . --static --out out/short_static.mp4
```

`--static` renders the earlier version, still pictures with camera moves only, from
`art/NN.png`. Write those PNGs first with `python3 draw_scenes.py`.

The voice (`audio/take.mp3`, ElevenLabs) and the finished mix (`audio/mix_final.m4a`) are
committed. To rebuild them, run `toon_short.py voice` and then `toon_short.py audio`.

## Files

| Path | What it is |
| --- | --- |
| `script.json` | The narration lines, picture notes, sound cues, score, facts and sources |
| `draw_scenes.py` | The 15 animated scenes, using `.claude/skills/toon-short/scripts/stickdraw.py` |
| `art/cast.png` | The four characters as drawn, a reference for later episodes |
| `art/ai/` | The AI route: a character sheet and two seedream scenes (not used in the final cut) |
| `art/prompts.json` | Picture prompts for the AI route, written by `toon_short.py prompts` |
| `packaging/` | Hook drafts and the upload kit (title, description, pinned comment) |
| `fonts/` | Bebas Neue (OFL), used for the captions |
