# Round 2 debate: visual director (Q1, Q3, Q4)

## Q1. A or B? From the picture side: A

**Position.** Ship A. In scene work, A costs about an hour. B costs about 3 hours and brings two new risks.

**What A costs.**
- No new scenes.
- Three scene functions change (see the remap below): s02 needs one label, s05 needs a reorder of about 25 lines, and s08 needs two words changed.
- Everything else is `beats` JSON.

**What B costs.**
- A new 3 AM scene (s04 plus the 3am grade, a clock at 3:00 and a "video" inset), and SCENES renumbered 5 to 9.
- A new action for line 2: "Nobody asked me" kills the receipt gag.
- A new stamp for line 8, which no longer says "2 hours". "~HALF" on "halfway" would be a good visual callback.
- **Colour clash.** B's 3 AM scene and my new line-6 set are both 3am violet, so the line-6 set needs a new grade (about 10 lines in GRADES).
- **Weakest asset.** B's rule of three (scrolling, group chat, video) leans on the "you" inset, which is still my weakest drawing.

**A's line 5 as English.** "Over an hour of sleep, cut by a big dose even 6 hours before bed. One sleep study." It reads as a headline, and "One sleep study." at the end sounds clipped.
- I back the writer's own fallback: "One sleep study: over an hour of sleep, cut by a big dose, even 6 hours before bed." It's natural, and the stake still comes in the first second.
- The picture works for either order. Only the first beat changes (both maps are below).

## Q3. Where picture and sound clash, and the fix for each

1. **Frame 0.**
   - The picture: the tab cracks and fizz sprays on frames 0-2.
   - r2_sound removes line 1's `pop` at 0 and uses a heartbeat and a tick there. That leaves a can-crack with no crack sound, against D1 ("can-fizz at 0.00").
   - Fix: line 1 cues = `pop` 0.6 at t 0 (the crack) plus `heartbeat` 0.7 at t 0. Drop the `tick`: nothing on screen ticks.
2. **The line-6 hush against my hard cut.** These agree, as long as the cut is silent.
   - The engine's `audio` step puts a whoosh on every cut. A whoosh at the start of the music drop breaks the silence.
   - Fix: no whoosh on the line-6 cut. Line 6 gets `"whoosh": 0`, or `build_sfx` skips cuts where `in.type == "cut"`.
   - The drop should start on the cut frame, which is L(6) − 0.12 s.
