# Showrunner decisions after the debate round

Positions read: `debate_facts.md`, `debate_hooks.md`, `debate_writer.md`, `debate_sound.md`, `debate_packaging.md`, `debate_visual.md`. The auditor's `debate_auditor.md` is still running and gets an addendum below if it changes anything.
Rule used: evidence beats opinion, and facts outrank hooks. When the scorer's gap is under 5 points, the line whose stake word is spoken sooner wins.

## D1. Short #1's hook: the merged line

- **Spoken:** "Midnight energy drink? By 5 AM, about half of it can still be in your blood." / "I'm your liver. But what did it cost you?"
- **Top text:** `CAN: 1` / `SLEEP: 0`. It shares no words with the voice.
- **Sound:** a can-fizz at 0.00 s, then the series sting.
- **Why:** the hook specialist withdrew 1A. Its "you never fell asleep" has no source and contradicts the turn (the fact editor). The merge keeps the writer's structure (73) and takes "blood" from the hook specialist.

## D2. Loop: keep the hybrid

The payoff comes first, then an unfinished tag of 1.5 s or less that line 1 completes. **Short #4 tests a hard ending** as its single variable.

- **Why:** the "no outlier loops" finding rests on 4 transcripts and shows a loop isn't needed, not that it hurts (the hook specialist, the writer and the sound designer agree).
- **#1's last line:** "Tonight you're wiped. Didn't notice? So you reach for another..." The payoff is now spoken before the tag.

## D3. Length: 28-35 s

