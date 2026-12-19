# 30days Club #3: dead hang every day for 30 days

**Built:** `out/short.mp4` (35.3 s, -14 LUFS, true peak -1.7), `out/preview.mp4`, `out/stills.jpg`, `out/captions.srt`,
`packaging/cover.jpg`, `packaging/upload_kit.md`. Scene: `three3d/scene_short3.js`; pose: `hang()` in `three3d/athlete.js`.
Rebuild: `prosody_voice.py . voice.json` → Whisper words (unprompted, numbers kept as digits for captions) →
`build_audio.py` → `node render.js scene_short3.js pic.mp4` → `python3 finish.py pic.mp4`.

## Gate 1 plan (kept for reference)

**Hook (hookscore 74, STRONG):** "How long can you hang? Your grip may predict your lifespan." The question opens at
0 s and is answered at about 25 s by the Leong study.

| # | Line (voiced, 35.3 s, unprompted Whisper = clean) | Picture |
|---|---|---|
| 1 | How long can you hang? | Frame 0: he jumps up and grabs the bar; the HANG TIME timer starts 0:00 |
| 2 | Your grip may predict your lifespan. Watch 30 days of dead hangs. | Slow push-in on the hands; the DAY 1/30 badge appears |
| 3 | Day 1. 15 seconds... and his hands give out. | Timer runs to 0:15, forearms tremble, the fingers peel open, he drops (buzzer) |
| 4 | Day 5. Three short hangs. Stop before it hurts. | 3 × timer chips (0:15 · 0:15 · 0:15), side view |
| 5 | Day 10. Shoulders down, not up by your ears. | Bad form (shrugged, red ✗), then good form (green ✓) |
| 6 | Myth: it won't make you taller. Any stretch fades within about an hour. | A height ruler: +7 mm, then it drains back down |
| 7 | Day 20. Here's what's working: your forearms. | X-ray mode: forearm grip muscles glow |
| 8 | In 140,000 people, every 5 kg of weaker grip was linked to 16% higher risk of death. | The turn fact on screen with citation (Leong 2015, Lancet) |
| 9 | Day 30. 15 seconds... to a full minute. | Reveal: Day 1 and Day 30 hanging side by side; Day 1 drops at 0:15, Day 30's timer hits 1:00 (flash + drop) |
| 10 | Comment your hang time, and follow for 30 days of squats. | Day 30 hanging calm; NEXT · 30 DAYS OF SQUATS card |

Body: the regular athlete (`human/athlete.glb`, rebuilt with the shoe fix). The Day 30 change is small (morph 0.25):
30 days of hangs changes grip and time, not a physique. The hang times are an illustration, labelled on screen.
Sources: see `script.json` facts. Safety line for the description: skip or get advice if you have a shoulder problem;
start with short holds.

## v2: owner's 4-point review
1. **The 6 s study card is broken up:** the X-ray forearms stay on for "In 140,000 people, every 5 kilos of weaker
   grip" with a GRIP meter dropping by -5 KG, then a short punch card (+16% RISK OF DEATH · a link, not proof ·
   Leong 2015) from "was linked".
2. **Grip:** the thumbs tuck under the bar (they stuck out sideways, which read as open hands), and the fingers drape
   over the bar and curl down its front.
3. **The Day 1 drop:** the fall was capped at 11 cm from before the bar was raised, so he slipped and seemed to
   float. Now on "his hands": the grip opens, he falls the full 24 cm to the floor (a landing thud) and lowers his
   arms. The Day 1 drop in the reveal is fixed the same way.
4. **The outro:** captions are hidden from "follow", so the NEXT · 30 DAYS OF SQUATS card has the screen to itself.

## v3: two more owner notes
- **The Day 1 drop now reads on a phone.** He lets go on "his" (was "give"): the timer turns red, GRIP GONE slams
  in, his hands leave the bar, the camera tilts down to follow him (the empty bar stays in shot), he lands with a
  knee bend (the feet stay on the floor once they touch it) and lowers his arms. That's about 1 s of the fall, up from 0.4 s.
- **The front-shot grip:** the fingers curl much more (knuckles over the top, fingertips down the front of the bar),
  the hand sits a little higher and closer, and the thumb stays tucked under. The top-down close-up still reads.
