# 30days Club: viral growth blueprint (data, gap analysis, plan)

Built on 20 Dec 2026 from **987 public Shorts** collected by `collect.py`: 32 niche searches using YouTube's Shorts
filter, plus 9 benchmark channels (Zack D. Films, Kurzgesagt, Gravity Transformation, Muscle & Motion, Bright Side
Shorts, What If Shorts, Anatomy Lab, Fitness Anatomy 3D, Fitonomy). `@30daysclub` is the baseline. Analysis:
`analyze.py` → `data/stats.json`; our own videos: `ours_metrics.py` → `data/ours_metrics.json`.

| Tier | Shorts | Median views | Median like rate | Median title |
|---|---|---|---|---|
| **Viral** (≥ 500K) | 253 | 3,351,708 | **3.5 %** | **38 chars / 7 words** |
| Mid (5K-500K) | 322 | 28,306 | 2.2 % | 56 chars / 10 words |
| Low (< 5K) | 408 | 937 | 2.2 % | 60 chars / 11 words |
| **@30daysclub** | 4 | 875 | 1.7 % | 58 chars / 10 words |

## What this data can and can't tell us (read this first)
- **Measured:** views, likes, comments, publish date, channel, title (and its hashtags and emoji) for every Short.
- **Not measured:**
  - **Transcripts, hook wording, WPM and cut speed of other channels.** YouTube asks this environment to sign in
    before it serves captions or video, and I didn't bypass that.
  - **Duration.** It isn't on Shorts pages, and watch pages were rate-limited (HTTP 429).
  - **Descriptions.** A Shorts page sometimes carries the *next* Short's description, so they're unreliable.

  Where the plan below talks about hooks and pacing, it uses our own measured renders plus the title-level patterns.
  It doesn't invent competitor numbers. To measure those properly, export transcripts from YouTube Studio or add a
  YouTube Data API key.
- **Sampling bias:** search ranks popular videos higher, and viral videos are older (median 399 days vs 28 for low).
  Compare *patterns*, not raw view totals.

## Phase 2: what the viral tier does differently (hard numbers)

### 1. Titles are short, and they tell a story rather than a spec
| | Viral | Low | Ours |
|---|---|---|---|
| Median title length | **38 chars, 7 words** | 60 chars, 11 words | 58 chars, 10 words |
| Has a number | **35 %** | 58 % | **100 %** |
| Has an emoji | **43 %** | 37 % | 0 % |
| `#shorts` (or any hashtag) in the title | **7 %** | 44 % | 0 % ✓ |
| Question mark | 23 % | 34 % | 25 % |

Viral titles read like a scene or a story: "Saved By Belly Fat 😮" (75M), "His Incredible 30 Day Transformation 💪" (77M),
"Would Huge Muscles Block A Bullet? 🤔" (44M). Ours read like a lab report: "100 Push-Ups a Day for 30 Days: What
Happens?". Titles with an emoji were viral **29 %** of the time, against 15 % for the whole sample.

### 2. "What happens if you do X for 30 days" is saturated; transformations win
| Title format | Shorts | Median views | % viral | Median like rate |
|---|---|---|---|---|
| **Before / after / transformation / results** | 76 | **139,980** | **38 %** | 1.6 % |
| "I did / I tried" (first person) | 27 | 101,969 | 15 % | 1.7 % |
| How to / best / tips | 40 | 33,797 | 30 % | 3.4 % |
| "N days" challenge (any) | 307 | 10,238 | 15 % | 1.8 % |
| **"What happens… to your body"** ← our format | 196 | **5,616** | 16 % | 1.9 % |
| Mistake / stop / never | 78 | 1,313 | 14 % | 2.8 % |
| Myth | 28 | 2,381 | 11 % | 2.4 % |
| "Part N" series in the title | 24 | 1,328 | **4 %** | 2.0 % |

Our exact format is the most crowded one in the niche (196 of 987), and its median is a third of everyone else's
(5.6K vs 16.1K). The 3D "what happens if…" space is now full of near-identical clones.

### 3. Topics: the curiosity topics beat the exercise topics
| Topic in the title | Shorts | Median views | % viral |
|---|---|---|---|
| **Sugar** | 30 | **386,183** | **40 %** |
| **Water** | 31 | 54,183 | 35 % |
| **Abs / belly** | 34 | 60,537 | 32 % |
| Posture | 25 | 5,899 | 24 % |
| Running | 28 | 14,503 | 21 % |
| Plank | 30 | 44,138 | 20 % |
| Cold shower | 26 | 25,641 | 19 % |
| Dead hang / grip | 72 | 6,693 | 19 % |
| Push-ups | 64 | 9,448 | 17 % |
| Squats | 59 | 13,856 | **8 %** |
| Walking / steps | 27 | 8,232 | **4 %** |
| Phone / screens | 29 | 1,435 | 7 % |
| Alcohol | 25 | 2,527 | 0 % |
| Jumping jacks | 16 | 1,381 | 0 % |

