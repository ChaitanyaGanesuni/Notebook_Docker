# Scriptwriter notes: Shorts #2 and #3 (plus a critique of #1)

Hooks were scored with `python3 .claude/skills/yt-script/hookscore.py`. The "hook" scored is the
first two spoken lines (what the viewer hears in about the first 4 seconds), as in `research/ideas.md`.
Word counts are the spoken words (numbers written out, "MRI", "CDC", "US", "AM" counted as one word).
Runtime is at 170 wpm, plus about 0.3 s per cut for pauses and transitions.

---

## #2 Cracking your knuckles (`02-knuckles/script.json`)

### Hook options

| # | Hook (lines 1-2) | Score | Weakest |
| --- | --- | --- | --- |
| A | You cracked your knuckles 36,500 times. I'm your knuckle, and you never once broke anything. But what was that pop? | 79 STRONG | specificity 68 |
| **B (chosen)** | **You cracked your knuckles 36,500 times. I'm your knuckle. They said you'd lose your hands to arthritis. But what is that pop?** | **74 STRONG** | stakes 62 |
| C | You crack your knuckles 20 times a day. They said you'd lose your hands to arthritis. I'm your knuckle. Here is what actually happens. | 70 WORKABLE | curiosity 58, "Unclassified" (a summary, not a hook) |
| D | You cracked your knuckles at 9 am. I'm your knuckle. For 50 years they told you it causes arthritis. But why did nobody check? | 65 WORKABLE | stakes 36 |
| E | You cracked your knuckles 36,500 times. I'm your knuckle. They said you'd get arthritis. So where is it? | 56 WORKABLE | stakes 36, curiosity 42 |

Winning panel (B): specificity 74, address 100, stakes 62, curiosity 76, brevity 100, verdict 74, formula "The Statistic".

**Why B over A (79):** A scores higher only because "never" and "broke" are stake words, but the
script never pays off "broke anything", and "nothing breaks" is close to a "harmless" claim we
can't source. B names the myth (arthritis) that the turn actually answers twice (Unger, then the
2011 study), so the hook's promise is kept. "Lose your hands" is the myth's voice ("they said"),
not ours. C fails the rule that the first words are what you did plus a number (it starts with a
habit and ends in a summary). D's "9 am" is a dead time stamp: nothing in the story depends on it.

### Words and runtime

99 spoken words, 8 lines (12, 13, 12, 10, 15, 14, 13, 10). About 35 s of speech + about 2 s of cuts =
**about 36-37 s**. Inside the 25-40 s template, near the top of it.

### Counter structure

Badge (top right): `CRACK #36,500` → `CRACK #36,500` → `CRACK #1` → `1971` → `2015` → `50+ YEARS` →
`2011` → `CRACK #36,500`. Line 8 sets up the crack that line 1 *is* (line 1 opens on a `pop` cue at
t = 0), so the replay lands on the sound.

### Scene by scene (what the knuckle DOES)

The character: one finger joint, two rounded bone "cheeks" with a soft glowing capsule between
them (the joint fluid), big eyes on the upper bone, small mouth. Always on a hand, lower third clear for captions.

1. **"You cracked your knuckles 36,500 times. I'm your knuckle."** Open mid-crack: the finger is
   bent back, the knuckle's eyes squeezed shut, a white "POP" burst, a shake. On "knuckle" it pops
   one eye open and glares at camera. Push in.
2. **"They said you'd lose your hands to arthritis. But what is that pop?"** A cartoon
   grandma-finger wags a "no" from the side (the "they said"), the word ARTHRITIS stamps in
   red over the hand, and the knuckle rolls its eyes and leans away from it. On "pop" it shrugs,
   both bones lifting. Push.
3. **"Rewind. Crack number 1. You bend me, and my bones pull apart."** VHS-rewind whip left. Cutaway
   view: the two bones slowly slide apart like a drawer, the knuckle's face stretched, "ooh"
   mouth, the capsule between them thinning. Camera drifts left.
4. **"Pop. For years, people said that was a bubble bursting."** A big bubble in the capsule bursts
   with a splash, an old-fashioned "1971" textbook diagram slides in behind it; the knuckle points
   at the diagram and nods along, mock-serious. Whip right.
5. **THE TURN. "In 2015, scientists filmed it in an MRI. It's not bursting. It's being born."** The
   knuckle slides into a doughnut MRI scanner (a cartoon ring with scan lines sweeping). Music
   hush before "born", then a hit: a tiny bubble appears out of nothing in the gap, grows, and the
   knuckle gasps, hands to cheeks, as it cradles the bubble. Stamp "BORN". Source line: "PLOS ONE, 2015".
