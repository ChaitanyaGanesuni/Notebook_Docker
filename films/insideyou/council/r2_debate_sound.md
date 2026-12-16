# Round 2 debate: sound and voice designer (Q2, Q3, Q4)

New evidence: I voiced **Script A** with my prosody engine in both voices, ran Whisper on it and mixed it.
- Files: `/tmp/claude-0/s/363911642875/scratchpad/r2_sound/SA_blend_fast/` (blend, with mix: `scriptA_blend_mix.mp3`), `SA_puck/`.
- Configs: `cfg/SA_blend_fast.json`, `cfg/SA_puck.json`. Cue table: `scripts/mix_r2A.py`.

## Q2. Blend or tuned Puck: the blend, and it still wins on Script A

| Script A, same engine | Blend 60/40 | Tuned Puck |
|---|---|---|
| Length (first takes) | 32.3 s, then **30.5 s** after +5% speed and pauses ×0.85 | 30.9 s |
| Whisper | every content word right | **"I'm *a* night shift"** (should be "on") |
| Pitch range per second | **8.1 st** (Tom 8.7) | 7.0 st |
| "drink?" | 90→128 Hz, held up | 100→124 Hz, then **creaks down to 79 Hz** |
| "I'm tired?" / "Tonight?" | level-high, no fall | level-high, no fall |
| "half" / "cut" in the fast take | 2.6 s (meets the auditor's ≤ 3.0 s gate) / 15.7 s | — |

- On v3 (r2_sound A and B) the blend also led: 192 wpm against Tom's 193, 8.9 st against Puck's 6.9, and the question rises held without the vowel turning into "drank".
- **Risk of the blend:**
  - It is our own voice, so it must be locked: weights, `f0_expand` 1.30 and the seed, written into `FORMAT.md`.
  - It runs about 5% slower than Puck, so Script A needs base speed 1.13 to stay inside the 30-s band.
- **Risk of Puck:**
  - Short words lose their endings: "wiped" (p 0.09), "on" heard as "a", and the creak at the end of "drink".
  - It is the lighter, younger timbre that `sound_plan.md` 1.1 warned reads as kids' content.
- **Rebuttal to the auditor** ("Puck, clearly"): that verdict was on the v01 renders. Its two Puck fixes, the question rise and "wiped", are now built into the engine for both voices. Once both voices have them, the blend measures better. The owner's ear still decides.

## Q3. Where picture and sound clash, and the fix for each

1. **Frame 0.** The can-crack animation, my heartbeat and tick, and the bed's first-sample hit all land on frame 0. Three transients make a smear.
   - **Fix:** a `snip` at 0.0 (gain 0.7) for the crack, a `shimmer` at 0.03 (0.3) for the fizz, and the heartbeat at 0.5 underneath. Drop the `tick`.
   - Voice lead-in 0.08 s; tail 0.30 s (was 0.45). The seam gap is then 0.38 s, with the loop riser filling it.
2. **The turn needs one silence, not two.** Script A keeps the old `hush` on "cut" (line 5), and the auditor also asks for a 0.4 s cut there. Line 5 now *opens* on the stake at a hard cut.
   - **Fix:** a `riser` from "breaking" (line 4) that peaks on line 5's hard cut. A `stamp` 0.75 plus an `impact` 0.5 on "cut".
   - The music stays in through line 5 and **drops to silence for the whole of line 6**, from 0.06 s before line 6 to line 7.
   - That silence lands on the new violet line-6 set. Hard cut plus silence is the strongest moment of the Short, so keep them together.
   - `stamp` 0.8 plus `boom` 0.55 on "notice". The bed comes back on its 8.58 s downbeat at "Five a.m.".
   - **Delete `score.hush` from Script A.** With the bed in use, nothing reads it.
3. **Stamp impact timing.** The visual stamp lands its squash at `t_hit` (after 0.04 s of shadow); my stamp SFX fires at the word onset minus 0.02 s.
   - **Fix:** both must read the same `audio/words.json` (plan step 5). Otherwise the picture sits about 0.2 s off the sound, the 170-280 ms error I measured.
4. **Beat SFX density.** The visual patch asks for a `click` on every beat without a cue. That is about 30 framings in 30 s. My Script A table already has **28 cues in 30.5 s**, 0.9 a second. Clicks on every beat would take it to about 1.5 a second, the "punch and whoosh on every sentence" fatigue that r2_visual itself cites.
   - **Accept:** a `drop` on "dose" (0.45) and `ticks` on "six" (0.3), both in the table.
   - **Reject:** a `pop` on the line-6 cut, because the silence is the hit there, and clicks on the other beats.
5. **Cut whooshes.** On the hard cuts (lines 2, 5 and 6) drop the auto `whoosh`: a hard cut wants a dry edit or a hit, not a swish. That needs a 1-line engine change: skip the whoosh when `in.type == "cut"`.

## Exact Script A changes to my phrase tables and cues (built and tested)

- **Phrases:**
  - L1 "Midnight energy drink?" (rise 5) | "By five a.m., about half can still be in your blood." (emph half)
  - L2 "I'm your liver." | "And your sleep pays for this." (emph sleep, pays)
  - L3 "Twelve twenty." | "I'm tired?" (rise 4) | "Blocked." | "Left on read."
  - L4 "One a.m." | "You're scrolling." | "I'm on night shift, breaking it down." (gap 0.31 into the turn)
  - L5 "Over an hour of sleep, cut by a big dose even six hours before bed." (0.95×, emph hour, even) | "One sleep study." (1.04×, a throwaway)
  - L8 "Tonight?" (rise 4) | "You're wiped." | "No idea why." | "So you reach for another..." (rise 2)
- **Cues:** "pays", "blocked", "read" (pop), "shift", "cut", "dose", "six", "notice", "alarm", "wiped" (pop 0.35, the sweat drop), "reach" (the riser to the end of the file).
- **Mix measured:** -14.0 LUFS, -1.3 dBTP, the bed 13.7 LU under the voice, momentary spread 9.2 LU.

## Q4. What this plan still doesn't fix

1. **Line 5's word order is hard to voice.** Whisper runs "One sleep study and people didn't even notice" together across the line gap. The tag reads as the start of line 6.
   - **Fix:** keep the writer's fallback order: "One sleep study: over an hour of sleep, cut by a big dose, even six hours before bed." Otherwise give line 5's gap 0.45 s, not 0.37 s.
2. **No one has listened yet.** All of my claims are measurements. Before upload, the owner should hear `scriptA_blend_mix.mp3` against the Puck version on a phone speaker.
3. **A ±0.2 s timing error remains until words.json lands in the engine.** It affects captions, beats and stamps, so step 5 is not optional.
4. **One question still falls.** "But what did it cost you?" is gone, but any new wh-question must be marked `rise: 0`, and every yes/no question needs a rise in the table. The Whisper check should also print the pitch change on each "?" word.
