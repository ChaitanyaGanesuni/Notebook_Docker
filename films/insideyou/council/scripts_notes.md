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

---

# v2 (head writer, after `audit.md`)

What changed in all three, per the audit:
- **Stakes in the first sentence.** Line 1 is now action + number + stakes only; "I'm your ___" moves to line 2 with a question that the turn answers. The stakes word lands at about 2-3.5 s instead of 4-7 s.
- **Top text never repeats the voice** (checked word by word against lines 1-2).
- **Shorter:** 89-94 spoken words (v1: 99-110), 8 lines each, about 31-33 s of speech.
- **One repeat cut per Short:** "half" is said once in #1 (v1: 3-4 times), "5 AM" is spoken once (line 7 says "Dawn"; the badge still says 5:00 AM).
- **The loop is grammatical.** Each last line ends mid-sentence, in the present tense, and line 1 finishes it.
- **No "Rewind" in #1 or #2.** #1 now runs forward from midnight; #2 jumps to "Crack number 1" with the badge flash. #3 keeps one "Rewind", because its hook is the hour-24 flash-forward.
- Facts: no new claims. Every line maps to a `facts` entry, and the fact editor's corrections (`facts_research.md`) are applied: see "Fact-editor changes" at the end of this section. No `VERIFY` tags are left: the editor resolved every open question (36,500, 1971, NHTSA, the drowsy-driving source, "didn't notice").

Method: the hook scored is lines 1-2 (the first about 5-6 s, as in v1), with digits as in `text`, using
`python3 .claude/skills/yt-script/hookscore.py`. Words are counted from `spoken` ("A M", "M R I", "C D C" and "U S" count as one word each; "thirty-six" is one word).
Runtime = words / 170 wpm, plus about 0.3 s per cut (7 cuts, about 2.1 s).

## #1 Energy drink at midnight (v2)

### Hook options (lines 1-2)

| # | Hook | Score | Note |
| --- | --- | --- | --- |
| **A (chosen)** | **Midnight energy drink? By 5 AM, about half of it can still be in you. I'm your liver. But what did it cost you?** | **73 STRONG** | spec 74, address 86, stakes 62, curiosity 76, brevity 100; "The Question". The turn pays off "cost": over an hour of sleep, and you didn't notice. |
| B | Midnight energy drink? By 5 AM, half is still in you. I'm your liver. And you never fell asleep. Why? | 69 WORKABLE | "never fell asleep" is false: the study says sleep was cut, not lost. Rejected. |
| C | Midnight energy drink? By 5 AM, half is still in you, and it costs you sleep you never notice. Why? | 69 WORKABLE | Gives the turn away in second 3. |
| D | Midnight energy drink? At 5 AM, half of it's still in you. I'm your liver. Want to know why? | 55 WORKABLE | "Want to know why?" is filler, and there are no stakes. |
| E | Midnight energy drink? By 5 AM, half is still in you. I'm your liver. (audit draft + v1 intro) | 46 WEAK | It closes itself (curiosity 24). |

The editor's hedge ("about ... can") doesn't change the score: 73 before and after. Line 1 alone scores about 42. The question on line 2 carries the hook.
Top text: `THE CAN WINS.` / `YOUR SLEEP LOSES` (yellow box). None of these words are in lines 1-2, and it previews the turn without stating it.

### Words and runtime

89 spoken words, 8 lines (15, 9, 12, 13, 17, 5, 10, 8). At 170 wpm that is **31.4 s**, plus about 2.1 s of cuts, so **about 33.5 s**.
The turn (lines 5-6) is 22 words split over two beats with two stamps (`-1 HOUR` on "cut", `DIDN'T NOTICE` on "notice"). The longest single line is 17 words (about 6 s).

### Loop check (read aloud: line 8, then line 1)

> "Tonight you're wiped. So you reach for another... **midnight energy drink? By 5 AM, about half of it can still be in you.**"

"another" + "midnight energy drink" is one noun phrase. Both sides are present tense. Badge: 12:00 AM on line 8 and on line 1, so there is no visible jump.

### Scene by scene (the liver moves in every scene)