6. **"One doctor cracked only his left hand for over 50 years. Right hand? Never."** Split screen: a
   left hand with a busy knuckle popping on a ticking counter, a right hand with its knuckle
   sitting arms-folded, bored, untouched. Calendar pages fly past ("50+ YEARS"). On "Never" the
   right knuckle shakes its head. Tilt.
7. **"No arthritis in either hand. A 2011 study found no link either."** Both hands under an X-ray
   lightbox; two green ticks stamp on. Then a bar chart of the 2011 study shuffles in, two equal
   bars, and the knuckle taps them with a fingertip: same, same. Pull out.
8. **"So it's just gas. And look... you're bending me again..."** The knuckle shrugs, puffs a tiny
   gas cloud like a sigh, then its eyes go wide as the finger starts bending back again into the
   exact pose and framing of line 1. Dissolve, push in, so the cut to the replay is invisible.

### Risks I see (for the Fact Researcher and the Auditor)

- **36,500.** I use it as "your" count (about 10 a day for 10 years, a story number). I believe it is
  also Unger's own estimate for his left hand (twice a day for 50 years), but that is not in
  `ideas.md`, so it is flagged in `facts`, not claimed on screen.
- **Unger's duration.** Script says "for over 50 years", safe for both the 50 and the 60+ versions.
- **"1971" badge** (the bursting theory, Unsworth et al.) is not in `ideas.md`. Fallback written in `facts`: `CRACK #1`, no flash.
- **Forming vs bursting** is not fully settled (a 2018 model argued for partial collapse). The
  script ties the claim to "scientists filmed it in an MRI" and never says "case closed".
- **Not "harmless".** The script only says "no arthritis" and "no link". A 1990 study reported
  swelling and lower grip strength, so "harmless" stays out of the title, description and comments too.

---

## #3 24 hours awake (`03-no-sleep/script.json`)

### Hook options

| # | Hook (lines 1-2) | Score | Weakest |
| --- | --- | --- | --- |
| A | Hour 16. You're still awake. I'm your brain, and by hour 24 I'm as slow as a drunk driver. But you never drank. How? | 77 STRONG | stakes 62 |
| **B (chosen)** | **You've been awake 17 hours. I'm your brain. By hour 24, I'm as impaired as a drunk driver. But you never had a drink. How?** | **76 STRONG** | stakes 62 |
| C | You pulled an all-nighter. Hour 24. I'm your brain, and I'm over the drink-drive limit. But you never had a drink. Why? | 74 STRONG | stakes 62 |
| D | You stayed up 24 hours. I'm your brain. You haven't had a drink, but I'm driving like you had 4. Why? | 63 WORKABLE | stakes 36 |
| E | You stayed awake 24 hours. I'm your brain, and I now drive like I'm over the drink-drive limit. But you never had a drink. (the `ideas.md` hook) | 60 WORKABLE | curiosity 41 |

Winning panel (B): specificity 96, address 100, stakes 62, curiosity 76, brevity 93, verdict 76, formula "The Question".
The same two lines *without* the closing "How?" score 64 (curiosity 41), so "How?" stays in the spoken line.

**Why B over A (77):** A opens on "Hour 16", not on what you did, which breaks FORMAT rule 1, and
"as slow as" is a weaker word than the CDC's "impaired". B is one point lower but opens on
the action ("You've been awake") plus a number. It also starts at **17** on purpose: that is the
CDC's 0.05% point, and it lets the turn land ("if you woke at 7 AM, hour 17 is just midnight") and
the loop close at midnight → "You've been awake 17 hours". C says "I'm over the limit" as if
literal, which is an overclaim. D's "like you had 4" is a made-up drink count, so it's cut.

### Words and runtime

104 spoken words, 8 lines (8, 18, 16, 10, 19, 13, 8, 12). About 37 s of speech + about 2 s of cuts =
**about 38-39 s**. That's at the top of the template; the decimals ("zero point zero five percent")
cost words. If the edit needs air, cut line 7 to "Just a late night." (-3 words).

### Clock structure

