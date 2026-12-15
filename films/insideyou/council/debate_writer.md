# Debate: head writer

I read `debate_questions.md`, `hooks_retention.md`, `audit.md`, `facts_research.md`, `sound_plan.md`, `packaging_growth.md`, `visual_notes.md` and the v2 scripts.
No script is edited here. Every "line change" below is a proposal for the showrunner.
Scores come from `hookscore.py`, which matches keywords ("but", "what", "cost", "never", "?"). A gap of 3-6 points is noise, not evidence.

## Q1. Short #1's hook

**Position: keep the v2 shape, and take the hook specialist's "blood".**
The line I'd accept: "Midnight energy drink? By 5 AM, about half can still be in your blood." Then: "I'm your liver. But what did it cost you?"
It scores **73** (S74 A86 St62 C76 B100), and it is 2 words shorter than v2 line 1.

Evidence:
- **1A's "and you never fell asleep" is false for our own source.** Drake 2013's sleepers did fall asleep. They lost more than an hour of measured sleep and didn't notice (`facts_research.md` row 6).
  - "Never fell asleep" contradicts the turn ("people didn't even notice") 20 s later. A viewer who stayed awake knows it would be noticed.
  - The fact editor's "can" and "about" also go into 1A ("...about half of it can still be in your blood, and you never fell asleep. Why?"). That version scores **67**: still lower, still false.
- **v2 obeys the specialist's own rule 1.** The first 1.2 s is the act ("Midnight energy drink?"), and the stakes ("about half") land at about 2 s. "I'm your liver" arrives at about 3.8 s, in 3 words, inside their 3-5 s window. Their outlier (#1, the pharmacologist) also gives identity late, after a stake.
- **"But what did it cost you?" opens a question the turn pays off exactly:** over an hour of sleep, unnoticed. 1A's "Why?" asks why you didn't sleep, which the script never answers, because you did sleep.

**Rebutting the strongest opposing view.** The specialist's real point is that a stake must be felt by "you", and "never fell asleep" is felt.
I agree with the goal, not the words. The felt stake moves to the top text instead of the voice: the facts allow it, and the eye gets a second message.
- Today's top text, `THE CAN WINS.` / `YOUR SLEEP LOSES`, already does this.
- I'd also accept the specialist's `5 AM:` / `STILL IN YOU`, but it repeats "still in you" from the voice (rule 1), so I prefer mine.

A merge I'd accept as the A/B variant, scoring **72** (stakes 88): "Midnight energy drink? By 5 AM, about half can still be in you, and you lost sleep you never felt. How?"
It's true to Drake ("lost sleep" + "didn't notice"). But it spends the turn by second 4, so I'd only test it on a later Short.

## Q2. Loop or no loop

**Position: a hybrid, which is what v2 already is. The payoff comes first, then an unfinished tag of 8-10 words (about 3 s).**
The v2 endings:
- #1: payoff "Dawn. Your alarm's in 2 hours." Tag "Tonight you're wiped. So you reach for another..."
- #2: payoff "No arthritis in either hand..." Tag "...That makes..."
- #3: payoff "Just a late night." Tag "...until you're"

Evidence:
- "None of the 4 transcribed top Shorts loops" is n = 4, and the specialist marks the other endings *(inferred)* from cover frames. That's too thin to drop a format rule.
- It also says the outliers end on a **vivid last image or a payoff**, which our payoff line keeps.
- The specialist's own recommendations still loop. Their rule 5 is "the last line is an unfinished sentence completed by line 1", and their best-loop note is on #2.
- The tag costs about 3 s, and it is the only lever on "average viewed over 100%" (the audit's and specialist's own target).
- Risk: an unfinished line can feel like a cut-off. The fix is the payoff *before* the tag, so a viewer who leaves still got the answer.

**Rebutting "drop it" (no loop, end on the payoff).** That ending is safe but gives up the one craft edge the specialist says no outlier uses.
Test, don't decide: keep the loop on #1-3, and post #4 or #5 without one. Then compare average % viewed and the curve's last point; below about 60% means the loop isn't working (audit section 4).

Changes I'd accept:
- **Line 8 camera:** `"move": "out"` on all three (visual note 1). "out" ends at zoom 1.03, and line 1's "in" starts at 1.02, so the seam disappears.
- **Tag length:** cap at 10 words.
- **Top text:** slide it in over 4 frames on replay (audit Risk 4).

## Q3. Length

**Position: cut #2 and #3 to about 88-89 words by my count. #1 stays.**

Counting first. The question quotes 91 / 96 / 98 words. I count 89 / 94 / 94, because I treat "A M", "M R I", "C D C" and "U S" as one word and "thirty-six" as one.
**The team needs one rule.** I propose counting the `spoken` field exactly as written, every space-separated token, since the narrator says every token. By that rule my targets are about 92 / 90 / 92.