1. **12:00 AM, "Midnight energy drink? By 5 AM, about half of it can still be in you."** Navy night. The liver is already mid-gulp: it snaps the can open, fizz sprays its face, and its eyes go wide. A "YOUR LIVER" tag is pinned to it. On "half", a 50% stamp slams on the can and the liver flinches. Push in.
2. **12:00 AM, "I'm your liver. But what did it cost you?"** The liver wipes the fizz off, waves at camera with the can, then holds up a tiny receipt that unrolls to the floor. It squints at it on "cost". Push.
3. **12:20 AM, "It's in your blood. Your brain stops hearing 'I'm tired.'"** Violet. Green orbs stream past in a vessel. The liver flicks one away, and it hits a small brain icon with "Zzz", which gets a red X. The liver plugs its ears in mock solidarity on "stops hearing". Drift left.
4. **1:00 AM, "You're wide awake. I'm on the night shift, breaking it down."** It pulls on a hard hat, plucks an orb from the vessel with one hand, and crushes it into sparkles at chest height with the other (mouth stays clear, per the audit). The "you" inset (top right): a person in bed, eyes open, phone glow. Whip right.
5. **TURN, "One sleep study: a big dose 6 hours before bed still cut over an hour of sleep."** Hard colour change to grey-blue spotlight. Music hush before "cut". The liver holds a clipboard and reads, then its jaw drops on "cut", as `-1 HOUR` stamps and a bedside clock loses a chunk. Source line at about 60% height: "J Clin Sleep Med, 2013". The props must not show a can or a dose number (the study used a 400 mg pill). Push in.
6. **"And people didn't even notice."** Still in the spotlight. The inset person sleeps peacefully, smiling. The liver looks from them to camera and slowly points at them. `DIDN'T NOTICE` stamps. Pull out.
7. **5:00 AM, "Dawn. Your alarm's in 2 hours. I'm still on it."** Dawn orange-pink, brighter than any scene so far. A phone alarm screen reads "7:00 AM" with snooze. The liver, sweating, still crushing orbs one-handed, taps the phone with the other hand. Tilt up.
8. **12:00 AM, "Tonight you're wiped. So you reach for another..."** Back to navy and scene 1's exact framing. The liver yawns and slumps, then a can slides into its hand from off-frame. Its eyes pop open into scene 1's frame-0 pose, with the can in scene 1's frame-0 position. Dissolve into the replay.

## #2 Cracking your knuckles (v2)

### Hook options (lines 1-2)

| # | Hook | Score | Note |
| --- | --- | --- | --- |
| **A (chosen)** | **36,500 cracks. They swore you'd lose your hands to arthritis. I'm your knuckle. But what's that pop?** | **74 STRONG** | spec 74, address 100, stakes 62, curiosity 76, brevity 100; "The Statistic". Names the myth the payoff answers twice (Unger, 2011). |
| B | 36,500 cracks, and they swore you'd lose your hands. I'm your knuckle. But what is that pop, actually? | 75 STRONG | One point higher, but "actually" is filler, and dropping "arthritis" leaves "lose your hands" vague and scary. |
| C | 36,500 cracks. They swore you'd lose your hands to arthritis. I'm your knuckle. So what is that pop? | 70 WORKABLE | "So" scores lower than "But". |
| D | You cracked me 36,500 times. They said you'd lose your hands to arthritis. I'm your knuckle. So where is it? | 62 WORKABLE | It breaks the loop join ("That makes... you cracked me"), and "where is it" pre-answers. |
| E | 36,500 cracks. Arthritis yet? I'm your knuckle, and nobody told you what that pop really is. | 57 WORKABLE | No stake word; "really" is filler. |

Honest timing: spoken, "thirty-six thousand five hundred" alone takes about 1.8 s, so "lose your hands" lands at about 3.3 s. That is better than v1's 4-7 s, but past 2 s. The editor confirmed the number as Dr Unger's own count, and line 6 now says so out loud ("at least 36,500 times"). So the hook's number pays off: the viewer's story count matches his.
Top text: `THE POP ISN'T` / `WHAT YOU THINK` (kept from v1). None of these words are in line 1, and "pop" only arrives at line 2's end (about 5 s), after the text is gone (`top_until` 2.0).

