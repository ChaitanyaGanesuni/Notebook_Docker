# You Kept Fighting World War II Until 1974

SecondPersonStories, episode 2: Hiroo Onoda, as a 1:12 vertical cartoon Short. Built with the
`toon-short` skill: stick-figure scenes drawn in code, one per narration line, camera moves timed
to the narrator, word-by-word captions, a year tag and an ILLUSTRATION label.

## Rebuild

```bash
cd films/onoda-short
python3 draw_scenes.py                                                  # art/01.png ... art/15.png
python3 ../../.claude/skills/toon-short/scripts/toon_short.py stills --project .   # out/stills.jpg
python3 ../../.claude/skills/toon-short/scripts/toon_short.py render --project .   # out/short.mp4
```

The voice (`audio/take.mp3`, ElevenLabs) and the finished mix (`audio/mix_final.m4a`) are
committed. To rebuild them, run `toon_short.py voice` and then `toon_short.py audio`.

## Files

| Path | What it is |
| --- | --- |
| `script.json` | The narration lines, picture notes, sound cues, score, facts and sources |
| `draw_scenes.py` | The 15 scenes, using `.claude/skills/toon-short/scripts/stickdraw.py` |
| `art/cast.png` | The four characters as drawn, a reference for later episodes |
| `art/ai/` | The AI route: a character sheet and two seedream scenes (not used in the final cut) |
| `art/prompts.json` | Picture prompts for the AI route, written by `toon_short.py prompts` |
| `packaging/` | Hook drafts and the upload kit (title, description, pinned comment) |
| `fonts/` | Bebas Neue (OFL), used for the captions |
