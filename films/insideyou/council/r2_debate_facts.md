# Round 2 debate: fact & standards editor

Read before this file: r2_debate_questions.md, r2_script_A.json, r2_script_B.json and r2_writer.md. The evidence is in `facts_research.md` and `debate_facts.md`.

## Rulings on the changed lines

| Line | Text | Ruling |
| --- | --- | --- |
| A1 = B1 | "By 5 AM, about half can still be in your blood." | **CONFIRMED.** Dropping "of it" keeps the claim and the hedge (about 5 h average half-life, 3-10 h range). |
| Top | `CAN: 1` / `SLEEP: ?` | **APPROVED.** "?" is right: you sleep less, not zero (Drake). `SLEEP: 0` would have been wrong. Condition: never put a "-1 HOUR" stamp next to the can. The 1 h came from a 400 mg pill, not one can. |
| A2 | "And your sleep pays for this." | **APPROVED as the organ's attitude.** Caffeine near bedtime cutting sleep is documented (Drake 2013: 0, 3 and 6 h before bed all cut sleep). The line gives no number and no amount. "Can pay" is optional, not required. |
| B2 | "Nobody asked me. Or your sleep." | APPROVED (no claim). |
| A3 = B3 | "'I'm tired'? Blocked. Left on read." | **APPROVED.** Caffeine blocks the adenosine (sleep-pressure) signal. Strictly, a blocked receptor never "reads" the message, but this is a joke, not a mechanism claim. |
| A4 / B4 / B5 | "You're scrolling." / "Group chat?" / "One more video? Still at it." | APPROVED. These are your actions, not body facts, and they fix v3's "wide awake". |
| A5 = B6 | "Over an hour of sleep, cut by a big dose even 6 hours before bed. One sleep study." | **The facts are CONFIRMED, but the order needs a fix (see Q1).** |
| A6 / B7 | "(And) people didn't even notice." | CONFIRMED (the sleep diaries missed the loss). |
| A7 | "5 AM. You're asleep. Alarm in 2 hours. Still on it." | **APPROVED.** This is the fix I asked for: you DID sleep, just less. "Still on it" means the liver is still clearing caffeine, which is true at 5 h. |
| B8 | "5 AM. Finally asleep? I'm halfway-ish. Alarm at 7." | **APPROVED.** "-ish" works as the "about" hedge, and it matches line 1 and the ~HALF gauge. "I'm about halfway" is equally fine. Captions must spell it "halfway-ish", not "halfway". |
| A8 | "Tonight? You're wiped. No idea why. So you reach for another..." | **APPROVED.** "No idea why" fits Drake (people didn't notice the sleep loss). Being tired after short sleep is story-level common knowledge. There is no dose and no instruction. |
| Title | "Midnight Energy Drink: Still in You at 5 AM" | **APPROVED.** It is the hedged option from debate_facts.md. |

No line in A or B is WRONG.

## Q1: Script A or B, and A's line 5

- **On facts, A and B are equal.** Both carry the same five sourced claims with the same hedges. B adds no new body claim (3 AM and group chat are your actions). B says "half" twice (lines 1 and 8), but both are hedged. My vote is neutral; pick on retention and length.
- **Line 5 is not natural English as written.** "Over an hour of sleep, cut by a big dose even 6 hours before bed" is a passive fragment. Its first six words are heard as being about the viewer's own can. "One sleep study" is tacked on at the end, so the attribution arrives after the claim has landed. That is the risk must-not rule 11 exists for.
- **Exact change (the stake stays first, and the attribution is attached):** "Over an hour of sleep, gone. In one sleep study, from a big dose 6 hours before bed."
  - It has 17 words, versus 16 now.
  - "Gone" is the stake, and the study framing comes within the next 2 words.
  - The writer's own fallback is also acceptable: "One sleep study: over an hour of sleep, cut by a big dose, even 6 hours before bed."
- **Rebuttal to "the tag at the end is fine because 'by a big dose' follows at once":** "a big dose" does not say it is someone else's experiment. Without the study framing in the same breath, the line reads as "your can cuts an hour". The can on screen makes that worse.

## Q4: what this plan still gets wrong (facts and standards)

1. **Whisper word times drive the captions.** The captions must come from the script text, with Whisper used only for timing. If the ASR hears "half can still" as "half can't still", or drops "about", the burned caption loses the hedge. Check the captions on lines 1, 5 and B8 by eye before export.
2. **Stamp juxtaposition.** The new line-6 set and the stamp impact must not put "-1 HOUR" next to the can or next to "CAN: 1". Show the study as a pill or a "STUDY" card.
3. **Source line on the turn.** "J Clin Sleep Med, 2013" in small text on line 5/6. It is in FORMAT rule 7 but in neither r2 script's cue list.
4. **Description.** It must include:
   - "for most adults, about half"
   - Drake 2013 as "400 mg in a pill, 12 healthy sleepers"
   - the FDA line "Medical experts advise against energy drinks for children and teens"
   - the "not medical advice" line

   The audience is 16-30, so part of it is under 18.
5. **Voice and made-for-kids.** A tuned Puck should be checked against the sound designer's test (a): "would this be the voice of a cartoon for under-13s?". A youthful cartoon voice plus cartoon organs is the top made-for-kids risk factor in YouTube's own list. Set the audience to "No, it's not made for kids".
6. **Fact notes in the scripts.** Copy the final line-5 wording and its source into A's `facts` field, so a later edit can't drop "one sleep study".