### Words and runtime

94 spoken words, 8 lines (13, 7, 11, 9, 14, 17, 13, 10). At 170 wpm that is **33.2 s**, plus about 2.1 s of cuts, so **about 35 s**. That's at the top of the 75-95 band, because the editor's corrections each added words.
If the edit needs air, cut "For years," from line 4 (-2).
The turn is line 5 at about 55% in. The spoken "In 2015" is now "Then"; the badge and the source line carry the year.

### Loop check (line 8, then line 1)

> "The pop? Gas. Oh... you're bending me again. That makes... **36,500 cracks. They swore you'd lose your hands to arthritis.**"

"That makes 36,500 cracks" is one sentence. Badge: `CRACK #36,499` on line 8 ticks to `CRACK #36,500` on line 1, and the `pop` cue at t = 0 of line 1 *is* the crack that line 8 sets up.

### Scene by scene (the knuckle moves in every scene)

1. **CRACK #36,500, "36,500 cracks. They swore you'd lose your hands to arthritis."** It opens mid-crack: the finger is bent back, the knuckle's eyes squeeze shut, a white POP burst, a shake. On "arthritis" a red ARTHRITIS stamp lands, and the knuckle pops one eye open and leans away from it. Push in.
2. **"I'm your knuckle. But what's that pop?"** It waves with the fingertip, then cups a "hand" to its ear and shrugs, both bones lifting, as a tiny "?" bubble floats up from the gap. Push.
3. **CRACK #1, "Crack number 1. You bend me, and my joint pulls apart."** The badge flash-whips back. A cutaway shows the two joint surfaces sliding apart like a drawer: the knuckle's face stretches in an "ooh" mouth, and the fluid capsule thins. Drift left.
4. **1971, "Pop. For years, they called it a bubble bursting."** A big bubble bursts with a splash. An old textbook diagram slides in. The knuckle points at it and nods along, mock-serious, adjusting tiny glasses. Whip right.
5. **TURN, 2015, "Then an MRI filmed it. The pop came as a gas pocket was born."** The knuckle slides into a cartoon MRI ring as scan lines sweep. Hush before "born". A tiny bubble appears out of nothing in the gap, the knuckle gasps, hands to cheeks, and cradles it. `BORN` stamps. Source line "PLOS ONE, 2015". Push in.
6. **50 YEARS, "One doctor cracked his left hand at least 36,500 times. His right? Almost never."** Split screen: the left knuckle pops away on a counter that races to 36,500 while calendar pages fly. The right knuckle sits arms folded, bored, and gives one tiny shrug-pop on "Almost" (rarely and by itself, not never). Tilt.
7. **2011, "No arthritis in either hand. A 2011 study found no link either."** Both hands go onto an X-ray lightbox and two green ticks stamp on. A two-bar chart shuffles in, and the knuckle taps both equal bars: same, same. Pull out.
8. **CRACK #36,499, "The pop? Gas. Oh, you're bending me again. That makes..."** The knuckle puffs a tiny gas cloud like a sigh, then its eyes go wide as the finger bends back into line 1's exact pose and framing. The counter shows 36,499. Dissolve into the replay's POP.

## #3 24 hours awake (v2)

### Hook options (lines 1-2)

| # | Hook | Score | Note |
| --- | --- | --- | --- |
| **A (chosen)** | **24 hours awake, and I'm about as impaired as someone over the drink-drive limit. I'm your brain. But you never drank. How?** | **70 WORKABLE** | spec 74, address 66, stakes 62, curiosity 76, brevity 100; "The Question". The stakes are in the first sentence (about 3 s), and it is the only option whose first sentence completes line 8 on replay. |
| B | 24 hours awake? I'm your brain, and I'm about as impaired as someone over the drink-drive limit. But you never had a drink. How? | 73 STRONG | 3 points higher (more "you"), but the stakes slip to about 4.5 s, and "until you're 24 hours awake? I'm your brain" doesn't join line 8 as cleanly. Runner-up. |
| C | 24 hours awake, and I test like I'm over the drink-drive limit. I'm your brain. But you never drank. How? | 70 WORKABLE | "Test like" is accurate (performance tests) but sounds clinical. |
| D | You stayed up 24 hours. I'm your brain, and I'm as impaired as a drunk driver. Why? | 58 WORKABLE | Past tense breaks the loop. No "never". |
| E | 24 hours awake, and I'm as impaired as a drunk driver. I'm your brain. But you never drank. How? | 70 WORKABLE | The pre-editor wording. Rejected by the fact editor ("a drunk driver" has no fixed level). |

