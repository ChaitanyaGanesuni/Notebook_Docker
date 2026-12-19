# Day 30 Club: viral playbook (every video follows this)

Built from Short #1's real numbers (first test batch: 210 views, **52% stayed / 48% swiped**, average view
**0:24 of 50 s**, 85% from the Shorts feed) plus the niche research in `VIRAL.md`.

## 1. Frame 0 and the first second decide everything
- **Motion from frame 0:** a walking rep, a camera whip-in, a counter already running. Never a still pose.
- **Show the change or the shock immediately:** the body already transforming, or the big number on screen
  in the first second. #1's frame 0 (a man standing still with text) lost half the viewers.
- **The voice starts within 0.1 s.** The first words are the hook question with a body part, a dose and a time:
  "What happens to your belly if you walk 10,000 steps a day for 30 days?" (hookscore >= 55).
- **A body part people care about in the hook:** belly > chest > legs. Belly is the most searched and most felt.

## 2. Length: 30-38 s
- #1 ran 50 s and the average viewer left at 24 s. Aim for 30-38 s so most people reach the payoff.
- **The payoff before 70% of the runtime:** Day 1 vs Day 30 by about 25 s.
- **The best fact early:** the strongest sourced number by about 5 s, as a reason to stay.

## 3. Story beats (each 2.5-4 s, a cut or text change every 2-3 s)
1. Hook + motion + the body change starting (0-4 s)
2. The surprise fact with a citation (4-9 s)
3. Form/how-to with green checks (9-13 s)
4. Week 1 plan with the calendar and a dose chip (13-17 s)
5. The myth, crossed out in red (17-21 s)
6. Weeks 2-4: the body changing gradually, the calendar ticking (21-27 s)
7. Day 1 vs Day 30 side by side, with "Illustration · results vary" (27-30 s)
8. CTA that loops into the hook, ending on frame 0's camera and pose (30-35 s)

## 4. The body change must be gradual and believable
- Day 1 -> Day 30 changes **step by step on screen** (Day 1, 7, 14, 21, 30), not one jump.
- Show it in the hook (moving), in the weekly shots (one notch per week) and in the payoff (side by side).
- Always label the bodies as an illustration. The voice says "may", "can", "for most people".

## 5. Packaging
- **Title:** dose + time + body part + a question: "Walk 10,000 Steps a Day for 30 Days: Your Belly?"
  45-55 characters; check with `.claude/skills/yt-package/title.py`.
- **Hashtags: 3-5 that match the topic.** Never #anime, #phonk, #music: wrong hashtags make YouTube test the
  Short on the wrong audience, and they swipe. Default set: `#fitness #30daychallenge #weightloss #shorts` + one
  topic tag.
- **Cover:** Day 1 vs Day 30 with 1-3 words that don't repeat the title ("WORTH IT?").
- **Pinned comment:** "What should he do every day for 30 days next?"

## 6. Upload behaviour
- **No likes from your own accounts.** It doesn't help (YouTube links accounts), it hides the real data, and it
  can count as fake engagement.
- Same time every Mon/Wed/Fri. Don't delete or re-upload a slow Short: many get a second push after 2-3 days.
- After 48-72 h, read **viewed vs swiped**, **average % viewed** and the **retention graph**, then fix the next
  video's weakest second.

## 7. Targets for the next videos (creator rules of thumb; YouTube publishes no official ones)
| Metric | #1 | Target |
|---|---|---|
| Stayed to watch | 52% | 65%+ |
| Average % viewed | ~47% | 75%+ (100%+ means people loop it) |
| Length | 50 s | 30-38 s |

## 8. Craft rules that stay
- Two-line top text on every shot (white setup line, yellow keyword), inside the safe area.
- Nothing important below 76% of the height or under the right-hand buttons (x > 85%, y 45-80%).
- Real pauses after the big beats; music about 12-14 LU under the voice; no fade at the end (the loop).
- Every turn fact sourced, the citation on screen, plus "a link, not proof" where it's an association.
- No spot-reduction claims, no guaranteed results, a safety note in the description, "not made for kids",
  and the altered/synthetic content box ticked.

## Script rules (learned on #2 v2)
1. **Open a loop in the first line and close it late.** Make a claim that sounds wrong ("your belly can shrink
   before your scale moves"), ask "why?", and answer it at about 60-70 % of the runtime.
2. **Give the video a counter as its spine** (Day 1 → 7 → 14 → 21 → 30). Land a new step every 3-5 s, and show a
   visible change at each one.
3. **Re-hook with a question every few seconds:** "Why?", "Doing crunches?", "Here's why:", "Ready?"
4. **Hold the payoff back:** show a placeholder ("?"), then reveal it on the word, with a flash and an impact.
5. **End mid-sentence into the opening line**, so the replay feels like one continuous thought.
6. **Ask for something easy with a reason:** "follow, and see what 30 days can do"; on screen, "comment your daily
   steps" (a number anyone can type).
7. **Score the hook before voicing it** (`.claude/skills/yt-script/hookscore.py`): aim for 70+.
8. **Check every voiced line with unprompted Whisper.** Reword anything it mishears ("Crunches?" was heard as
   "crunch is"; "Doing crunches?" comes through clean).

## Picture rules (learned on #2 v3, watching it as a viewer)
1. **Hook with a picture, not just words:** something moves big in the first 0.5 s (a slam push-in on the subject).
2. **Cut every 1-3 s**; punch-in on key words; never hold a wide shot for more than 2 s.
3. **Keep a progress device on screen all the time** (DAY N/30 plus a bar), in a corner, never over the face.
4. **Word-by-word captions** (the current word highlighted), not paraphrased headlines.
5. **Show the change big and close** (profile torso), and drive it from one clock so it never jumps backward.
6. **Re-hook with a twist at the midpoint** ("The scale? Barely moved. But look inside."), with a visual mode switch (X-ray).
7. **The payoff lands on the word**, big; no empty "Ready?" shot before it.
8. **End by teasing the next episode:** "follow for 30 days of ___".
9. **Motion must be smooth, or viewers read it as a shaky video and swipe.** Before rendering, measure the head
   motion over a walking shot: the biggest move in one frame should be under 1 cm, the bob 3-4 cm, and the planted
   foot should slide less than 1 cm.
10. **Open on the channel's most distinctive image** (the X-ray), not a generic gym shot; snap to normal on Day 1.
11. **End mid-thought into the first line** ("...and be honest:" → "Can you do 100 squats a day?") so replays feel
    seamless and push average viewed past 100%.
