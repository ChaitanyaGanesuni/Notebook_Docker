# Debate: fact & standards editor

Read before this file: debate_questions.md, the v2 `script.json` files, hooks_retention.md, audit.md, visual_notes.md, packaging_growth.md and sound_plan.md. The evidence is in `facts_research.md`. Verdicts use the same scale: CONFIRMED, NEEDS HEDGE, WRONG, UNVERIFIED.

## (a) v2 scripts, line by line

**#1 Energy drink**

| Line | v2 text | Verdict / change |
| --- | --- | --- |
| 1 | "Midnight energy drink? By 5 AM, about half of it can still be in you." | CONFIRMED. The hedge is right. |
| 2 | "I'm your liver. But what did it cost you?" | CONFIRMED (no claim). |
| 3 | "12:20. It's in your blood. Your brain stops hearing 'I'm tired.'" | CONFIRMED. Blood levels peak 15-120 min after drinking; the adenosine part is a simplification. |
| 4 | "I'm on the night shift, breaking it down." | CONFIRMED. The liver does about 95% of the work, through CYP1A2. |
| 5-6 | "One sleep study: a big dose 6 hours before bed still cut over an hour of sleep. / And people didn't even notice." | CONFIRMED (Drake 2013: n=12, a 400 mg pill, the sleep diaries missed it). Keep "a big dose", never "a can". |
| 7 | "Dawn. Your alarm's in 2 hours. I'm still on it." | CONFIRMED as a story beat. "Dawn" at 5 AM is only true in summer. Harmless, but "5 AM." is cleaner. |
| 8 | "Tonight you're wiped. So you reach for another..." | CONFIRMED (story, not advice). Never pair it with a dose or a number of cans. |

**#2 Knuckles**

| Line | v2 text | Verdict / change |
| --- | --- | --- |
| 1 | "36,500 cracks. They swore you'd lose your hands to arthritis." | CONFIRMED. 36,500 is Unger's own figure ("at least 36,500 times"), and the arthritis line is the folk claim he tested. |
| 3 | "You bend me, and my joint pulls apart." | CONFIRMED (fixed from v1). |
| 4 | "For years, they called it a bubble bursting." Badge 1971 | CONFIRMED (Unsworth 1971). |
| 5 | "Then an MRI filmed it. The pop came as a gas pocket was born." | CONFIRMED. Correctly attributed to the MRI, with no "case closed". |
| 6 | "One doctor cracked his left hand at least 36,500 times. His right? Almost never." Badge "50 YEARS" | CONFIRMED. These are the letter's exact numbers, and the v1 error ("Never") is fixed. |
| 7 | "No arthritis in either hand. A 2011 study found no link either." | CONFIRMED (Unger 1998; deWeber 2011, n=215). |
| 8 | "The pop? Gas. Oh, you're bending me again." Badge "CRACK #36,499" | CONFIRMED. "Gas" is fine as long as no line says "harmless" or "safe". The badge is a loop device, not a claim. |

**#3 No sleep**

