# Debate: visual director & animator (questions 7 and 8)

Read: debate_questions.md, the v2 scripts (#1-#3), audit.md, hooks_retention.md, scripts_notes.md (v2), packaging_growth.md,
facts_research.md, sound_plan.md and the showrunner's notes on vd_after_01.jpg. There are no code edits in this round.

## Q7. The open visual problems: I agree with all four notes, and add a fifth

| Problem | Cause (evidence) | Exact fix |
| --- | --- | --- |
| **The can reads as a battery** | `can()` is 250x430 (0.58 w/h, a D-cell's proportions), has the **same silver band at both ends**, and its only graphic is a lone bolt, which is the battery icon. | A 0.42 w/h tall can with a **tapered neck and a lip on top only**. The bottom is a thin dark curved rim, not a band. Add a pull tab you can see, a wave-stripe label (still no brand) with a small bolt inside it, condensation drops, and a fizz spray when it opens. In frame it should be tilted and held near the mouth, like a drink. |
| **The red X hides "I'M TIRED" (scene 3)** | The X is drawn over the words, so the message is destroyed exactly when it matters. | No X over the text. The v2 line is "Your brain **stops hearing** 'I'm tired.'" So on "stops", **two caffeine orbs stick over the brain's ears like earmuffs**. The bubble stays fully readable but greys out and bounces off the brain (a "boing" cue). This is also closer to the real mechanism (caffeine blocks the receptors that "hear" adenosine): **the fact editor should approve the earmuff picture.** The liver can mime plugging its own ears, as the storyboard asks. |
| **The knuckle reads as a thumb tip** | The nail on top and the rounded tip say "fingertip". The creases sit low, in the shadow. | Drop the nail. Draw a **bent finger seen from the side** (an upside-down V). The face sits on the knuckle peak and the creases become its forehead. Add a round **cutaway window** at the bend showing the two ivory bone ends with the gap between them, where #2's gas pocket is "born" (line 5) and pops. The same rig gives the left-hand and right-hand twins for line 6's split screen (a tint and an accessory each). |
| **The brain stem reads as a tongue** | A pink, round-ended tube hangs straight under the mouth. | Remove it. Keep the cerebellum, tucked behind the lower right. A cartoon brain reads without a stem, and nothing in #3 needs one. |
| **The camera breaks the loop** | The renderer zooms (`MOVES`). Line 1 `"in"` starts at zoom 1.02 / pan (0, 0.1). Line 8 `"in"` ends at 1.14 / (0, -0.15), and its hit "another" adds a punch bump. The art is pixel-exact (scene 8 at dur = scene 1 at 0, diff 0), but the frame still jumps about 12%. No preset ends exactly on line 1's start (`"out"` ends at 1.03 / (0, 0.05)). | A 2-line renderer change: let `"move"` take a custom `[z0, z1, [x0, y0], [x1, y1]]`. Then line 8 gets `"move": [1.14, 1.02, [0, -0.15], [0, 0.1]]` (it pulls back and lands on line 1's opening framing) and `"punch": 0`. If the renderer stays frozen, use `"move": "out"` on line 8 (about 1% off; nobody sees it) and `"punch": 0`. |
| **(5th) The hook text pops in on replay** | `top_until` draws the top text from frame 0, so the loop announces the restart. | Slide it in over 4 frames, as the audit and hook specialist both ask. It is a renderer option, so I am raising it, not drawing it. |

## Q8. What the team is still getting wrong

**1. Scenes s01-s08 no longer match the v2 lines of #1. Four of eight scenes need new content.** Line count: 8 = 8, fine.

| Line (v2) | Hit (A.w default) | Current scene | Match? | Change |
| --- | --- | --- | --- | --- |
| 1 Midnight energy drink? By 5 AM, about half... | half | s01: can lands, "YOUR LIVER", turns smug on "liver" (falls back to "half") | **partly** | Add the **50% stamp on the can on "half"**. Frame 0 becomes **the liver cracking the can open** (pssht = the t=0 impact cue, fizz to the face, eyes wide) instead of the can dropping on its back. This matches the storyboard and keeps the exact loop architecture. |
| 2 I'm your liver. But what did it cost you? | cost | s02: **5 AM dawn** flash-forward, 50% stamp | **no** | 12:00 AM navy (the badge says 12:00 AM). The liver waves with the can, then on "cost" a receipt unrolls to the floor. The close-up face punch moves here, so the face fills about 45% of the width. |
| 3 12:20... stops hearing "I'm tired." | stops | s03 | yes | Earmuff fix (Q7). The storyboard says violet, but I keep 12:20 blue so 3 AM violet stays distinct. The year progression matters more. |
| 4 1 AM... night shift, breaking it down | shift | s04 pluck/crush cycle | yes | Add a hard hat. Add the "you" inset (Q8.3). |
| 5 One sleep study... cut over an hour of sleep | cut | s05: **3 AM gauge** | **no** | Becomes the turn: grey-blue spotlight, a clipboard, the jaw drops and `-1 HOUR` lands on "cut", a bedside clock loses a wedge, and the source line sits at 61%. No can and no dose number on screen. The 3 AM gauge is cut (no line carries 3 AM now). |
| 6 And people didn't even notice. | notice | s06: `-1 HOUR` on "hour" (falls back to "notice") and `DIDN'T NOTICE` | **no** | Only `DIDN'T NOTICE` on "notice". The spotlight stays. The inset person sleeps, smiling; the liver points at them and the camera pulls out. Today both stamps would land on the same word. |
| 7 Dawn. Your alarm's in 2 hours. I'm still on it. | alarm | s07: sunrise, phone 7:00, `2 HRS` | yes | Add "still on it": one hand still crushing an orb, the other tapping the phone. |
| 8 Tonight you're wiped. So you reach for another... | another | s08 | yes, if the loop frame changes | The can slides into its hand from off-frame (storyboard) and ends on the new frame 0 from line 1. |

**2. The cover-frame brief points at a scene that no longer exists.** packaging_growth.md picks "scene 2, the 5 AM flash-forward". In v2 that becomes line 1 just after "half": the liver's face at about 45% of the width (the 30-50% norm in 8 of 17 top covers), shocked, with the 50% stamp on the can and the burned caption "HALF" at 68%. That is the norm in 11 of 17 covers: no headline, only a big 1-3 word caption at 55-75%. The cover words (`STILL AWAKE?`) and the 5-word top text `THE CAN WINS. / YOUR SLEEP LOSES` must not both sit on that frame. The hook specialist says 2-4 words total, so trim the top text to 4 words.

**3. "You" is in every script, and nobody has designed "you".** The storyboard needs a "you" inset in #1 lines 4 and 6. #2 needs a doctor's two hands, and #3 a sleepy viewer. I propose one rule: "you" is a **round inset with a faceless silhouette** (duvet, phone glow, hands only). There are no realistic humans in our style, so the inset stays cheap to draw and impossible to mistake for a real person.

**4. The props for #2 and #3 need building now** (each about half a day, free): the MRI ring with sweeping scan lines, the split screen with `CRACK #` counters, and the gap and gas pocket (#2); a toy steering wheel, a wobbling cone, spiral eyes and a 0.05/0.08/0.10 gauge with the US limit line (#3). Keep everything a toy, never a crash (fact editor).

**5. Robustness held, so the rewrite is cheap.** Every scene runs on `A.w()` with hit fallbacks. 864 test frames rendered with no errors, from before the start to past the end of each shot. The changes above are content changes, not engine changes. The two renderer changes (custom moves and the top-text slide-in) are the only edits outside my two files: they need the showrunner's OK.

**Order after the decisions:** can redesign → the new s01/s02/s05/s06 for v2 → earmuffs in s03 → knuckle as a bent finger with a cutaway, brain without a stem → the "you" inset → loop and camera check (pixel diff plus a `--draft` render once narration exists).