Badge: `HOUR 17` → `HOUR 24` (flash-forward, like #1's 5 AM) → `HOUR 17` → `HOUR 20` → `HOUR 24` →
`12:00 AM` → `12:00 AM` → `HOUR 17`. Turn at line 6 (about 65% in).

### Scene by scene (what the brain DOES)

The character: a pink brain with big droopy eyes, a small mouth, two noodle arms. Its eyelids get heavier on every hour cut.

1. **"You've been awake 17 hours. I'm your brain."** Night bedroom, phone glow. The brain sits on a
   pillow, eyes red and wide, bobbing as it fights a yawn. On "brain" it waves one limp arm. Push in.
2. **"By hour 24, I'm as impaired as a drunk driver. But you never had a drink. How?"** Flash-forward:
   the brain at a toy steering wheel, swaying, the eyes spiralling, a cartoon traffic cone wobbling
   past. The word DRUNK stamps. On "never had a drink" it holds up an empty glass, turns it
   upside down: nothing. On "How?" it shrugs. Push.
3. **"Rewind. Hour 17. The CDC says I'm already like 0.05% blood alcohol."** Rewind whip. A
   breathalyser-style meter pops up beside the brain; the needle swings to 0.05%; the brain
   squints at it, leans in, double-takes. Drift left.
4. **"Hour 20. My reactions slow down. Paying attention gets harder."** A ball is tossed to the
   brain; it reaches a beat too late and it bonks off its head. Then it tries to read a sign that
   blurs and drifts; its eyelids drop halfway. Whip right.
5. **"Hour 24. Now I'm like 0.10%. Over the US limit of 0.08."** The meter needle slams past a red
   "0.08 LIMIT" line to 0.10%. A big "0.10%" number stamp. The brain slumps over the meter, cheek
   squished, one eye open. Tilt.
6. **THE TURN. "And hour 17? If you woke up at 7 AM, that's just midnight."** Hush. An alarm clock
   reads 7:00 AM, its hands spin fast to 12:00 AM (clock ticking cue), then the hit on "midnight".
   The brain jolts upright, eyes huge, pointing at the clock. Source line: "CDC / NIOSH". Push in.
7. **"Not an all-nighter. Just a late night."** The brain flips through a wall calendar showing an
   ordinary weeknight, shrugs, and counts on its noodle fingers. Pull out.
8. **"So it's midnight... and you just hit play on one more video..."** Back to the opening
   bedroom framing. A phone screen lights the brain's face blue, a play button pops, and its eyes
   widen as it settles back into the pillow, the exact pose of line 1. Dissolve, so the replay
   starts on "You've been awake 17 hours".

### Risks I see

- **"As impaired as a drunk driver"** (line 2) is shorthand for "impairment like a BAC over the
  limit". Line 5 gives the exact CDC numbers. Fallback line in `facts` if the Auditor rejects it.
- **US limit 0.08** is true for drivers 21+ in 49 states + DC. Utah is 0.05. The description should say "in most of the US".
- **Hour 20's "reactions slow, attention gets harder"** follows the CDC drowsy-driving page (URL to be
  confirmed by the Researcher), placed at hour 20 as a story beat, not a measured threshold.
- No advice: the brain never says "go to sleep" or "don't drive". A driving scene is used as a
  picture of impairment only; the Visual Director should keep it a toy wheel, not a real crash.

---

## Critique of #1 (Energy drink at midnight), notes only; 01's files not edited

What works: the opening is the action plus a time, the "Rewind" structure is clear, every line
starts on a clock stamp, and the loop ("at midnight, you'll reach for another can" → "You drank
an energy drink at midnight") is the strongest of the three.

What doesn't:

1. **The spoken hook scores 50 (WEAK)**: "You drank an energy drink at midnight. I'm your liver. At 5
   AM, about half of it is still in you." is a statement that closes itself (curiosity 24). The
   `ideas.md` version had a question at the end and scored 69. The script dropped it.
2. **The top text repeats the voice.** `["ENERGY DRINK", "AT MIDNIGHT"]` is the same words the
   narrator says at the same moment, against FORMAT rule 1 ("different words from the voice").
3. **Line 4 is a dead beat.** "1 AM. You're wide awake. I'm the one doing the work." has no number
   and no new information; it's the line where people swipe.
4. Smaller: "half" is said four times (lines 2, 5, 7 and the hook), which blunts it, and "the
   I'm-tired signal" reads badly as a 3-word caption ("I'M TIRED SIGNAL"). The turn (line 6) is
   about a dose 6 hours before bed but never says "you took yours at midnight", so the viewer has
   to work out why it matters.

Up to 3 concrete rewrites:

| Line | Now | Rewrite | Why |
| --- | --- | --- | --- |
| 2 | "At 5 AM, about half of it is still in you." | "At 5 AM, about half is still in you. You never fell asleep. Why?" | The hook goes from 50 to **71** (stakes 62). "You never fell asleep" is the story's "you", not a claim about everyone; the study is still quoted with "in one sleep study". |
| 1 (top text) | `["ENERGY DRINK", "AT MIDNIGHT"]` | `["5 AM.", "STILL IN YOU"]` | Different words from the voice (rule 1), and it plants the 5 AM payoff from frame 1. |
| 6 | "And in one sleep study, a big dose 6 hours before bed still cut sleep by over an hour." | "In one sleep study, a big dose 6 hours before bed still cut over an hour of sleep. You had yours at midnight." | It ties the turn back to the viewer, which makes it land. (+5 words; to pay for it, line 4 can drop to "1 AM. Wide awake. I'm on the night shift." without losing anything.) |