Top text: `NO ALCOHOL` / `REQUIRED`. None of these words are in lines 1-2.

### Words and runtime

94 spoken words, 8 lines (16, 8, 16, 10, 15, 13, 8, 8). At 170 wpm that is **33.2 s**, plus about 2.1 s of cuts, so **about 35 s**. The decimals and the editor's longer, safer line 1 cost words.
If the edit needs air, line 7 can become "Just a late night." (-3).
Badge: HOUR 24 → HOUR 24 → HOUR 17 → HOUR 20 → HOUR 24 → 12:00 AM → 12:00 AM → HOUR 17. The turn is line 6 at about 65% in.

### Loop check (line 8, then line 1)

> "So it's midnight. One more video... until you're **24 hours awake, and I'm about as impaired as someone over the drink-drive limit.**"

"until you're 24 hours awake" is one clause, in the present tense. On replay the badge jumps from HOUR 17 to HOUR 24, which the "until" earns.

### Scene by scene (the brain moves in every scene)

1. **HOUR 24, "24 hours awake, and I'm about as impaired as someone over the drink-drive limit."** The brain sits at a toy steering wheel, swaying, its eyes spiralling, while a cartoon traffic cone wobbles past. An `OVER THE LIMIT` stamp lands on "limit". It's a toy and a warning picture: no crash, no dare. Push in.
2. **"I'm your brain. But you never drank. How?"** The brain lets go of the wheel to wave one noodle arm limply. It holds up an empty glass, turns it upside down (nothing), and shrugs on "How?". Push.
3. **HOUR 17, "Rewind. The CDC says I'm already like 0.05% blood alcohol."** Rewind whip into the night bedroom with phone glow. A breathalyser-style meter pops up and its needle swings to 0.05%. The brain leans in, squints, and does a double-take. Drift left.
4. **HOUR 20, "My reactions slow down. Paying attention gets harder."** A ball is tossed in; the brain reaches a beat late and the ball bonks off its head. Then a sign blurs and drifts, and the brain's eyelids drop halfway. Whip right.
5. **HOUR 24, "Hour 24: like 0.10%. The US limit: 0.08."** The meter needle slams past a red "0.08 LIMIT" line to 0.10%, and a big `0.10%` stamps. The brain slumps over the meter with its cheek squished and one eye open. Tilt.
6. **TURN, 12:00 AM, "But hour 17? If you woke up at 7 AM, that's just midnight."** Hush. An alarm clock reads 7:00 AM, and its hands spin fast to 12:00 (clock cue). On "midnight" there's a hit: the brain jolts upright, eyes huge, pointing at the clock. Source line "CDC / NIOSH". Push in.
7. **12:00 AM, "Not an all-nighter. Just a late night."** The brain flips a wall calendar to an ordinary weeknight, shrugs, and counts on its noodle fingers. Pull out.
8. **HOUR 17, "So it's midnight. One more video... until you're"** Back to the bedroom with phone glow. A play button pops and the brain's face lights up blue. Its eyes widen as it leans toward the screen, and the wheel from scene 1 slides into its hands. Dissolve into scene 1's framing.

## Fact-editor changes applied (from `facts_research.md` and the showrunner)