Our four topics so far: push-ups (17 %), walking (4 %), dead hang (19 %), squats (8 %). Three of the four are
below-median topics.

### 4. Who owns the viral tier
**Zack D. Films** holds 69 of the 253 viral Shorts, then Kurzgesagt (42) and Gravity Transformation (13). Zack D.'s
formula, from the titles: one absurd or extreme body scenario ("Swallowed By A Whale", "Could You Survive Without
Bones?"), a stylized clean 3D look, a 3-6 word title and one emoji. His like rates run 3-7 %; the top like-rate
leaders in the whole set are his. Gravity Transformation, the closest to us (science-backed fitness), wins with
"What Happens After 30 Days of Cold Showers" (1.2M, **7.1 %** likes) and "What Happens If You Eat NOTHING for 3 Days"
(21M). Same promise as ours, but **one extreme, everyday-relatable change** rather than an exercise rep count.

### 5. Likes and comments
- **Viral like rate: 3.5 % median; ours: 1.7 %.** The like leaders are emotional or absurd payoffs (shock, awe,
  "wait, really?"), not instructions.
- Comment rate is *higher* on low-view Shorts (0.14 %) than on viral ones (0.03 %); ours is 0.31 % (friends and
  family). Comments don't make a Short go viral; likes and rewatches do.

## Phase 3: brutal gap analysis

**Why we stall:** we're making the most crowded format in the niche ("what happens if you do X for 30 days"), on
below-median topics (walking, squats, push-ups), with long spec-style titles (58 chars, always a number, no emoji),
in a semi-realistic 3D style that sits in the uncanny valley next to the stylized style that owns this niche
(Zack D.). Our production quality isn't the problem. Our hook, packaging and topic choice match the bottom of the
dataset, not the top.

| Metric | @30daysclub (measured) | Viral benchmark (measured) | Gap |
|---|---|---|---|
| Title length | 58 chars / 10 words | 38 chars / 7 words | **-35 % needed** |
| Number in title | 100 % | 35 % | numbers are optional |
| Emoji in title | 0 % | 43 % | add one, at the end |
| Hashtags in title | 0 % | 7 % | ✓ keep |
| Format | "What happens if…" (5.6K median) | before/after / transformation (140K median) | **change the frame** |
| Topics | push-ups, walking, dead hang, squats (4-19 % viral) | sugar, water, belly (32-40 % viral) | **change the topics** |
| Like rate | 1.7 % (0.8-2.4 %) | 3.5 % | needs an emotional payoff |
| Visual style | semi-realistic human, neutral face | stylized 3D (Zack D.), clean, saturated | uncanny-valley risk |
| WPM (ours only) | 166-185 | not measurable here | - |
| Seconds per cut (ours only) | 3.2 (#1-3), **5.7 (#4)** | not measurable here | #4 holds one shot for 10 s |
| Loop ending | #4 only | not measurable here | keep doing it |
| Upload volume | 4 Shorts | Zack D. alone: 69 viral entries | volume matters |

**Blind spots (things the viral tier does that we don't do at all):**
1. A **scenario or story frame** ("Saved by belly fat", "Would muscles block a bullet?") instead of an instruction.
2. **Third-person transformation** packaging: "His 30-Day Transformation 💪" (77M).
3. **One emoji** as the title's emotional tag.
4. **Everyday consumables** as topics (sugar, water, food), not reps.

## Phase 4: the plan

### Top 10 changes (ranked by expected lift; expected lift is my judgement from the tables above)
1. **Reframe the series from "What happens if you do X" to transformations and scenarios.** Keep Day 1 → Day 30 as
   the *spine* of the video, but package it as "His 30-Day ___ Transformation 😮" or as a body scenario. *Views.*
2. **Switch topics toward sugar, water, belly/abs and planks**, and away from walking, phone, alcohol and jumping
   jacks. *Views.*
3. **Titles: ≤ 40 characters, ≤ 7 words, one emoji at the end**, no hashtags, numbers only if they *are* the hook.
   *Views (CTR in the feed and search).*
4. **Open on the transformation:** Day 1 vs Day 30 side by side, or the X-ray, in the first second (done in #4).
   *Retention.*
5. **Build every script to an emotional payoff ("wait, what?"),** not an instruction. That's what the 3.5 %+ like
   leaders have in common. *Likes.*
6. **Test a stylized render mode** (toon-shaded, saturated, simplified face) against the semi-realistic one. The
   stylized look owns the viral tier, and our neutral realistic face risks the uncanny valley. *Views + retention.*
7. **Max 3 s per shot** (#4's X-ray/study section held one shot for 10 s). *Retention.*
8. **Keep the loop ending and the hidden day badge in the hook**, already in the template. *Rewatches.*
9. **No "Part N" in titles** (4 % viral). Carry the series through the brand ("30days Club"), not title numbering.
   *Views.*
10. **Volume:** 3 a week for 10 weeks before judging. The viral channels win on many shots on goal. *Everything.*

### Master script template (plug into `script.json` and `voice.json`)
```
TITLE        ≤ 40 chars, ≤ 7 words, story or scenario, 1 emoji at the end, no hashtags.
               e.g. "His 30-Day Sugar Detox 😮" / "Saved By His Abs? 🤔"
0.0-2.5 s    HOOK: one sentence, ≤ 9 words, a claim or scenario with a gap. Picture: Day 1 vs Day 30 or the X-ray
             from frame 0. No day badge.
2.5-6 s      SETUP: "Day 1." The struggle, shown (a fail beat).
6-22 s       PROGRESSION: a new day every 3 s (Day 3 / 7 / 14 / 21), one fact per beat, ≤ 3 s per shot, the body
             changing a notch each beat. One myth-flip beat (✗ → ✓).
~15 s        RE-HOOK: "But look inside." (X-ray mode switch).
22-26 s      TURN FACT: one sourced number, as chips over the running X-ray (never a box held over 2 s).
26-31 s      PAYOFF: "And on Day 30?" with the music dropout, then the reveal on the word. Small "Illustration ·
             results vary".
31-34 s      CTA + LOOP: "Comment your ___, follow for ___… and be honest:" running back into the hook line.
TARGETS      30-35 s; 165-185 WPM (our measured range); a hedge word on every health claim; every fact in
             script.json facts.
```

### Pipeline upgrades (this repo)
1. **Cut-density check.** Done in this commit: `analysis/ours_metrics.py` measures seconds per cut for every Short.
   Next: wire it into each `finish.py` and fail the build if any shot runs past 3 s.
2. **Title linter rule.** Proposed: extend `.claude/skills/yt-package/title.py` usage with the data rules (≤ 40 chars,
   ≤ 7 words, 1 emoji, no hashtags) before every upload kit is written.
3. **Stylized render mode.** Proposed: a `style: "toon"` switch in `three3d/athlete.js`:
   - a MeshToonMaterial skin;
   - an outline pass;
   - saturated grading;
   - simplified eyes and face.

   Then A/B it on one topic against the realistic mode.
4. **Topic picker.** Proposed: add the topic table above to `PLAN.md` and choose the next 15 from the winning rows.

### Next 15 videos (engineered from the winning rows; every claim to be sourced at Gate 1)
| # | Title (≤ 40 chars + emoji) | Topic row | 0-3 s hook | Engagement trigger |
|---|---|---|---|---|
| 1 | His 30-Day Sugar Detox 😮 | sugar (40 % viral) | "He quit sugar for 30 days. Watch his belly." (Day 1/30 split) | "How long could you last? Days 👇" |
| 2 | What Sugar Does Inside You 😨 | sugar | X-ray: sugar cubes falling into a glowing liver | "Guess how many cubes in one soda 👇" |
| 3 | Water vs Soda for 30 Days 🤔 | water + sugar | Two twins, one glass each, split screen | "Team water or team soda? 👇" |
| 4 | Saved By Belly Fat? 🤔 | belly (32 %) | "Could belly fat ever save your life?" (X-ray) | "Did you know this? 👇" |
| 5 | His 30-Day Plank Transformation 💪 | plank (20 %) | Day 1 shaking at 0:20 vs Day 30 at 3:00 | "Comment your plank time" |
| 6 | 30 Days of Cold Showers 🥶 | cold shower | First icy blast, X-ray of shivering muscles | "Could you do it? Yes / no 👇" |
| 7 | What 2 Litres of Water Does 💧 | water (35 %) | Brain X-ray: dehydrated vs hydrated | "How much do you drink a day? 👇" |
| 8 | Your Abs Are Already There 😮 | abs | X-ray strips the fat layer and shows the six-pack | "Did you know? 👇" |
| 9 | His 30-Day Abs Transformation 💪 | abs | Belly Day 1 vs Day 30 split | "Day 1 or Day 30? 👇" |
| 10 | Could Muscles Stop a Car? 🤔 | scenario (Zack D. pattern) | Slow-mo car vs X-ray muscles | "What should we test next? 👇" |
| 11 | What Fasting Does Inside You 😮 | food (Gravity's 21M topic) | X-ray: fat stores lighting up as fuel | "Longest you've gone without food? 👇" |
| 12 | Eating Only Fruit for 30 Days 🍉 | food | Fridge full of fruit, then Day 1 | "Would you try it? 👇" |
| 13 | Plank vs Crunches for 30 Days 🤔 | plank + vs | Split screen, two bodies | "Which one do you do? 👇" |
| 14 | Why Your Posture Is Lying 😨 | posture (24 %) | X-ray spine curving forward | "Fix your posture now and comment ✅" |
| 15 | His 30-Day Running Transformation 🏃 | running (21 %) | Day 1 gasping at 1 km vs Day 30 at 5 km | "Your best 5K time? 👇" |

Each still goes through the house rules: a sourced turn fact on screen, hedged claims, a safety note, and "not made
for kids".