| Line | v2 text | Verdict / change |
| --- | --- | --- |
| 1 | "24 hours awake, and I'm about as impaired as someone over the drink-drive limit." | CONFIRMED. CDC wording: 24 h awake is "similar to a BAC of 0.10% (above the U.S. drunk driving level of 0.08)". |
| 2 | "I'm your brain. But you never drank. How?" | CONFIRMED. |
| 3 | "The CDC says I'm already like 0.05% blood alcohol." | CONFIRMED (verbatim CDC/NIOSH, 17 h). |
| 4 | "My reactions slow down. Paying attention gets harder." | CONFIRMED (CDC drowsy driving). Hour 20 is a story beat. |
| 5 | "Hour 24: like 0.10%. The US limit: 0.08." | CONFIRMED. The description should say "in most of the US" (Utah's limit is 0.05). |
| 6-7 | "If you woke up at 7 AM, that's just midnight. Not an all-nighter." | CONFIRMED (7 AM + 17 h = midnight). |
| 8 | "So it's midnight. One more video... until you're" | CONFIRMED (no claim). |
| top | "NO ALCOHOL / REQUIRED" | CONFIRMED. |

No WRONG lines remain in v2.

## (b) The hook specialist's flags

1. **"drink-drive limit" (#3): APPROVED.** CDC's own phrase is "above the U.S. drunk driving level". "Drink-drive limit" means the same thing and does not name a number. If a number is said, it must be the US 0.08 (Utah: 0.05).
2. **"tests like" (#3): APPROVED, and it is the most accurate verb.** The equivalence comes from performance tests: Dawson & Reid used a tracking task, and Williamson & Feyer found it on *some* tests (n=39). "Tests like" and "about as impaired as" are both fine. "Is drunk", "is legally drunk" and "your BAC is" are not.
3. **"halfway to the limit": REJECTED, the flag is correct.**
   - The problem: 0.05 is about 62% of 0.08, not half.
   - Safe alternative (CDC's own framing): "0.05%: already the drink-drive limit in some countries". CDC says 0.05% is "the level some countries use for drunk driving violations".
   - Also true: "Utah's limit".
4. **Hook 1A, "half of it is still in your blood, and you never fell asleep": REJECTED as written.**
   - "Half ... is" must be "about half ... can be". The half-life varies (StatPearls: 3-10 h), so FORMAT rule 3 and the voice file apply.
   - "You never fell asleep" reads as an effect of caffeine, and no source supports it: Drake found about 1 h *less* sleep, not none. It would also make the turn line ("people didn't even notice") contradict the hook.
   - "Blood" is fine: blood levels are what the half-life measures.
   - **Merge I can approve:** "Midnight energy drink? By 5 AM, about half of it can still be in your blood. Why?"
   - If the story needs "awake": "...and you're still scrolling. Why?" That works because it is the viewer's choice, not caffeine's effect.

## (c) Visuals and packaging

- **Caffeine gauge, about two thirds at 3 AM with a "HALF / 5 AM" mark: APPROVED.**
  - The arithmetic is right for the average 5 h half-life: 0.5^(3/5) ≈ 0.66.
  - Conditions: print no percentage (already the plan) and keep the hedge in the voice ("about ... can").
  - Optional: write the mark as "~HALF" to match the voice.
  - It slightly overstates early levels, because absorption takes 15-120 min. That is an acceptable simplification for a cartoon.
- **"Midnight Energy Drink: Half Left at 5 AM": NEEDS HEDGE.** A title is read without the voice, so the flat "Half" breaks rule 3. Options:
  - "Midnight Energy Drink: ~Half Left at 5 AM" (41 chars)
  - "Midnight Energy Drink: Still in You at 5 AM" (43)
  - "Midnight Energy Drink: Half Left at 5 AM?" (the question mark softens it; the weakest of the three)
  - The description must carry "for most adults, about half".
- **"Awake 24 Hours: Impaired With 0 Drinks?": APPROVED.** "Impaired" is the CDC's own word.
  - The cover words "OVER THE LIMIT" are acceptable only because the voice says "about as impaired as".
  - Safer cover words: "LIKE 0.10%" or "0 DRINKS. 0.10%".
- **"Knuckle Cracking 50 Years: Arthritis?": APPROVED.** 50 years is the letter's exact figure, and the question is answered in the Short. Conditions:
  - The cover words "ONE HAND ONLY" are fine. He cracked only the left hand on purpose; the right cracked "rarely and spontaneously".
  - The description must say "no link to arthritis found", never "safe" or "harmless".
- **Packaging correction:** packaging_growth.md still calls 36,500 "a story counter, unconfirmed". That is no longer true: it is Unger's own figure (Arthritis & Rheumatism 1998, p. 950). "Cracking Knuckles 36,500 Times: Arthritis?" is now factually fine too.

## (d) Question 8: what the team is still getting wrong

1. **Story vs. fact blur.** The organ's story ("you never slept", "you're wiped") is fine as narrative. Hooks keep turning story beats into body facts. Rule: any line that says what the body *does* needs a source; lines about what *you* did do not.
2. **Teen viewers.** The target audience is 16-30, so part of it is under 18 (and under 21 for driving).
   - **#1 description:** add the FDA line "Medical experts advise against energy drinks for children and teens."
   - **#3:** don't imply 0.08 is the limit for everyone. Under-21 drivers face zero-tolerance limits.
   - Sound plan: this also strengthens the case for an adult, dry voice (made-for-kids risk).
3. **Stale fact notes.** Update the `facts` fields in `02-knuckles/script.json` and the packaging note: 36,500 and the 1971 badge are both CONFIRMED, and Unger's right hand is "almost never", not "never". If someone copies the Ig Nobel citation ("never cracking the right") into a description, the v1 error comes back.
4. **Gauges that look like measurements** (#1's caffeine gauge, #3's "breathalyser" gauge):
   - They must never print a number the voice doesn't say.
   - The #3 gauge must be labelled as a comparison (for example "LIKE 0.05%"), never "BAC".
5. **Sources line on the turn.** Every turn needs its small source line:
   - #1: "J Clin Sleep Med, 2013"
   - #2: "PLOS ONE, 2015" on the MRI line, and "Arthritis & Rheumatism, 1998" on the Unger line
   - #3: "CDC/NIOSH"
6. **Unused, verified fact for a re-hook or loop in #2 (optional):** "A knuckle can't crack again for about 20 minutes" (Kawchuk 2015). It would also make line 8's "bending me again" funnier ("too soon").