- **#1:** "about half of it **can** still be in you" (half-life varies 3-10 h). Caffeine is "in your blood" at 12:20, but it is never said to peak then. The turn is Drake 2013 with "and people didn't even notice" added. The `facts` record that the study used a 400 mg **pill** and that it's spoken as "a big dose", never "one can". No dose number anywhere.
- **#2:** "Right hand? Never." became "His right? Almost never." (the letter says the right hand cracked "rarely and spontaneously"). The duration is "50 years" (the paper). "At least 36,500 times" is now said as Unger's own count. The turn is the MRI's finding ("Then an MRI filmed it. The pop came as a gas pocket was born."), not settled fact. "My joint pulls apart" replaces "my bones". "So it's just gas" became "The pop? Gas." so nothing implies it's harmless.
- **#3:** "as impaired as a drunk driver" became "about as impaired as someone over the drink-drive limit". The loop spiral is a warning picture, not a challenge. There's no "don't drive" line; the description may carry "Drowsy driving is a real risk: see CDC."
- **All three:** no dose numbers and no "it's safe". The hook scores held: 73 / 74 / 70.
- **Engine fix (showrunner):** in all three files, `score.pulse` is now a list (`[{...}]`), because `make_bed` loops over it. The sound designer's proposed score and cues (`sound_plan.md`, section 3) are not adopted yet; the debate round decides.

---

# v3 (frozen)