3. **The "notice" stamp against the stamp and boom.** Same idea, but two different clocks.
   - My stamp lands on the engine's letter-count time. The boom lands on Whisper's time, and the two are 170-280 ms apart (r2_sound §4).
   - Fix: plan item 5 must feed `Project.words()` itself, so captions, beats, `A.words`, stamps and cues all read one clock (see Q4 #1). Then the stamp's impact frame (t_hit + 0.04) sits on the boom.
4. **Line 5's riser ("big" to the end) against my line-5 events.** They're compatible: the riser carries the line.
   - I withdraw my "drop or impact on dose" cue suggestion. The orb's landing squash plays silent under the riser (one hit per moment, D8).
   - But in A the "-1 HOUR" stamp now lands about 0.2 s into the line with no hit. Add `stamp` 0.7 on "hour". That is a separate moment from the riser, which starts later on "big".
5. **The loop riser ("reach" to the end) against s08.** These match. The can slides in over the same span and lands on the last frame, into the frame-0 hit.
   - Line 8 should come in on a whip, not A's dissolve. The dissolve is 0.6 s of blur on a clock jump.
6. **Silent beats.** My in-line re-frames stay silent. I withdraw the optional "click on each beat": at 0.8 SFX a second the mix is already full.

## Remap of my patch to Script A (exact)

**script.json `in` types.** Lines 2, 5 and 6 come in on `cut`, line 8 on `whip` right, and line 3 `move: hold`.

**Beats.** The renderer must apply beats in time order, not list order. That is a bug in my patch: add `beats = sorted(beats, key=time)`.

- L1, unchanged: drink 1.25 (x .9, y −.7), By 1.22 (x −.3, y −.35), half 1.0, blood 1.1 (y −.3).
- L2: liver 1.25 (y −.2), pays 1.0. In s02, `wt(A,"cost")` falls back to the hit "pays". Receipt total: `"???"` becomes `"SLEEP: ?"` (it matches the top text).
- L3: tired 1.2 (x .5, y −.4) for the bubble insert; blocked 1.22 (y −.4) for the brain with earmuffs; read 1.0. s03 already falls back to "blocked". Optional gag: a small "Seen 12:20" label under the greyed bubble from "read".
- L4: scrolling 1.3 (x 1.0, y −.9) as an insert on the "you" inset (it also fixes the smudge); shift 1.22 (x −.5, y −.6) for the hat; breaking 1.28 (x .3) for the fist.
- L5, as written:

  | Word | Framing | What shows |
  | --- | --- | --- |
  | hour | 1.0 | the wide; the stamp lands |
  | cut | 1.3 (x 1.0, y −.5) | insert on the clock wedge, with the jaw drop |
  | dose | 1.0 | the orb drop |
  | bed | 1.25 (x −.9, y −.3) | insert on the sleeper swallowing the dose |
  | study | 1.28 (x .9) | insert on the clipboard, with the source credit |

  With the fallback order, add study 1.28 (x .9) first and then follow the same map.
- **s05 code: needed, because the new order breaks it.**
  - Decay the clipboard grow on `study + 0.8`, not on `dose`.
  - Delete the sleeper's collapse at `cu + 0.2`. "cut" now comes before "bed", so the sleeper would never appear.
  - At "dose", ease the "-1 HOUR" stamp to scale 0.6 at (420, 640), so the orb can drop at (760, 860) without hitting it.
- L6: unchanged (people 1.15, y −.3; notice 1.0). Only the new set changes. Move its liver up to y 1400 to clear the source credit.
- L7: Alarm 1.25 (x .9, y −.6), hours 1.0, Still 1.2 (x −.8). s07's `wt("still")` matches "Still".
- L8: wiped 1.22 (y −.3), idea 1.0 (x −.4), reach 1.0 (must stay zoom 1, x 0, y 0 for the seam).
  - s08 reads "notic". Script A has no "notice" in line 8, so it falls back to the hit "another", and the shrug and "?" pop would land on the last word with zero life.
  - Change both `wt(A, "notic")` calls to `wt(A, "idea")`.

## Q4. What this plan still doesn't fix

1. **One clock for words.** Today `Project.words()` estimates times from letter counts.
   - Fix: if `audio/words.json` exists, take caption word *i* of a line from Whisper word *i* (aligned by `norm()`, falling back to the estimate when the counts differ).
   - It's one function. Without it, every visual hit is 0.2-0.3 s off its sound.
2. **0-1.2 s is still one framing.** The crack happens, but the pose is held.
   - Fix: in `midnight_frame`, use `tab = ease((tt + 0.06) / 0.08)` and the same offset for the fizz, so frame 0 is mid-crack. It's shared with s08, so the seam stays pixel-exact.
   - Also start the "drink" beat earlier: `offset` −0.15.
3. **The loop's 1% zoom jump** (line 8 ends at 1.03, line 1 starts at 1.02). Fix: line 1's `MOVES` start, or a `"zoom_from"` field.
4. **The liver is face-on in every shot.** There's no side or low angle. Fix for later: mirror and tilt the line-7 sunrise shot (`tilt` and an `sx` flip in `toon`).
5. **The "you" inset stays faceless and generic.** It's fine as a big insert, a smudge when small. Never show it under r 200 unless a beat punches in on it.
6. **The cover frame changes.** "~HALF" now falls at "half" with impact lines. Pick the cover frame 0.3 s after "half" (the stamp has settled), not the old one.
7. **Not checked yet:**
   - a full-res (1080) render of the patch;
   - Whisper times against my beats under the new voice. Re-cut a `--draft` once the voice and words.json exist, and look at every beat frame.
