# Phase 1: the original video, inspected

Source: `05-sugar/out/short.mp4` ("His 30-Day Sugar Detox 😮", commit 8bbfc82).

## Technical specs

| | Original |
|---|---|
| Resolution / aspect | 1080 × 1920, 9:16 |
| Frame rate | 30 fps |
| Duration | 30.77 s |
| Video | H.264, about 19 Mbps |
| Audio | AAC 256 kbps; -14 LUFS integrated, true peak -1.6 dBTP |
| Voice | Kokoro (free, local), the series' 60/40 Michael:Puck blend |
| Music | "Inspiration" (FreePD, CC0): filtered at first, with a drop on the reveal |
| 3D | three.js: a MakeHuman CC0 body in a gym HDRI (Poly Haven, CC0) |

## Scene by scene

| # | Time | Line | Picture | Verdict |
|---|---|---|---|---|
| 1 | 0.0–2.9 | "He quit sugar for 30 days. Watch his liver." | He walks toward the camera in blue X-ray. The "liver" is a flat yellow oval painted on the skin, with 2D sugar cubes falling into it. "HIS 30-DAY SUGAR DETOX" at the top. | **Improve.** Strong idea, weak execution: the liver doesn't read as an organ, and the first frame is a walking man, not the subject. |
| 2 | 3.0–6.3 | "Day 1. One can of soda: about 8 teaspoons…" | He walks in a gym. A flat 2D red "SODA" can pops in, and 8 sugar-cube icons stack up. | **Improve.** It makes no sense to drink soda in a gym, and the 2D can sits on top of a 3D world. |
| 3 | 6.3–7.9 | "That's more than a whole day's limit." | Front walk with the NHS 30 g bar overflowing to "ONE CAN = 117%". | **Remove** for v2. It's a good fact, but the brief drops specific quantities that weren't approved. |
| 4 | 7.9–10.1 | "Day 3. The cravings can hit hard." | Side tracking shot. 2D doughnuts and cubes orbit his head. | **Improve.** He just walks, so the temptation isn't acted out, and the doughnuts look like clip art. |
| 5 | 10.2–11.3 | "But look inside." | A flash to X-ray in profile. | **Keep the idea** (the re-hook at about 10 s). |
| 6 | 11.3–15.7 | "…a litre of cola a day for 6 months more than doubled liver fat." | The yellow oval swells. "LIVER FAT +132%" (Maersk 2012). | **Remove** for v2. The brief has a single study beat; the cola study's dose (1 L a day) is far above the character's. |
| 7 | 15.7–21.5 | "Day 9. The twist: kids cut sugar for 9 days… without losing weight." | The oval shrinks and turns red. "41 KIDS · 9 DAYS", "SAME WEIGHT" with a scale icon. | **Fix.** The "without losing weight / SAME WEIGHT" claim is **not in the paper's abstract** (see below). It also ties the kids' result to "his Day 9", which the brief rules out. |
| 8 | 21.6–24.1 | "Week 3. Fruit can start tasting sweeter." | Normal skin; a 2D apple. | **Remove.** The source study ran for 3 months, so the "week 3" claim is stretched even with "can". |
| 9 | 24.1–26.7 | "And on Day 30? Look at his liver." | Two men walk in profile, Day 1 and Day 30, in X-ray, with a small red liver on Day 30. "ILLUSTRATION · RESULTS VARY". | **Fix.** It shows a dramatic 30-day liver change on *him*, which the brief rules out even with the label. |
| 10 | 27.0–30.8 | "How many days could you last? Comment below… and remember:" | Walking to the camera with a CTA card. Loops into line 1. | **Keep the loop idea.** The CTA becomes the brief's YES/NO question. |

## What worked
- X-ray from the first second, an early re-hook, the day HUD and progress bar, word-by-word captions in the safe zone, sourced on-screen citations, a loop ending, and a clean -14 LUFS mix.

## Problems found
1. **The liver isn't an organ.** It's a glowing ellipse on the skin, so viewers can't tell what they're looking at, which hurts the hook.
2. **Wrong setting.** Drinking soda in a gym, and a 2D can and clip-art sweets over a 3D render.
3. **He only ever walks.** Every shot is the same walk cycle, so no habit, temptation or choice is acted out: "Repetitive animations".
4. **One claim not supported by the source abstract:** "without losing weight" and the "SAME WEIGHT" card. The Schwarz 2017 abstract reports liver fat, visceral fat, DNL and insulin. It says nothing about weight being unchanged.
5. **A study result shown as his result.** "Day 9" plus the kids' study, and a shrunken Day 30 liver on him.
6. **Too much text and too many numbers** (8 tsp, 35 g, 30 g, 117%, 1 L, 6 months, +132%, 41, 9, 3 months). It's hard to follow with the sound off.
7. **The opening isn't the subject.** Frame 0 is a full-body walk; the brief wants the liver itself.
8. **Character consistency is good.** It's one MakeHuman body throughout: same face, hair, shorts and build. v2 keeps him.

## Missing scenes (added in v2)
- An extreme close-up of a real-looking liver at frame 0, with a push-in, then a pull-back to the glass torso.
- The habit acted out: drinking from a can, with 3D sugar cubes around it.
- Temptation: the can on the counter, a reach that stops, and a close-up of his face.
- A clean before/after comparison for the study, kept separate from him.
- The choice: past the cola, he takes the water.
- A direct question to camera, then a dive back into the liver for the loop.
