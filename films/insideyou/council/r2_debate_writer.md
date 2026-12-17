# Round 2 debate: head writer (Q1 and Q4)

Read: `r2_debate_questions.md`, `r2_audit.md`, `r2_retention.md`, `r2_sound.md` (the phrase engine, §3.1/§4.1) and `r2_visual.md`.
I changed only my own file, `r2_script_A.json`: line 5 is reordered, line 2 and line 6 each lose one word, and every line now has a `kokoro.phrases` table.
It passes `check_script.py` at 90 words. `r2_script_A.m4a` has been re-voiced; the base.en whisper check found no word errors.

## Q1. A or B? Position: A for Short #1. Line 5 changes to a natural order with the number still first.

**Why A, not B:**
- **A uses the scenes the visual patch already has** (8 lines: hard cuts on 2, 5 and 6, a new line-6 violet sleeper set). B's ninth line and new 3 AM scene would also want violet, and every line from 6 on would need remapping.
- **A already fixes all four of the auditor's script findings:** the dead line 2, the lecture at 13-17 s, "did I sleep?", and "your wife".
- **B is funnier, but by margins.** The rule of three, the grudge and "halfway-ish" are B's real edge. Keep B as the template for #2 and #3, where the scenes are not drawn yet.
- **Rebuttal.** "B is the bolder script, so ship the bolder one." Boldness costs a new scene and a remap on top of a patch that is already the biggest change this round. The auditor's main finding is the 13-17 s swipe, and A fixes it at zero art cost.
- **Optional, from B, after the fact editor rules:** line 7 "Still on it." could become "I'm halfway-ish." (the same word count). It calls back to the hook's "about half".

**A's line 5 as drafted is not natural English.** In "Over an hour of sleep, cut by a big dose even six hours before bed. One sleep study.", "dose even six" scans as "a big dose, even", the passive "cut by" sounds like a headline, and "One sleep study." trails off like a footnote.

**The new line 5:** "Over an hour of sleep. That's what a big dose cut in one sleep study, even 6 hours before bed."
- **The number still comes first.** "hour" now lands at **15.5 s** in the re-voiced A demo (v3: 20.6 s), and the "-1 HOUR" stamp gets a phrase of its own.
- **The second sentence is ordinary speech.** "One sleep study" stays spoken (rule 11), "a big dose" stays (never "a can"), and "even 6 hours" carries v3's "still".
- **Visual beats move to the new words:** "hour" gets the stamp and a wide, "study" gets the source line and a punch-in, "six" gets the clock wedge, and "cut" gets the jaw drop.
- **Line 6** drops "And" to keep the script at 90 words: "People didn't even notice." This is the same as B, so the editor sees one wording.

**A's phrase table** (`kokoro.phrases` in the JSON; speed is multiplied by the base 1.08; pause in s; rise in st on the last word):

| # | Phrases | Speed | Rise | Emphasis | Line gap |
| --- | --- | --- | --- | --- | --- |
| 1 | "Midnight energy drink?" / "By five a.m., about half can still be in your blood." | 1.0 / 0.97 | 5 on drink | drink, half | 0.24 |
| 2 | "I'm your liver." / "Your sleep pays for this." | 1.0 / 0.98 | none (statements) | liver, pays | 0.24 |
| 3 | "Twelve twenty." / "I'm tired?" / "Blocked." / "Left on read." | 1.02 / 0.98 / 0.96 / 0.98 | 4.5 on tired (a quoted, mocking question) | tired, Blocked, read | 0.26 |
| 4 | "One a.m." / "You're scrolling." / "I'm on night shift, breaking it down." | 1.02 / 1.02 / 1.04 | none | scrolling, shift | **0.48 (before the turn)** |
| 5 | "Over an hour of sleep." / "That's what a big dose cut in one sleep study, even six hours before bed." | **0.94** / 0.98 | none; the comma keeps the continuation tone | hour, cut, even | 0.39 |
| 6 | "People didn't even notice." | 0.88 | none (a statement now) | notice | 0.30 |
| 7 | "Five a.m." / "You're asleep." / "Alarm in two hours." / "Still on it." | 1.02 / 0.98 / 1.0 / 1.0 | none | asleep, alarm, still | 0.28 |
| 8 | "Tonight?" / "You're wiped." / "No idea why." / "So you reach for another..." | 0.98 / 0.94 / 1.0 / 0.97 | 3 on Tonight, 2 on another (the loop hangs) | wiped, why, another | tail |

- **Pause after each phrase:** 0.11-0.20 s, following the sound designer's punctuation rule and keeping the retention cap of at most 2.5 pauses over 0.6 s per 10 s.
- **Expected length:** at the engine's base 1.08 (about 200 wpm, the winners' 194-206), A should land at about 27-28 s. The plain-Kokoro demo reads at 174 wpm and 31.7 s.
- **The engine's stress list is keyed to v3:** remove cost, blocks, wide, two; add pays, tired, Blocked, read, scrolling, asleep, why. "Didn't notice?" is gone, so its rise goes too.

## Q4. What the plan still doesn't fix

1. **Every word key in the plan is a v3 word** (visual beats "cost", "study", "6", "dose"; the sound cues; the stress list). Key A's words instead: pays (2), blocked/read (3), scrolling/shift (4), hour/study/six/cut (5), asleep/alarm (7), wiped/why/another (8). Fix: run `check_script.py` and the Whisper words.json step after the remap, and make the build fail on any cue whose word is missing.
2. **"You" has no picture where A's jokes need one.**
   - **1 AM, "You're scrolling":** the scene needs a big phone-glow inset, not the illegible one the auditor found.
   - **5 AM, "You're asleep":** this is the sleep story's proof. Reuse the line-6 violet sleeper (frowning) as an insert, or the audit's "did I sleep?" problem comes back.
3. **The fact editor hasn't ruled on four rewordings yet:** line 5's new order, "\"I'm tired\"? Blocked.", "Your sleep pays for this." and "No idea why." Nothing should be voiced for keeps before that ruling. Any fallback must also stay in the 70-90-word band.
4. **The hook is still about 4.6 s, and "half" only lands at about 3.3 s** (about 2.9 s after the tempo change). Line 1 is the approved D1 wording and I don't reopen it, but the top text `CAN: 1` / `SLEEP: ?` must be readable by frame 4, with its own slide-in.
5. **The loop seam is solved in sound** (the riser and no end fade). In the words, "So you reach for another..." runs into "Midnight energy drink?". With line 1's 5-st rise, the seam reads as one sentence. Keep the 2-st hang on "another" and no tail longer than 0.45 s.
6. **No ASR gate in the build yet** (the sound designer's §4.8). Until it exists, one bad take ("reached", "drank", "you can reach") can ship. It should be a blocking step, not a report.
