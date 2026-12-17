# Hooks & retention: the first 3 seconds, the turn, the loop

Role: hook & retention specialist. Read before this: `FORMAT.md`, `council/audit.md`, `research/ideas.md`,
`council/scripts_notes.md`, the three `script.json` files, `.claude/skills/yt-script/SKILL.md` + `hooks.json`.
I edit no script; everything below is a proposal for the head writer.

**Method (public listings only, 2026-12-15, no credits spent).** 25 YouTube searches with the Shorts
filter (3,310 results, 1,347 English and 60 s or under), plus 19 human-body / health-explainer
channels' `/shorts` tabs. I pulled per-video metadata (views, duration, frame size, date) for 514 Shorts
and set each candidate against **the median of that channel's other Shorts in my sample** (7-39
of them, usually its most recent 15). I cross-checked with `.claude/skills/yt-viral/swipe.py`
(Shorts less than 30 days old dropped).

**Two caveats I can't remove:**
1. Medians come from a channel's *recent* Shorts. A channel that now posts weak Shorts (Mayo Clinic,
   Dr. Tyler Panzner) gets an inflated multiple. Read anything over 100x as "a huge outlier", not as an exact number.
2. **Auto-captions were mostly blocked.** After about 500 metadata calls, YouTube answered most caption requests
   with "Sign in to confirm you're not a bot" or HTTP 429. I didn't get around it: no cookies, no other player
   clients. I retried politely for about 20 minutes and got **4 of the 14 I asked for** (#1 Celsius, #6 Health Manager,
   #15 Luke Davidson, #17 Low Poly). For the rest, the "first words" column shows **the caption burned into
   each Short's cover frame** (`i.ytimg.com/.../oardefault.jpg`, a public image). That is a frame the creator chose,
   usually from the first seconds, but it is not proof of frame 1, and their endings are marked *(inferred)*.
   The retry script is `/tmp/claude-0/s/363911642875/scratchpad/subs.sh`. Run it again later to fill in the gaps.

---

## 1. The Shorts found (all vertical and 60 s or under unless noted)

Sorted by multiple. "Med" = median of that channel's other Shorts in the sample (n in brackets).

| # | Title | Channel (subs) | Views | Multiple (med, n) | Dur | Cover-frame text / first visible words | Opening type | Ending / loop type |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Hidden Dangers Of The Celsius Energy Drink | Dr. Tyler Panzner (47k) | 2.87M | ~2,200x (1.2k, 9) | 60 s | **0-3 s:** "Has anyone ever tested the Celsius energy drink for methamphetamines?" (cover: "THREE INGREDIENTS") | Provocative question + a personal time stake ("I drank one 5 hours ago"). Name and credentials only at 10.8 s. | **Share CTA:** "…trapping the adrenaline so it has nowhere to go. Send this to your friend and follow me for…" (cut mid-sentence at 60 s) |
| 2 | What Happens During Sleep Paralysis? | Dan Ondrey | 10.1M | ~1,600x (6.4k, 11) | 28 s | Split screen: person in bed above, presenter pointing below | Question + b-roll | Answer, hard cut *(inferred)* |
| 3 | Mayo Clinic Minute: hand surgeon on knuckle cracking | Mayo Clinic | 656k | ~1,270x (518, 11) | 60 s | Close-up of fingers being cracked. No text. | Act on screen first | Doctor's verdict *(inferred)* |
| 4 | Don't Pop That Blood Blister | The Daily Derm | 51.5M | ~850x (61k, 10) | 42 s | Macro blister + needle, blue box **"Don't pop it!"**, caption "you might" | Command / warning | Answer + "do this instead" *(inferred)* |
| 5 | What Happens If We Don't Sleep? | Sleep Is The Foundation (82k) | 155k | ~300-420x (0.4-0.5k, 12) | 35 s | Talking head, caption "bounce" | Question | — |
| 6 | What Really Happens When You Throw Up? | Health Manager | 9.56M | ~137-151x (63-70k, 11) | 32 s | **0-3 s:** about 2 s of action and music, then "This smoke is delicious. Got to let the brothers in the gut have a taste…" (cover: googly-eyed stomach, "OPEN") | Inside view: **two organs arguing** ("Open the door?" "What door?") | **Reveal by zooming out** to the human world: "Doctor, why is the baby spitting up milk…? It might be congenital pyloric stenosis." |
| 7 | Your brain eats itself when you don't sleep well | Hashem Al-Ghaili (1.2M) | 172k | ~86-92x (1.9-2k, 8) | 46 s | Talking head, label "The microglial cells" | Shock claim as fact | — |
| 8 | What Happens If You Don't Sleep for 11 Days? | Insight Fusion (576k) | 2.15M | ~72-76x (28-30k, 11) | 38 s | AI face, aged and bloodshot, caption **"year later"** in yellow | Extreme hypothetical, result shown first | Time-jump story *(inferred)* |
| 9 | Your body after 1 all-nighter | Sleep Doctor (587k) | 227k | ~69-77x (3k, 8) | 39 s | Face mid-yawn/grimace, caption "end of the" | Relatable act + timeline | — |
| 10 | MRI movie peers inside cracking knuckles | New Scientist (668k) | 548k | ~57-71x (7.7-9.5k, 13) | 22 s | MRI footage (2015, 4:3, not native Shorts) | The evidence itself | Footage loops naturally |
| 11 | The Effects of Sugar | Gohar Khan (8.06M) | 39.6M | ~12-24x (1.6-3.4M, 7) | 31 s | Apple vs donut held up, caption **"THAN THIS DONUT"** | **Prop comparison** | Twist line *(inferred)* |
| 12 | Doctor Reacts: caffeine pills | Doctor Myro (1.98M) | 2.45M | ~14x (166-174k, 11) | 31 s | Pill bottle held to lens, white box **"DO NOT TAKE THESE!!"**, doctor inset | Warning + prop + reaction | — |
| 13 | The Effects of Caffeine Explained! | Institute of Human Anatomy (8.97M) | 698k | ~12-13x (53-57k, 39) | 54 s | Whiteboard; top **"How Caffeine"**, bottom **"Works in your Body?"**, caption "as a key" | Question title on screen | Explainer ending |
| 14 | How energy drinks would talk | Kevin Crow | 446k | ~12.5x (36k, 11) | 10 s | — | Skit (an object talks) | 10 s skit: loops by design |
| 15 | What Happens When You Don't Get Enough Sleep | Luke Davidson Facts | 622k | ~12x (51-53k, 9) | 41 s | **0-3 s:** "This is what happens when you don't get enough sleep. In 1965,…" (split screen: gameplay above) | Title said as line 1, then a **named case with numbers** (Randy Gardner, 17, 264 hours) | **Stakes statistic:** "…less than 6 hours per night on average, your risk of having a stroke increases 4.5 times." |
| 16 | Sleep deprivation can lead to a 300-400% increase... | Bryan Johnson | 3.52M | ~12x (298k, 9) | 35 s | — | Statistic | — |
| 17 | Why You Get Sleep Paralysis/Sleepwalk | Low Poly Shorts | 18.2M | ~5-11x (1.6-3.9M, 11) | 39 s | **0-3 s:** "When you're asleep, your brain physically locks out your muscles so you…" (3D brain character) | Inside view: **the mechanism from word 1**, said with "you" | **A vivid last image, hard cut:** "…forced to stare at whatever your mind is dreaming directly into your bedroom in real life." |
| 18 | WTF is brain freeze?? | Smart Nonsense | 3.85M | ~10x (369k, 7) | 57 s | Cartoon brain cross-section, karaoke caption bar | Question to the viewer | — |
| 19 | The Effects of Sleep Deprivation | Thomas Mulligan (2.22M) | 1.31M | ~8-9x (145-163k, 9) | 57 s | — | Hypothetical timeline | — |
| 20 | What If You Stopped Sleeping | Facts' Mine | 19.7M | ~8x (2.5M, 7) | 52 s | Grimacing face, no text | Extreme hypothetical | Time-jump story *(inferred)* |
| 21 | Half Your Cells Are Not Human | Cleo Abram (9.29M) | 7.06M | ~7x (0.97-1.07M, 11) | 40 s | Talking head, caption "THAT SUPPORT YOUR BACTERIA AND" | **Myth flip / identity claim** | Wonder line |
| 22 | Why You Should NEVER Wake Someone Who Is Sleep Walking | Vin Explains (324k) | 863k | ~6-7x (121-151k, 7) | 37 s | — | Command / warning | — |
| 23 | One Night of Bad Sleep Does This to Your Body | Dr. Eric Berg (15.1M) | 387k | ~5x (72-76k, 13) | 27 s | — | One act, then the body | — |
| **Controls: same niche, did *not* beat their channel** | | | | | | | | |
| 24 | The Effects of Caffeine | Gohar Khan | 4.01M | 1.2-2.5x | 28 s | — | Same formula as #11, but no visual surprise | |
| 25 | What if you Stop Sleeping? | Dhruv Rathee Shorts | 7.06M | 2.0x | 59 s | — | Hypothetical | |
| 26 | If You Hold A Sneeze, This Happens | 3D Poly Films | 241k | 2.0x | 38 s | — | 3D inside view | |
| 27 | Why Do We Yawn? | Danno Cal Drawings | 758k | 1.2-1.4x | 54 s | — | Question | |
| 28 | Organ Drama Shorts (8 of them, e.g. "Why do we cough?") | Organ Drama (53 subs) | 159-1,887 | 0.1-1.7x | 57-58 s | Talking cartoon organs at 720x1280 | "What happens when..." title | Ends at 57 s, no loop |
| 29 | Red Meat | CasiCreativo English (777k) | 457k | 8.3x (55k, 21) | 40 s | Organ characters, 1-2 word title | Gag between organs | Gag ending |

**What the table says:**
- **Our exact topics are proven in Shorts:** energy drinks (#1, #12, #13, #14), knuckle cracking (#3, #10), and sleep loss (8 of 23 outliers).
  Sleep loss is the most crowded topic and the one that most reliably outperforms, which is good for #3.
- **Cartoon insides work when the organ is mid-action and the title is a plain question** (#6 Health
  Manager 9.6M, #17 Low Poly 18.2M, #18 brain freeze 3.9M). Organ Drama's 57 s Shorts, with the same cartoon
  organs, sit at about 1x. Look and topic match, so the difference is length, resolution and the opening.
- Same creator, same formula, 10x apart (#11 vs #24): sugar had a **prop surprise** (the apple has more
  sugar than the donut). Caffeine didn't. The surprise sells the Short, not the topic.

---

## 2. Five opening patterns that work in this niche (first 1-3 s)

| # | Pattern | What it is | Examples from the table | Use for us |
| --- | --- | --- | --- | --- |
| P1 | **Prop proof** | The everyday object is held up to the lens at 0.0, and the first line makes a claim about it. | #11 apple vs donut, #12 pill bottle, #1 Celsius, #4 needle + blister | #1: the can, held up in frame 0. #2: the bent finger. |
| P2 | **Result first, then the clock** | Show the end state (a wrecked face, "year later", "after 1 all-nighter"), then go back. A number or a time is in the first sentence. | #8 Insight Fusion, #9 Sleep Doctor, #20 Facts' Mine, #19 Mulligan | All three: our clock or counter badge *is* this pattern. Open on the 5 AM, HOUR 24 or CRACK #36,500 state, then "Rewind." |
| P3 | **Command or warning** | "Don't…", "NEVER…", "DO NOT TAKE THESE!!" The stake is in the verb. | #4 Daily Derm 51.5M, #12 Myro, #22 Vin | Careful: FORMAT rule 8 bans advice. Use it as the *myth's* voice ("They said you'd lose your hands"), never ours. |
| P4 | **Myth flip / identity claim** | One sentence that contradicts what you believe, said as fact. | #21 "Half your cells are not human", #7 "Your brain eats itself", #3/#10 knuckles | #2's turn ("it's being born") is this pattern. Tease it in the top text, don't spend it in the voice. |
| P5 | **Inside view, already moving** | Frame 0 is inside the body and the process is already running (valve opening, brain dreaming). There is no intro and no "I am". The character has eyes and reacts. | #6 Health Manager, #17 Low Poly, #18 Smart Nonsense | Our house style. The organ must be mid-reaction at 0.0 (sweating, mid-pop, eyes bloodshot), never posing. |

**What the 4 transcripts confirm:**
- **Nobody introduces themselves first.** The pharmacologist (#1, 2.9M) says his name and credentials only at
  **10.8 s**, after a 10 s hook made of a provocative question and a personal stake ("I drank one 5 hours ago and I
  still feel like I'm about to have a panic attack"). That is direct evidence for moving "I'm your liver" later.
- **Word 1 is the mechanism or the act, addressed to "you"** (#17: "When you're asleep, your brain physically locks
  out your muscles…"). Or the title is said as line 1 and a number follows within 3 s (#15: "…In 1965, 17-year-old
  Randy Gardner stayed awake for 264 hours").
- **The cartoon-organ hit (#6) is dialogue between two organs**, not a monologue ("Open the door?" "What door?"),
  and it ends by **zooming out to the human** (a doctor names the condition). This backs the audit's point that
  organ-vs-you conflict, plus a "you" inset, is what our monologue format needs.
- **Endings are a share CTA (#1), a stakes statistic (#15), a vivid image (#17) or a reveal (#6). None of the
  four loops.** That is our opening: a seamless loop is a craft edge none of these four outliers use. It is also an
  untested bet, so measure it (see the last section).

**What the winners never do in the first second:** say who is talking ("I'm your liver"), greet the viewer,
show a title card, or open on a static frame. Every outlier's cover frame has motion or a face mid-expression.

**On-screen text in frame 1 (from the 17 cover frames I could see):**
- **Most (about 11 of 17) have no separate headline.** The only text is the **burned caption, 1-3 words,
  big, at about 55-75% of the height**, with one key word coloured ("year later" in yellow, "OPEN" in white with a
  black outline). Our caption spec (3 words, 68% height, current word yellow) matches the norm.
- **3 of 17 add a headline**, and each one is **a command or a question of 3-5 words**: "DO NOT TAKE
  THESE!!" (top, white box), "Don't pop it!" (blue box, mid-frame), "How Caffeine / Works in your Body?"
  (top and bottom). None of them repeats the spoken words exactly.
- **8 of 17 are a face or a character face filling 30-50% of the frame width with an extreme
  expression.** Our organ at about 25% width is too small (this agrees with the audit's Risk 3).
- **Implication for our 2-line top text:** keep it, but at **2-4 words in total**, written as a claim or
  a command the voice doesn't say, readable in 0.5 s. Slide it in over 4 frames (audit Risk 4). The
  organ's face must be clear of it.

---

## 3. Our three Shorts

The scored "hook" is the first spoken sentence or two (about the first 3-5 s), the same unit `scripts_notes.md` uses.
Command: `python3 .claude/skills/yt-script/hookscore.py --hook "..."`. The script's own docstring says
it barely separates a creator's hits from their misses. It is keyword-based: "never", "lose", "cost" and "?"
raise the score. So I used it as a floor (nothing under 55) and **ranked on the patterns above, not on the score.**
Timings assume about 2.9 spoken words/s (170 wpm) plus about 0.3 s per cut.

### #1 Energy drink at midnight (liver)

Current line 1 ("You drank an energy drink at midnight. I'm your liver. At 5 AM, about half of it is still in you."): **50 WEAK**.
The weakest properties are curiosity (24) and stakes (36). The identity line costs about 1 s at the moment of highest drop-off.

| Option | Spoken (first 3-5 s) | Score | Top text (frame 0) | On screen at 0.0 s |
| --- | --- | --- | --- | --- |
| **1A (recommended)**, P2+P1 | "Midnight energy drink? By 5 AM, half of it is still in your blood, and you never fell asleep. Why?" | **67** WORKABLE (S74 A66 St62 C59 B100) | `5 AM.` / `STILL IN YOU` (yellow box) | The liver, mid-sweat, holds the can at chest height (bolt visible, below the top text). The clock badge is *already flipping* 12:00 to 5:00 by 0.8 s, and the background shifts from navy on the left to dawn orange on the right. A small "YOUR LIVER" tag. |
| 1B, P1 prop | "You open this at midnight. I'm your liver, and at 5 AM I'm still cleaning up half of it. Why so slow?" | 58 WORKABLE | `MIDNIGHT CAN.` / `5 AM PROBLEM` | Close-up: the can tab cracks open at 0.0 (fizz SFX), then pull back to show the liver, eyes wide. Badge 12:00 AM. |
| 1C, P4 tease of the turn | "One big energy drink can cost you an hour of sleep, and you'd never notice. Why?" | 57 WORKABLE | `-1 HOUR` / `YOU WON'T FEEL IT` | The liver yawns while holding the can, eyes wide open. A "-1 HOUR" stamp shakes. **Fact flag:** Drake 2013 used 400 mg (about 2 cans), 6 h before bed. The fact editor must approve "one big energy drink", or else rephrase to "a big dose of caffeine". It also spends the turn, so 1A stays first choice. |

Why 1A: the stakes (5 AM, half, never slept) land inside 3 s, the first 1.2 s ("Midnight energy drink?") is
pure action, and "I'm your liver" moves to second 3-4, where it answers "who is this?" instead of delaying the hook.

**Second-by-second plan (target 30 s, about 85 spoken words):**

| Time | Beat | Spoken (proposal) | Screen | Drop risk → fix |
| --- | --- | --- | --- | --- |
| 0.0-1.2 | Hook (action) | "Midnight energy drink?" | Frame 0 as 1A. Top text is in by frame 4. | **Biggest drop (0-2 s).** Fix: the face is big (30% of the width), it's mid-reaction, the background colour already says "night", and the badge is already moving. |
| 1.2-3.8 | Stakes | "By 5 AM, half of it is still in your blood, and you never fell asleep. Why?" | Punch-in on "half", 50% stamp, ringing clock | Fine. Don't add a second number here. |
| 3.8-5.0 | Who + attitude | "I'm your liver. Still on shift." | Liver wipes sweat, points at its own tag | **Drop 2 (about 4 s) if this line runs long.** Keep it to 4-5 words. |
| 5.0-5.6 | **Re-hook 1** | "Rewind." | VHS whip, badge spins back to 12:20, background back to navy | A backwards jump can confuse (audit). Fix: a visible rewind icon plus the colour reset, so the eye reads "back in time" without words. |
| 5.6-11 | Timeline | "Twelve twenty. It's in your blood. Your brain stops hearing 'I'm tired.' One AM. You're wide awake. I'm the one doing the work." | Brain icon "Zzz" crossed out, then the liver juggling orbs. "You" inset: wide eyes in bed, phone glow. | Cut every 1.5-2.5 s. The inset gives "you" a stake. |
| 11-14 | Timeline | "Three AM. Still going." | **Violet** background, prop on the left (switch sides), gauge at about 70% | **Drop 3 (about 12-15 s), the sameness sag.** Fix: the colour arc, the side switch, and a new prop on every cut. |
| 14-16 | **Re-hook 2 / setup** | "And here's the part you won't feel." | Music thins, the camera slowly pushes in | Opens a 2 s loop right before the turn so nobody leaves in the lull. |
| 16-21.5 | **The turn** (about 55-70%) | "In one sleep study, a big dose six hours before bed still cut over an hour of sleep. And people didn't notice." | Grey-blue desaturated look, 0.45 s hush, hit on "hour", stamp `-1 HOUR`, second stamp `DIDN'T NOTICE`. Source line at about 60% height. | **Drop 4 (after the payoff).** Fix: keep the turn line to 2 sentences, about 5 s, and end it on "didn't notice". |
| 21.5-25 | Consequence | "Five AM. Your alarm is in two hours." | Phone alarm screen (not the scene 2 clock) and the dawn background | Keep it short. This is the "cost" beat, not a recap. |
| 25-30 | **Loop** | "And tonight, at midnight… you open another…" | The can rises into frame-0 position, the liver into the frame-0 pose, and the background goes back to navy | **Drop 5 (soft ending).** Fix: the sentence is unfinished. The replay's first words "Midnight energy drink?" complete it. |

**Loop design:** the last spoken words "…you open another…" run straight into "Midnight energy drink?" (same
tense, one thought). The last frame equals frame 0: the same can position (fixing the y -240 to 185 jump),
pose, navy background and badge 12:00. The fizz SFX of the opening can sits on the cut so the seam sounds
intentional. There is no end card. The top text is already on screen in the last 4 frames, so the replay doesn't "pop" it in.

### #2 Cracking your knuckles (knuckle)

Current line 1-2 (chosen B in `scripts_notes.md`): **74 STRONG**. This is the strongest of the three. Keep the
structure and change the delivery of the first second.

| Option | Spoken (first 3-5 s) | Score | Top text (frame 0) | On screen at 0.0 s |
| --- | --- | --- | --- | --- |
| **2A (recommended)**, P2 counter + sound | "You cracked your knuckles 36,500 times. They said you'd lose your hands. But what is that pop?" (drop "I'm your knuckle" from the voice: a "YOUR KNUCKLE" tag says it) | **74** STRONG (S68 A100 St62 C76 B100) | `THE POP ISN'T` / `WHAT YOU THINK` | **The crack SFX on frame 0** (the sound is the hook: knuckle-crack sound clips are a search niche of their own). The finger is bent back, a white POP burst, the knuckle's eyes squeezed shut. Badge `CRACK #36,500` rolling. |
| 2B, P3/P4 human story | "They said cracking your knuckles would cost you your hands. One doctor spent 50 years testing it on himself. Why?" | 70 WORKABLE | `LEFT HAND ONLY.` / `50 YEARS` | Split screen: the left knuckle mid-pop, the right knuckle arms folded. Calendar pages flying. (It spends the Unger turn early, so use it as an A/B test, not as the default.) |
| 2C, P4 myth flip | "You've cracked your knuckles for 10 years, and that pop was never a bubble bursting. In 2015, an MRI caught what it is." | 63 WORKABLE | `FILMED IN` / `AN MRI` | The knuckle slides into a doughnut MRI ring, scan line sweeping, mid-pop. ("10 years" is a story number, like 36,500.) |

**Second-by-second plan (target 31 s, about 88 words; the current script is 99 words, about 36 s, so cut about 10 words):**

| Time | Beat | Spoken | Screen | Drop risk → fix |
| --- | --- | --- | --- | --- |
| 0.0-2.3 | Hook | "You cracked your knuckles 36,500 times." | Crack SFX at 0.00, the POP burst, the counter rolling | 0-2 s drop. The sound plus the motion at 0.0 is our best frame-0 of the three. |
| 2.3-5.0 | Two open questions | "They said you'd lose your hands. But what is that pop?" | ARTHRITIS stamp in red, a grandma-finger wagging "no", the knuckle shrugs on "pop" | Two questions are planted here: *what is the pop* (answered at about 15 s) and *arthritis?* (answered at about 24 s). That is what holds the middle. |
| 5.0-5.6 | **Re-hook 1** | "Rewind. Crack number one." | VHS whip, badge to `CRACK #1` | Same rewind language as #1, which makes it a series signature. |
| 5.6-8.5 | Mechanism | "You bend me. My bones pull apart." | The bones slide apart like a drawer | — |
| 8.5-11.5 | Wrong answer | "Pop! For years, people said that was a bubble bursting." | Bubble bursts, "1971" textbook slides in, the knuckle nods mock-serious | **Drop 2 (about 9-12 s).** Viewers who "know" the bubble answer swipe. Fix: the knuckle's sceptical side-eye on "people said" signals "wrong answer coming". |
| 11.5-16 | **Turn 1** (about 40-50%) | "In 2015, scientists filmed it in an MRI. It's not bursting. It's being *born*." | MRI ring, hush, a bubble appears from nothing, stamp `BORN`, "PLOS ONE, 2015" | **Drop 3 (right after "born").** The first question is answered. Fix: the next line starts with "But your hands?" (no pause) and reopens question 2. |
| 16-22 | **Re-hook 2 + Turn 2** (about 60-70%) | "But your hands? One doctor cracked only his left hand for over 50 years. Right hand? Never." | Split screen, calendar pages, the right knuckle shakes its head on "Never" | This is the emotional turn. It lands in the 60-70% window FORMAT asks for. |
| 22-26 | Payoff | "No arthritis in either hand. And a 2011 study found no link either." | Two green ticks, then two equal bars | Keep it to one line. Cut the bar chart if over time. |
| 26-31 | **Loop** | "So it's just gas. And look… you're bending me again…" | The finger bends back into frame-0 pose, the knuckle braces, eyes squeeze shut | The ending is a set-up, and the crack on frame 0 of the replay pays it off. |

**Loop design:** the best loop of the three. The last frame is the bend just *before* the pop. Frame 0 is the pop
(SFX at 0.00), so the replay starts with the sound the last line promised. The badge reads `CRACK #36,500` at the
end and `CRACK #36,500` at the start. Don't add a "1971" or "2011" badge in the last 5 s.

### #3 24 hours awake (brain)

Current lines 1-2 ("You've been awake 17 hours. I'm your brain. By hour 24, I'm as impaired as a drunk driver. But you never had a drink. How?"):
**76 STRONG**, but that is 23 words (about 8 s). Spoken line 1 alone ("You've been awake 17 hours. I'm your brain.")
scores 46, and that is what plays in the first 2 s. The stakes ("drunk driver") arrive at about 4-6 s, too late.

| Option | Spoken (first 3-5 s) | Score | Top text (frame 0) | On screen at 0.0 s |
| --- | --- | --- | --- | --- |
| **3A (recommended)**, P2 extreme first | "Stay up 24 hours and your brain tests like it's over the drink-drive limit. But you never had a drink." | 59 WORKABLE (S57 A96 St62 C41 B100) | `ZERO DRINKS.` / `STILL IMPAIRED` | The brain slumped at a desk, bloodshot eyes, phone glow, swaying slightly (the "tipsy" read). Badge `HOUR 24` blinking. A dim breathalyser-style gauge creeping toward the red. |
| 3B, P2 + relatable | "Awake since 7 AM? By midnight your brain tests like you've been drinking, but you never had a drop. How?" | 72 STRONG | `JUST A` / `LATE NIGHT` | The brain in bed scrolling, clock badge `12:00 AM · HOUR 17`, empty glass in front labelled "0 DRINKS" |
| 3C, numbers-first | "It's midnight, you've been up since 7 AM, and your brain already tests like 0.05% blood alcohol. How?" | 60 WORKABLE | `0 DRINKS =` / `0.05%` | Same as 3B with a big "0.05%" stamp |

**Which one:** 3A keeps the current structure, with 24 h as the hook and "hour 17 is just midnight" as the turn
(sleep-loss outliers #8, #9 and #20 open on the extreme). 3B scores higher and is more relatable, but **it spends the
turn in the first 3 s**. Use 3B only if the head writer finds a new turn: for example, the CDC point that drowsy
driving slows reactions, or "hour 20 is 3 AM". Fact flag for all three: "tests like" or "impaired like" is the
CDC/NIOSH comparison, not "you are drunk". The fact editor should approve "drink-drive limit" (the US is 0.08% in 49 states, Utah 0.05%).

**Second-by-second plan (target 29 s, about 82 words; the current script is about 85 words):**

| Time | Beat | Spoken | Screen | Drop risk → fix |
| --- | --- | --- | --- | --- |
| 0.0-2.4 | Hook | "Stay up 24 hours and your brain tests like it's over the drink-drive limit." | Frame 0 as 3A | 0-2 s. The swaying brain plus the blinking HOUR 24 means motion at 0.0. |
| 2.4-4.0 | Stake + gap | "But you never had a drink. How?" | Empty glass, `0 DRINKS` stamp | — |
| 4.0-4.8 | Who | "I'm your brain." | The brain rubs its eyes | Keep it to 3 words. |
| 4.8-5.4 | **Re-hook 1** | "Rewind." | VHS whip, `HOUR 17` | Series signature. |
| 5.4-10 | Timeline | "Hour seventeen. The CDC says I'm already like point zero five percent blood alcohol." | Gauge at 0.05, slow blink | **Drop 2 (about 6-9 s).** A number-heavy line. Fix: the gauge needle carries the number and the voice keeps it short ("already like point zero five"). Never "halfway to the limit": 0.05 is not half of 0.08. |
| 10-13.5 | Timeline | "Hour twenty. My reactions slow down." | The brain swats at a fly and misses | One visible gag per beat. |
| 13.5-17 | Timeline | "Hour twenty-four. Now I'm like point one. Over the US limit." | Gauge into the red, stamp `0.10%` | **Drop 3 (about 14-17 s).** The hook is "answered". Fix: end the line on a question in the brain's face (it squints at the 17 on the badge). |
| 17-22 | **The turn** (about 60-75%) | "And hour seventeen? If you woke up at 7 AM… that's just midnight." | Hush, the badge flips `HOUR 17` → `12:00 AM`, hit, stamp `JUST MIDNIGHT` | This is the turn, landing in the window. Hold the stamp for 1 s. |
| 22-25 | Sting | "Not an all-nighter. Just a late night." | The "you" inset: in bed, scrolling | — |
| 25-29 | **Loop** | "So it's midnight. And you just hit play on one more video…" | The brain's eyes flick to the phone, which shows *this Short's* frame 0 (a mini-mirror) | The meta beat, "one more video" while they watch a video, earns a replay. |

**Loop design:** the last line ends on "one more video…". The phone in the brain's hand shows a tiny frame 0
(`HOUR 24` brain) as the cut lands, so the replay feels like the video the character just started. Match the pose
(slumped, bloodshot) and the badge. Note the badge jump: the last frame says `12:00 AM / HOUR 17` and frame 0 says `HOUR 24`.
To hide it, show the badge as `HOUR 24` on the phone screen inside the last frame, or open the hook on
`HOUR 17 → 24` spinning (the audit's top-text slide-in covers it).

### Rules common to all three (my proposal for FORMAT.md)

1. **The first 1.2 s is the act or the stakes, never the identity.** "I'm your X" goes at 3-5 s, 3-5 words, or becomes an on-screen tag.
2. **"Rewind." at about 5 s is the series' re-hook signature** (all three scripts already use it). Keep the visual identical across Shorts.
3. **The turn sits at 55-70% of the runtime (16-22 s of 30), preceded by a 1-2 s "here's the part…" set-up and a 0.45 s hush.**
4. **After the turn, at most 8 s remain.** That is where a looping Short loses the replay.
5. **The last line is an unfinished sentence completed by line 1.** The last frame equals frame 0.
6. **Change one visual thing on every cut** (background hue, prop side, camera scale). Sameness is the mid-video killer (audit Risk 3).

---

## 4. Ideal length

**Recommendation: 28-34 s on the final cut (about 80-92 spoken words at 170 wpm), with a hard ceiling of 38 s.**

Evidence:
- **The 23 outliers in section 1 have a median of 39 s** (range 10-60 s, middle half about 31-46 s). None is over 60 s,
  even though Shorts can now run 3 minutes.
- **Within channels (212 Shorts, 13 channels, each against its own median):** the share of Shorts that reached 3x their channel median was
  18% at 30-40 s, 14% at 40-50 s, 9% at 50-61 s, 3% at 61-90 s and 3% at 20-30 s. The under-20 s bucket (36%, n=14) is mostly 7-10 s
  skits, not explainers. The median multiple is flat at about 1.0x in every bucket. **Length doesn't make a hit, but the 30-40 s
  band holds the most outliers, and 50-60 s holds few.**
- **Direct comparisons:** CasiCreativo's best Short is 40 s (8.3x). Organ Drama's are all 57-58 s, and all at 1x or less. Gohar
  Khan's hit is 31 s. Health Manager's cartoon-organ hit is 32 s. Dan Ondrey's is 28 s.
- **The loop maths:** at 30 s, a viewer who rewatches the first 10 s gives 133% average viewed. At 40 s, the same
  behaviour gives 125%, and the 30-40 s stretch is where our scripts sag (repeats, the long turn line). The audit's
  aim is above 90% average viewed on a looping 30 s Short. That is realistic only if we finish before people leave.
- **Why not shorter:** under about 25 s, the clock story (3-5 time stamps plus a turn) doesn't fit, and 10 s skits (#14) are
  a different format.

**Current scripts vs target:** #1 is about 38-40 s (cut to about 85 words), #2 is about 36-37 s (cut about 10 words: "Right hand? Never." can
stay, but "And look" and one of the 2011 phrases can go), and #3 is about 30-32 s (on target).

---

## What to measure after posting (so this plan can be proved wrong)

- Export each Short's retention curve after 48 h (`yt-retention` skill) and mark **5 s (re-hook), 12-15 s (sag), the turn
  second, and the last 3 s**. If the curve drops more at 4 s than at 2 s, the identity line is still too long.
- **Viewed vs swiped away**: this is the frame-0 test. Aim for 65% or more for the first 3, then A/B frame 0 (1A vs 1B style) across Shorts #4-6.
- **Average % viewed over 100%** = the loop works. If the curve's last point is under 60%, the ending is giving the answer too early.
