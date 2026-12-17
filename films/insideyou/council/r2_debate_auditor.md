# R2 debate: audience auditor (devil's advocate)

**Sources.** I read all five r2 files, the patch and both scripts. I measured the four demos myself:
- faster-whisper small.en word times and ebur128, in `scratchpad/r2_auditor/deb/`;
- the visual draft at 2 fps (`deb/vis_sheet.jpg`).

**The weakest part of the plan: nobody has seen or heard v4.** Each demo tests a different, older script:
- the sound demos voice **v3** ("cost you?", "One sleep study" first);
- the script demos use **old-tool Michael** (31.6 s and 33.0 s);
- the visual draft runs on **v01 Michael audio**.

The combined build is being chosen by ear from parts that have never met. Section Q3 shows where they collide.

## Q1. Script A, but reorder line 5. As written, A's line 5 garden-paths
**Position.** A beats B for #1: no new scene, and it fixes my four script findings. But A's line 5 is not natural English.
**Evidence** (A demo, whisper):
- 15.30 "Over an hour of sleep," then 0.6 s of pause, then 16.76 "cut". The first clause parses as an amount of sleep you *got*, and "cut" arrives after the pause, so the stake is undone.
- "One sleep study." (20.3-21.0) is then a stray fragment, wedged between the fact and the sting "And people didn't even notice". It delays the best line by 1.5 s.

**Rebuttal to "the stake must be the first word".** It only counts if it's heard as a stake. With the visual patch, the cut and the -1 HOUR stamp arrive within 1 s anyway.
**Change** (the writer's own fallback, the editor's words):
- `spoken`: "One sleep study: over an hour of sleep, cut by a big dose, even six hours before bed."
- The stamp goes on "hour" at about 1.0 s into the line, and the fragment is gone.
- Also in A: line 3's "I'm tired? Blocked." is heard as **the liver** saying it's tired. Whisper writes "I'm tired, blocked". Voice those two words in a second stock voice (a sleepy `af_*`, about 0.9 speed) as the brain's line. It is free, and it makes the joke a two-character beat.

## Q2. Tuned Puck (B), with its lost pace taken back
**Evidence** (whisper on `r2_sound_A`/`B`):

| | A, blend | B, Puck |
|---|---|---|
| "half" lands | 2.88 s | **2.70 s** |
| Stake sentence finished | 4.7 s | **4.4 s** |
| Length | 29.4 s | **28.7 s** |
| Whisper hears "notice?" as a question | no | **yes** |

- Neither take is heard as "drink?". Whisper writes "drink." in both. The designer's F0 measurements (+3.5 and +5.6 st) say the rise is there, so the ear decides. It is not proven.
- "By 5 a.m.," still takes about 1.0 s in both (A 1.60-2.64, B 1.50-2.58). My target was 0.6 s.
- **The regression nobody flagged:** the prosody engine made Puck **2.6 s slower** than v01 Puck (26.1 to 28.7 s). Pace was Puck's main advantage (the retention researcher's Gap 1).

**Risks.**
- **The blend** is a home-made tensor mean, not a voice Kokoro names. It must be re-created bit-exactly for all 6 Shorts, and it is the one that turned "drink" into "drank".
- **Puck** is brighter and younger (the made-for-kids risk), and "wiped" is low-confidence.

**Change.**
- Voice B, but bring inter-line pauses down to 0.15-0.2 s (keep 0.48 s only before the turn).
- Target ≤ 27 s on Script A.
- Pin the voice name and speed in `script.json` so #2-#6 match.

## Q3. Where picture and sound collide
1. **The beats get silently masked on Script A.**
   - The patch's beat loop takes the *last-listed* beat whose time has passed, not the latest in time.
   - In A's line 5, the "cut" beat is listed last but spoken first, so it overrides study, dose, 6 and bed for the whole line. The 0.7 s events lose their framings.
   - Missing words fall back to 40% of the line without any warning: "cost" (gone from line 2), "blocks" (now "Blocked"), "notice" (gone from line 8).
   - **Fix:** sort the beats by their resolved time in `shot_frame`. Have `check_script.py` fail on any beat, cue or `A.w` word that is not in `spoken`.
2. **The riser peaks on the citation.** It runs from "big" to the end of line 5 because it was designed for v3's order. In A it builds over "...before bed. One sleep study", *after* the -1 HOUR stamp. **Fix:** riser from line 4's "down" into the first 0.8 s of line 5, hitting on "hour". Then the silence under line 6 as planned.
3. **"notice" gets four hits.** The visual has a stamp, impact lines and a "?" pop. The sound has a stamp and a boom, and the bed cuts out. D8 allows one hit per moment.
   - **Fix:** drop the visual "?" pop on line 6 and keep the sound stamp.
   - Put the boom on the stamp's **impact frame**, not the word onset. The stamp falls for about 0.12 s, so an onset-timed boom lands early.
   - The silent bed plus the hard cut to the new set is good. Keep it.
4. **Frame 0 sounds don't match frame 0 picture.** The plan puts a heartbeat and a tick over a liver *holding* a can. If fix 4 (the tab already cracking at 0.00) is built, the sound must be the **crack and fizz**, which also pays off "another..." on the loop. **Fix:** a crack and fizz at 0.00 plus the bed's own hit, and drop the tick.
5. **The tail is set twice.** The sound designer keeps TAIL at 0.45 s; the retention researcher wants 0.12 s. **Fix:** 0.15 s. The riser covers the rest.

## Q4. Still wrong after this plan
- **I would still swipe at about 15.3 s** (A's "Over an hour of sleep,"). The picture is still the **grey spotlight lecture room** in the draft, with a smiling liver. The events are added, but the set is kept. **Fix:** line 5 on the night violet with the clock badge kept (`draw_scenes.py` s05).
- **Line 6's "sleeper" reads as a moon or an eyeball,** not a person: a dark oval in a circle with "zzz" (vis_sheet row 4). The 1 AM "you" inset is still a smudge. **Fix:** draw a face-down head with hair, a phone glowing on the pillow, at 2x size.
- **Leftovers in the draft:**
  - the top text is still "SLEEP: 0" (A changed it to "SLEEP: ?");
  - a near-white whip frame at about 11.5 s;
  - the title is still "Still in You at 5 AM", not D9's "Half Left at 5 AM?".
- **Gate before the owner listens:** one `--draft` of the *actual* v4 (Script A + B voice + patch + mix). Then whisper must show every content word right (no "drank", "wife" or "reached"), "half" ≤ 2.8 s and length ≤ 27 s. Then look at it at 2 fps. Only then does the owner choose by ear.