At 170 wpm plus about 2.1 s of cuts, the v2 runtimes are about 33.5 / 35 / 35 s. All are under the 38 s cap; #2 and #3 are over the specialist's 34 s target.
Exact cuts I'd accept (my count; none touches a fact the editor fixed):

| Short | Line | Now | Proposed | Saves |
| --- | --- | --- | --- | --- |
| #2 | 4 | "Pop. For years, they called it a bubble bursting." | "Pop. They called it a bubble bursting." | -2 |
| #2 | 7 | "No arthritis in either hand. A 2011 study found no link either." | "No arthritis in either hand. And a 2011 study? No link." | -2 |
| #2 | 8 | "The pop? Gas. Oh, you're bending me again. That makes..." | "The pop? Gas. You're bending me again. That makes..." | -1 |
| #3 | 6 | "But hour 17? If you woke up at 7 AM, that's just midnight." | "But hour 17? Wake up at 7 AM, and that's just midnight." | -2 |
| #3 | 5 | "Hour 24: like 0.10%. The US limit: 0.08." | "Hour 24: like 0.10%. US limit: 0.08." | -1 |
| #3 | 1 | "...as impaired as someone over the drink-drive limit." | Keep. "Over the limit" alone is 1 word shorter, but the fact editor chose "drink-drive limit". | 0 |

#2 goes from 94 to 89 (about 33.5 s with cuts) and #3 from 94 to 91 (about 34 s).
If #3 must reach 88, cut line 7 to "Just a late night." (-3). I'd rather not: "Not an all-nighter" is the line people repeat to a friend.

**Rebutting "cut 'Right hand? Never.' last".** It isn't a cut any more. The fact editor marked "Never" WRONG, and v2 already says "His right? Almost never."
The specialist's other #2 cut was one of the 2011 phrases, which the line 7 change above covers.

## Q4 (optional). Voice

The scripts are written to work in either voice. Dry beats like "But what did it cost you?" and "The pop? Gas." play better in an adult, deadpan voice, and the made-for-kids risk (audit, facts) also points that way.
I'd spend the 82 credits only after the line-level cuts are final, so the A/B line is the real line 1.

## Q8. What the team is still getting wrong

1. **Visual scene order is still v1.** `visual_notes.md` maps grades and props to v1 lines: scene 2 = 5 AM dawn, scene 5 = 3 AM gauge, scene 6 = the turn.
   - In v2 #1, line 2 is "I'm your liver..." (12:00 AM), there is **no 3 AM line**, the turn is lines 5-6 and dawn is line 7.
   - `draw_scenes.py` must be remapped to v2 ids, or the 50% stamp and the dawn grade land on the wrong words.
   - The "two-thirds at 3 AM" gauge has no line now. Drop it, or fold it into line 4 (1 AM) without a percentage.
2. **The sound cues are keyed to v1 words.** `sound_plan.md` section 3 cues "Rewind" (#1, #2), "Never" (#2), "drunk" (#3) and "hour" (the #1 hush).
   - None of these is a caption word in v2 any more, and `P.W()` silently falls back to 40% of the line: no error, a hit in the wrong place.
   - Whatever cue set wins must be re-keyed to v2 words. Add a lint: every cue word must prefix-match a caption word, like the check I ran on v2.
3. **"Rewind" as the series signature (specialist rule 2) conflicts with the audit**, which found the backward jump confusing at about 8 s.
   - v2 keeps "Rewind" only where the hook is a flash-forward (#3). #1 now runs forward from midnight, and #2 jumps to "Crack number 1" on a badge flash.
   - I'd make the signature the **badge flash plus the whoosh**, not the spoken word.
4. **#3 top text vs packaging.** Packaging asks for `HOUR 24:` / `OVER THE LIMIT`. Since the fact editor's fix, the voice says "over the drink-drive limit", so that would repeat the voice and break rule 1.
   - Keep `NO ALCOHOL` / `REQUIRED`. Or `ZERO DRINKS.` / `SAME RESULT`, if packaging needs to keep "impaired" out of the frame.
5. **The #2 title must match the facts.** "36,500 times" is Unger's count, which line 6 now says.
   - A title that uses 36,500 needs a description that credits him ("36,500 is Dr Unger's own count"), as the editor asked. "Your Joint" titles promise nothing; use packaging's stronger option.
6. **Don't choose hooks by score alone.** 1A vs v2 is 67 vs 73 only because of "but", "what" and "cost". Truth and the turn's payoff decide; the score is a tie-breaker.