Words are counted as every token in `spoken` (the writer's rule).

- **#2:** apply the writer's 5 cuts, to 89 words. Keep "I'm your knuckle" only if the 89-word cut keeps the hook at 70 or above.
- **#3:** apply the writer's cuts, to about 91 words.
- **#1:** stays at about 91 words.
- **#1 line 7:** "Dawn" becomes "5 AM." (5 AM is dark in winter.)

## D4. Voice: an adult, dry narrator, not Clover

- Every member who answered agrees: the deadpan scripts suit it, and it lowers the made-for-kids risk.
- **A/B test:** 82 credits, blind, on a phone speaker. Callum against one dry library voice aged 25-40, run **after the words are frozen**. **Needs the owner's approval (Gate 2).**

## D5. Cadence and budget

- **Until the 10 Jan reset:** 2 a week, Tuesday and Saturday at 15:00 UTC, all on one half-rate model (v4 Turbo, with Flash v2.5 as the fallback).
- **Spend:** the A/B 82, then #1 about 232, #2 about 265, #3 about 268, #4 about 260. That leaves about 373, above the 300 floor.
- **After the reset:** 3 a week, and only once 2 Shorts are in hand.
- The 18:30 ET time and "3 a week" in FORMAT.md are corrected (see D11).

## D6. Long form: script now, voice later

- **Now:** write the 3-4 minute 16:9 "Your Organs When You Drink an Energy Drink at Midnight" script and check that it renders at 1920x1080. This costs 0 credits.
- **Voice it after 10 Jan, only if by 17 Jan:** 2 or more Shorts reach 65%+ viewed-vs-swiped and 90%+ average viewed, OR any Short passes 10k views, OR search brings over 20% of views.
- The roughly 1,450 credits are **the owner's decision**.

## D7. Visuals for #1 v2

The visual director remaps the scenes to the v2 lines:

1. **Scene 1:** the liver cracks the can (fizz), and a 50% stamp lands on "half". The exact-loop setup stays.
2. **Scene 2:** 12:00 AM, "what did it cost you?"
3. **Scene 5:** the sleep study, with "-1 HOUR" on "cut".
4. **Scene 6:** "DIDN'T NOTICE" on "notice", with the source line.
5. **Gauge:** wherever it appears, it prints no number the voice doesn't say, and its mark reads "~HALF".

Other visual changes:

- **Can:** a taller drink can with a tapered neck, a pull tab, a striped label with no brand, condensation and fizz.
- **Scene 3:** drop the red cross. Two caffeine orbs cover the brain's "ears", and the "I'M TIRED" bubble greys out and bounces off. Approved as a simplification of receptor blocking; the caption says "blocks the signal", not "earmuffs".
- **Knuckle:** a bent finger seen from the side, with the face on the knuckle and a cutaway window where the gas pocket forms. **Brain:** no stem.
- **The loop seam:** line 8 gets `"move": "out"` and `"punch": 0` in all three Shorts. There is no renderer change for now (within about 1%).
- **"You":** a round inset with a faceless silhouette (duvet, phone glow, hands).
- **Cover frame:** line 1 just after "half": the face at about 45% of the width, the stamp, and a burned "HALF".

## D8. Sound

- Re-key every cue to the v2 words. Add a check that every cue and hit word exists in its line, because an unmatched cue silently lands at 40% of the line. **Owner: the showrunner.**
- One hit per moment: no hush, drum and boom stacked on one word.
- The sting is "tick, lub-dub" on frame 0. There is no spoken "Rewind"; the badge flash plus a whoosh is the series signature.
- Master each Short by hand at -14 LUFS, -1 dBTP until the engine is fixed.

## D9. Packaging

| Short | Title | Cover words |
| --- | --- | --- |
| #1 | Midnight Energy Drink: Half Left at 5 AM? | the "HALF" frame (D7) |
| #2 | Knuckle Cracking 50 Years: Arthritis? | LEFT VS RIGHT |
| #3 | Awake 24 Hours: Impaired With 0 Drinks? | LIKE 0.10% |

Descriptions:

- **#1:** the FDA line that experts advise against energy drinks for children and teens.
- **#2:** 36,500 is credited as Dr Unger's own count, and the line reads "no link found", never "safe".
- **#3:** a neutral drowsy-driving line; it does not imply 0.08 applies to everyone (under-21 drivers face zero-tolerance limits).
- **All:** the sources and "not medical advice".

Also: update the `title` field in all three script.json files, and change #3's top text to `0 DRINKS` / `LIKE 0.10%`. "NO ALCOHOL REQUIRED" reads like a dare, which the standards rule forbids.

## D10. Frame 0 before voice

Before any credits are spent, render a silent draft with a hand-written timing file and look at frame 0 of each Short at phone size.

## D11. Owners for the gaps nobody held

| Gap | Owner |
| --- | --- |
| Publish checklist (made-for-kids default, unlisting the kids' song, Related video links, pinned comments) | packaging |
| The 48-hour retention read | hook and retention |
| The cue-word check and FORMAT.md corrections | showrunner |
| Building the #2 and #3 props (MRI ring, split counters, steering wheel, cone, a comparison gauge labelled "like", not "BAC") | visual |

## What goes to the owner at Gate 2

1. Approve the 82-credit blind voice A/B, then one take per Short on the half-rate model.
2. Approve 2 a week until 10 Jan.
3. Decide later on the long-form voice budget: a bigger plan, half rate, or your own voice.

## Addendum after the auditor's position (`debate_auditor.md`)

- **A1. #2's hook misattributes 36,500.** The number is Dr Unger's count, not the viewer's. New hook shape: "Crack your knuckles twice a day for 50 years: that's 36,500 cracks." The arithmetic is true (2 x 365 x 50), it is also his count, and "One doctor did exactly that..." becomes the turn. Say 36,500 once in the voice.
- **A2. #3 has no driving scene** (the standards rule): no brain at a steering wheel, no car. Show the comparison as a gauge labelled "LIKE 0.10%" next to a pint glass with a big "0". Use "the legal limit" or "the drink-driving limit" for the global English audience. Keep the decimals to one ("0.10%") in the voice.
- **A3. #2's top text** must not claim a settled answer, since the MRI finding is one study. Example: `MRI CAUGHT IT`.
- **A4. Order:** voice #1 and draft-render it before voicing #2 and #3. Write the A/B test line from the frozen v3 hook, not the v1 one.
- **A5. Already fixed:** the `pulse` crash. All three scripts use a list since v2.
- **A6. Long form:** after the reset, the roughly 1,450 credits are about 5% of a monthly allowance only if the plan resets to about 30k characters. The current plan's limit is 30,176, so that holds. It stays the owner's call, and the animatic can be made now.