Applies `decisions.md` D1, D2, D3, D7 (line 8 `move: out`, `punch: 0`), D8 (one hit per moment, no spoken "Rewind", the sting on frame 0) and D9 (titles, #3 top text), plus addendum A1-A3.
Facts are worded exactly as the fact editor approved them (`facts_research.md`, `debate_facts.md`), and each `facts` list records the v3 wording.

**Counting rules:**
- **Words** = every whitespace token in `spoken`, so "A M" is 2 tokens and "thirty-six" is 1.
- **Characters** = the `spoken` lines joined by newlines (what the TTS bills).
- **Runtime** = words / 170 wpm + 0.3 s x 7 cuts.

**Check:** `/tmp/claude-0/s/363911642875/scratchpad/check.py` confirms four things, and it passes on all three files:
- every `hit`, cue `word` and `hush` word prefix-matches a caption word in its own line;
- no cue shares the hush word (the hush already fires the engine's drum);
- `pulse` is a list;
- it prints the counts. Run it again after any edit:
  `python3 <scratchpad>/check.py films/insideyou/*/script.json`

**Sting:** `tick` + `heartbeat` (lub-dub) at about 0.35-0.45 s in #1 and #2, after the opening can or crack `pop` at 0.0. In #3 it plays at 0.0 and 0.12 s.
The engine has no can-fizz sound, so `pop` stands in for it. The sound designer can swap in a fizz.

| Short | Title | Top text | Hook (lines 1-2) score | Words | Characters | Runtime |
| --- | --- | --- | --- | --- | --- | --- |
| #1 Energy drink at midnight | Midnight Energy Drink: Half Left at 5 AM? | `CAN: 1` / `SLEEP: 0` | 72 | 92 | 468 | about 34.6 s |
| #2 Cracking your knuckles | Knuckle Cracking 50 Years: Arthritis? | `THE POP?` / `AN MRI CAUGHT IT` | 74 | 91 | 502 | about 34.2 s |
| #3 24 hours awake | Awake 24 Hours: Impaired With 0 Drinks? | `0 DRINKS` / `LIKE 0.10%` | 70 | 91 | 509 | about 34.2 s |

## #1 Energy drink at midnight: full spoken text (v3)

1. [12:00 AM] Midnight energy drink? By five A M, about half of it can still be in your blood.
2. [12:00 AM] I'm your liver. But what did it cost you?
3. [12:20 AM] Twelve twenty. It blocks the signal that says, I'm tired.
4. [1:00 AM] One A M. Wide awake. I'm on the night shift, breaking it down.
5. [(no badge)] One sleep study: a big dose six hours before bed still cut over an hour of sleep.
6. [(no badge)] And people didn't even notice.
7. [5:00 AM] Five A M. Alarm in two hours. I'm still on it.
8. [12:00 AM] Tonight you're wiped. Didn't notice? So you reach for another...

## #2 Cracking your knuckles: full spoken text (v3)

1. [CRACK #36,500] Crack your knuckles twice a day for fifty years: that's thirty-six thousand five hundred cracks.
2. [CRACK #36,500] They swore you'd lose your hands to arthritis. I'm your knuckle. But what's that pop?
3. [CRACK #1] Crack number one. My joint pulls apart.
4. [1971] Pop! They called it a bubble bursting.
5. [2015] Then an M R I filmed it. The pop came as a gas pocket was born.
6. [50 YEARS] One doctor did exactly that. Left hand only. His right? Almost never.
7. [2011] No arthritis in either hand. A twenty eleven study: no link.
8. [CRACK #2] The pop? Gas. Bending me again? Picture this:

## #3 24 hours awake: full spoken text (v3)

1. [HOUR 24] Twenty four hours awake, and I'm about as impaired as someone over the drink-driving limit.
2. [HOUR 24] I'm your brain. But you never drank. How?
3. [HOUR 17] Hour seventeen. The C D C says I already test like some countries' legal limit.
4. [HOUR 20] Hour twenty. My reactions slow down. Paying attention gets harder.
5. [HOUR 24] Hour twenty four: like zero point one percent. Over the U S legal limit.
6. [12:00 AM] But hour seventeen? Wake up at seven A M, and that's just midnight.
7. [12:00 AM] Not an all nighter. Just a late night.
8. [HOUR 17] So it's midnight. One more video... until you're

## Loop checks (read aloud: last line, then line 1)

- **#1:** "Tonight you're wiped. Didn't notice? So you reach for another... midnight energy drink? By 5 AM, about half of it can still be in your blood." The tag "So you reach for another..." is 5 words, about 1.7 s.
- **#2:** "The pop? Gas. Bending me again? Picture this: crack your knuckles twice a day for 50 years: that's 36,500 cracks." Line 1 is now a hypothetical (A1), so the tag invites it in; it never says the viewer reached 36,500.
- **#3:** "So it's midnight. One more video... until you're 24 hours awake, and I'm about as impaired as someone over the drink-driving limit." It is a picture of a spiral, not a dare.

## What changed from v2 (for the visual director and the sound designer)

- **#1:**
  - Line 1 now ends on "blood", and the top text is `CAN: 1` / `SLEEP: 0`.
  - Line 3 is "12:20. It blocks the signal that says 'I'm tired.'" (D7's "blocks the signal"). "It's in your blood" moved to line 1.
  - Line 4 is "Wide awake" and line 7 is "5 AM. Alarm in 2 hours."
  - Line 8 is D2's line.
  - The turn's only hit is the hush drum on "cut". The boom is removed.
- **#2, restructured per A1:**
  - Line 1 is the arithmetic hypothetical. Line 2 carries the myth plus "I'm your knuckle" (the hook still scores 74, so it stays per D3).
  - Line 3 is "Crack number 1. My joint pulls apart."
  - The MRI line 5 is now the pop's answer, with a stamp on "born" and no hush.
  - **The turn is line 6**, "One doctor did exactly that. Left hand only. His right? Almost never.", with the hush drum on "never".
  - The line 8 badge is `CRACK #2`. Top text is `THE POP?` / `AN MRI CAUGHT IT` (A3).
  - 36,500 is spoken once.
- **#3:**
  - The voice says only one decimal (0.10%). Line 3 is "Hour 17. The CDC says I already test like some countries' legal limit."
  - Line 5 is "Over the US legal limit." Line 1 says "drink-driving limit".
  - No spoken "Rewind". Top text is `0 DRINKS` / `LIKE 0.10%`.
  - **No line describes driving.** Scene 1 is no longer the steering wheel: per A2, use the gauge labelled "LIKE 0.10%" next to a pint glass with a big "0", with the brain swaying beside it.
  - Scene 2's "empty glass" stays.
- **All three:** line 8 has `move: out` and `punch: 0`. There's one hit per moment: the hush word carries no other cue, and no impact is stacked under the opening pop.

Hook timing, honestly:
- #1's stake ("about half") lands at about 2.3 s.
- #3's "impaired" lands at about 2.5 s, and "drink-driving limit" at about 4.5 s.
- #2's number comes at the end of a 15-token line (about 5 s), and "lose your hands" at about 6 s. That is A1's price for not misattributing the count.
- If #2 swipes early, the first fix is to reorder line 1 so the stakes come first: "They swore it would cost you your hands. Crack your knuckles twice a day for 50 years: that's 36,500 cracks." That breaks the loop join, so it should be an A/B variant, not v3.

FROZEN. No further script changes without a showrunner decision.
