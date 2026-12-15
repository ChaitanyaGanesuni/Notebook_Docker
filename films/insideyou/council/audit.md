# Audience audit: Inside You #1, "Energy drink at midnight"

Role: audience auditor (devil's advocate). Every point is a reason someone swipes away or the
channel stalls, and each one comes with a fix. Read before this audit: `FORMAT.md`, `voice-insideyou.md`,
`research/ideas.md`, `research/swipe_report.txt`, `research/production_route.md`,
`01-energy-drink/script.json`, `01-energy-drink/draw_scenes.py`, `council/01_contact_sheet_v1.jpg`,
`council/01_scenes3-4_v2.jpg`. Competitor numbers come from `research/competitor_collected.json`
plus fresh `yt-dlp` metadata pulls (public data, 2026-12-15).

---

## 0. The finding that changes the brief: our evidence is long-form, not Shorts

`FORMAT.md` justifies the whole format with "Your Organs When You..." outliers. I checked them.
**They are horizontal long-form videos, not Shorts:**

| Video | Views | Length | Frame |
| --- | --- | --- | --- |
| CasiCreativo "Your Organs During Pregnancy" | 16.5M | 142 s | 1920x1080 |
| CasiCreativo "Your Organs When You Walk 10,000 Steps" | 11.3M | 329 s | 3840x2160 |
| Organ Drama "Your Organs When You Hold Your Pee" | 721k | 278 s | 1920x1080 |
| IHA "What Energy Drinks Really Do to Your Body" | 3.26M | 1,283 s (21 min) | long-form |
| IHA "How Harmful Is It to Pop Your Knuckles?" | 1.8M | 515 s | long-form |

Here is how the **same channels' vertical Shorts** do:

- **CasiCreativo English** (777k subs): Shorts at 39-55 s get 38k-457k views. The best is "Red Meat"
  (40 s, 457k). Others: "French Fries or Baked Sweet Potato" 179k, "Probiotics and Prebiotics" 70k,
  "Fasting for 36 hours" 61k, "The Heart can't say NO" 55k, "Latte or Cortado?" 38k. That is about
  0.05-0.6 views per subscriber per Short.
- **Organ Drama** (18.8k subs, the closest to our size): 9 recent Shorts, all about 57 s, 720x1280,
  **32 to 1,887 views each**. Their 721k hit is long-form.
- Search listings for "your liver talking" Shorts are full of AI-cartoon clones with **4-114 views**
  ("Your Liver Is Talking to You", "My Liver Has Had Enough!", "What an Energy Drink REALLY Does...").

**What it means:** "Your Organs When You..." is proven as a *long-form story* format. In Shorts the
proven version is CasiCreativo's: 40 s, a single gag between characters, and a 1-4 word title. The
talking-organ Short is a crowded, low-view space. Our edge has to be the clock and the turn, not
the talking organ itself.
**Fix:** treat the first 6 Shorts as an experiment, not a sure bet (see section 4). Say this in the GATE notes.
Plan a 2-4 minute long-form "Your Organs When You Drink an Energy Drink at Midnight" built from
the same art once 3-4 Shorts exist, because that is where the cited demand actually lives.
(Organ Drama's long-form energy drink video already has 206k, so the topic pulls.)

---

## 1. The 5 biggest risks for Short #1 as it stands

### Risk 1: the hook takes 3.4 s, and the stakes come at about 4-7 s
Line 1 is 10 words (about 3.4 s at Clover's pace) and ends on "I'm your liver", which is who's talking,
not why to care. The stakes ("half of it is still in you") arrive in line 2, at about 4-7 s. Most
swipe decisions happen in the first 1-2 s. Worse, the hook text in `script.json` is
`["ENERGY DRINK", "AT MIDNIGHT"]`, **the same words as the voice**. That breaks FORMAT rule 1
("the on-screen hook text uses different words from the voice"), so the eye gets nothing new.
**Fix:**
- Voice, line 1: "Midnight energy drink? At 5 AM, half of it's still in you." (11 words, and the
  stakes are inside 2 s.) Line 2: "I'm your liver. And I'm still on shift."
- Top text: `5 AM:` / `STILL IN YOU` (yellow box on line 2), or `YOU WON'T` / `SLEEP. HERE'S WHY`.
  Never repeat the voice.
- The liver needs a label on frame 1 (a small "YOUR LIVER" tag pointing at it). At feed size a
  brown blob is not obviously a liver.

### Risk 2: pacing, as it is 40 s with "half" said 3 times and a 6.6 s turn
By my word count the script is 110 words, about **38-40 s**, at the very top of the 25-40 s window
(the format line in `script.json` promises 30-35 s). "Half" is the hit word 3 times (lines 2, 5, 7),
"5 AM" is said twice, and "50%" is shown twice (the scene 2 stamp and the scene 5 gauge). Line 6, the turn,
is 19 words (about 6.6 s) with no time stamp and no clock jump. It is the slowest beat, and it sits
where retention is already falling. It also undersells itself: "a big dose 6 hours before bed"
sounds like a lecture, and it leaves out the best part of the study, which is in `facts` but not
in the script: **people lost the sleep and didn't notice** (Drake 2013).
**Fix:** cut to about 85-90 words / about 30 s.
- Cut line 5's "Caffeine takes about 5 hours just to drop by half" (line 2 already landed it). Keep "3 AM. Still going." as a 1.5 s beat.
- Turn (line 6, about 12 words): "Turns out: even 6 hours before bed, it stole an hour of sleep.
  And people didn't notice." The on-screen stamp stays `-1 HOUR`. Add a second stamp `DIDN'T NOTICE` on "notice".
  (Dose hedge: the study used 400 mg, so the description should say "a big dose, about 2 cans' worth",
  per the FDA note. Don't say "one can".)
- Line 7: "5 AM. Alarm in 2 hours." Drop "Half of it. Still here." (the third repeat).

### Risk 3: visual clarity at phone size, with red on red and every scene looking the same
On the contact sheet at 1/4 size, all 8 scenes are the same maroon liver on the same magenta bokeh.
The liver's brown-red sits very close in hue to the background, so it separates only by its rim light.
The clock story (midnight, then 1 AM, 3 AM, 5 AM) is **not visible in the picture at all**. Only the
badge says the time. And "you" never appears, even though the voice profile says the viewer is the
protagonist.
**Fix:**
- Map the background hue to the clock: midnight is deep navy/indigo, 1-3 AM is violet, 5 AM turns to a
  dawn orange-pink. Use `body_bg`'s `night` parameter for hue, not only brightness. The liver then
  pops against blue at the start, and the loop still works because scene 8 goes back to navy.
- Add a small "you" inset (a circle top-right under the badge, or a 0.5 s cut-away): a person in
  bed with wide-open eyes and the phone glow. Show it at 1 AM and 5 AM. That's the relatable stake.
- Make the liver bigger (`LS` 1.22 to about 1.5 in the face beats) so the face is about 30% of frame width.
  Emotion reads from eyes and mouth, and at feed size they are small now.

### Risk 4: the loop seam is visible, and the end card breaks it
- The can position jumps. Scene 8 ends with the can at `y = -400 + 160 = -240` (still mostly above the
  frame), and scene 1 starts with the can already at about y 185 (k is about 0.45 at t = 0). On replay, the can teleports.
- The tense breaks: "...you'll reach for another can... / You drank an energy drink at midnight."
  The future tense, then the past, sounds like two sentences and not one loop.
- FORMAT says to put "Which organ next? Comment." in the last 1 s. Any end card kills a seamless loop.
- The top hook text pops in at frame 1 of the replay, which tells people the video restarted.
**Fix:** end scene 8 on the exact frame-1 can position and liver pose (shock, arms up). End the
voice on "And it's midnight. You open another can..." so that it runs into "Midnight energy drink?"
(with the new hook) as one thought. Move the comment prompt to the pinned comment only. Let the hook
text slide in over 4 frames rather than cut in.

### Risk 5: title and packaging, which point at the wrong organ and use the wrong length for Shorts
"Energy Drink at Midnight: Your Liver at 5 AM" (44 chars). Three problems:
1. "Your liver at 5 AM" makes people expect **liver damage**, but the Short is about **your sleep**.
   That gap between promise and payoff makes people swipe away and feel cheated.
2. Shorts in this niche that work use 1-4 word titles (CasiCreativo: "Red Meat", "Latte or Cortado?").
   In the feed, the title is small text over the bottom of the video, and what it does there is
   *search*. People search "energy drink before bed" and "caffeine sleep", not "liver 5 AM".
3. The liver as narrator of a sleep story is a stretch. The liver doesn't get tired from you being awake.
   It works because "I'm the one doing the work" is said out loud. Keep that line.
**Fix:** title "Energy Drink at Midnight? Half Is Still In You at 5 AM" (54 chars), or shorter for the
feed: "Midnight Energy Drink: 5 AM Reality". Description, line 1: "What happens to caffeine in your body
after a midnight energy drink." That catches the search phrasing. Hashtags: #caffeine #sleep #humanbody #Shorts.

---

## 2. Frame-by-frame critique of the contact sheet (v1) and the scene 3-4 fix (v2)

Canvas is 1440x2560. Captions burn in at 68% (y about 1741). The clock badge sits top-left, the
series badge top-right, and the hook text sits at 13-23% on scene 1. On mobile, the Shorts UI also
covers the right edge (like/comment rail, about the right 12% from about 50% height down) and the bottom 20-25%
(title, channel, music).

| # | What reads at 1/4 size | What doesn't | Fix |
| --- | --- | --- | --- |
| 1 (12:00 AM) | The lime can with its bolt, the smug face | Nothing says "midnight" or "liver". The arm holding the can hides the can's top. Background is the same as 7 others. | Navy background, a moon or phone-glow light from the side, a "YOUR LIVER" tag, and a can held lower so the bolt is clear of the top text block (which ends at 23%). |
| 2 (5:00 AM) | **Best frame.** "50%" stamp, the ringing clock, a sweating tired face. | "STILL IN YOU" sub-line is small but fine. | Dawn-orange background so the jump to 5 AM is felt. Keep it. |
| 3 (12:20 AM) v1 | The vessel with green orbs | The "BRAIN SIGNAL / I'M TIRED" card is covered by the liver's hand and the red X. Unreadable. | v2 fixes the overlap, but "SIGNAL TO YOUR BRAIN" at 46 px is still unreadable on a phone. Replace with a small brain icon with "Zzz" and the red X, and make "I'M TIRED" bigger. Words should be the backup, not the carrier. |
| 4 (1:00 AM) v2 | The vessel, the sweat, wide eyes | **The arms.** Both arms cross the lower face horizontally like a bar or moustache. They hide the mouth (while it is talking), and the hands hold nothing, while the orbs drift past on the right. It reads as "gagging" or "covering its mouth", not "working". | One arm raised into the vessel plucking an orb, the other hand crushing an orb into sparkles at chest height, away from the mouth. Mouth visible. Add a small "+1" or a cog/hammer gag if you want "work" to read instantly. |
| 5 (3:00 AM) | Gauge at 50%, tired face | It repeats scene 2's 50%, so the viewer has seen this already. The gauge at x 1045-1235 and its "CAFFEINE" label (y about 1590) run into the like/comment rail. | Cut the gauge, or show it at about 70% ("still most of it at 3 AM") so it adds information. Move it left of x 1150. |
| 6 (turn) | "-1 HOUR OF SLEEP" stamp, arms-up shock | The source line is at y 1700 (66%), right on top of the caption band (68%). They will collide. Background is the same as the others, so the "hush" has no visual change. | Move the source line to about 60% or up under the stamp. Hard colour change for the turn (desaturate to grey-blue, or a spotlight) so it *looks* like the turn. Add the "DIDN'T NOTICE" second stamp. |
| 7 (5:00 AM) | Clock, "2 HRS TILL THE ALARM", "dead" face | Same clock prop and the same composition as scene 2, so scene 7 feels like a repeat of scene 2. | Change the prop: a phone alarm screen "7:00 AM" with the snooze button, or the "you" inset slapping the alarm. Dawn light is brighter than scene 2. |
| 8 (loop) | Arms-up shock, big eyes | There's no can in frame (it's at y -240), so the payoff "another can" isn't seen. Scene 1's opening pose and can position don't match. | End on scene 1's frame 0, with the can at the same place and the same pose (see Risk 4). |

**Composition across the sheet:**
- **Empty space**: the liver lives at about 40-62% of the height. Above it, 0-27% is badges and hook (fine).
  Below it, 66-100% is captions and then about 25% of plain bokeh. The bottom is covered by the Shorts UI
  anyway, so don't fill it. But the action band is therefore only about 35% of the frame, and the liver
  uses about half its width. **Scale the character up and crop tighter** instead of leaving side bokeh.
- **Character size** jumps: scene 3 is 0.85 at y 1520, the rest are 1.05-1.22. That's fine as a cut
  rhythm, but make the smallest still about 1.1.
- **Colour sameness** is the biggest visual problem: 8 scenes, 1 palette. The time-of-night
  colour arc (Risk 3) fixes it and tells the story for free.
- **Shape sameness**: every scene is "liver centre, prop on the right". Change sides: put the prop on the
  left in 3 and 5, and do a close-up face punch in 2 and 7.

---

## 3. Are the format bible's choices right?

**Series name "Inside You, Minute by Minute": keep the badge, drop the subtitle.**
Viewers never see a series name in the feed. They see the badge `INSIDE YOU · #N`, which is fine (the
"#" invites "what was #1?" binging). But "Minute by Minute" is wrong for #1 (the clock jumps by hours)
and doesn't fit about half of `ideas.md`: knuckles, gum, the brain's energy bill, 100,000 heartbeats and a new
skeleton every 10 years have no timeline. A name that the ideas break will force bad scripts
or get ignored. Use the clock as a *device* when the topic has time in it, not as a rule.

**A single narrator voice, "Clover": the most serious concern after section 0.**
- Competitors who win run on **conflict between characters**: CasiCreativo's Brain vs Liver, "The
  Heart can't say NO", Organ Drama's cast. A monologue has no one to argue with. Our
  replacement for conflict is "organ vs. you", which works only if "you" appears (Risk 3 inset)
  and the organ talks back at you ("Rude.").
- A youthful, female cartoon voice on a brown liver, and then the *same* voice on a brain, knuckle,
  bladder and heart, makes every organ the same character. And together with cartoon art and a
  channel history that includes a nursery song, it raises the risk that YouTube's classifier and
  viewers read it as **kids' content**, which is the opposite of the 16-30 target. Being marked
  "made for kids" ends comments and the subscribe flow.
- **Budget**: 1,480 ElevenLabs credits until 10 Jan. With about 550 characters a Short on a flash
  model (about 0.5 credits per char), that's about 275 credits, so **about 5 takes in total** before
  the reset. "3 a week" from now to 10 Jan is about 9 Shorts. **The posting plan cannot be voiced with this budget.**
  And "one take, no retries" means shipping every mispronounced "12:20".
- **Fix:** one narrator voice is defensible for brand and budget. Test Clover against a drier,
  older voice (Callum, or a 25-35 sarcastic voice) on line 1 only (about 60 chars each, about 30 credits) before
  committing. Keep the voice the same across Shorts but change the *organ's attitude*. Write "spoken"
  numbers out to avoid retakes ("twelve twenty" is already done). Plan 2 Shorts a week until 10 Jan,
  then 3.

**Length 25-40 s: right in principle, but aim for 28-34 s.**
CasiCreativo's best Shorts are 39-41 s ("Red Meat" 40 s, 457k). IHA's Shorts run 27-86 s. Organ
Drama's 57 s Shorts flop (32-1,887 views), so long is no protection. The issue is that our
script sits at about 40 s, the ceiling, with repeated content. A Short that loops needs to be short
enough to replay. Cap at about 90 words.

**3 a week at 18:30 ET: the cadence is right but ambitious; the time slot barely matters.**
- There is no evidence in the repo for 18:30 ET. Shorts are served by the feed for days, not by
  subscriber notifications (16 subs). The upload hour is a minor factor. An English cartoon channel's
  audience is likely as much India, the Philippines and the UK as the US. Pick a fixed time for
  your own consistency and check Studio's "When your viewers are on YouTube" after about 10 Shorts.
- 3 a week is a capacity risk: every Short needs new drawing code (`draw_scenes.py` is 180 lines for
  #1, and the knuckle, brain and bladder characters don't exist yet in `organs.py`), plus the voice budget above.
  A missed week after a relaunch repeats the old channel's 9-month silence. **Commit to 2 a week that
  you will keep**, and go to 3 once the organ library and budget allow.

---

## 4. Retention prediction (with honest uncertainty) and what to measure

**Baseline:** 16 subs, with the old Shorts at about 700 views each. Comparable small channels' organ Shorts get
32-1,900 views. Brand-new Shorts get a test batch of a few hundred feed impressions. Then the
"viewed vs swiped" figure decides if more come.

| Metric (48 h) | As it stands (v1 script) | With fixes 1-5 | Confidence |
| --- | --- | --- | --- |
| Views | 150-1,500 | 300-5,000 (with a small chance, about 10%, of a 10k+ breakout) | Low. Shorts distribution is high-variance. |
| Viewed vs swiped away | 50-65% | 62-75% | Medium |
| Average % viewed | 55-80% of about 39 s | 75-100%+ of about 30 s (above 100% means it loops) | Medium-low |
| Subs per 1,000 views | 1-3 | 2-6 | Low |

**Where I expect the drops (v1):**
1. **0-2 s**: a generic liver on a generic background. The biggest single loss.
2. **About 3.5 s**: the pause after "I'm your liver" before any stakes.
3. **About 8 s**: "Rewind. 12:20." A backwards time jump in a 40 s Short confuses some viewers.
4. **About 23-30 s**: the long turn sentence (6.6 s). The second-biggest dip.
5. **About 35-40 s**: "So tonight you'll be tired" is a soft ending, so fewer people replay.

**What to measure and how:**
- In Studio, after 48 h: **viewed vs swiped away** (aim above 65% for a new channel; 70%+ is excellent),
  **average % viewed** and the **retention curve**. Export the curve and run `yt-retention` on it. Mark the
  timestamps above and check whether the drops land there.
- **Above 100% average viewed** is the loop test. If the curve's last point is below about 60%, the
  loop isn't working.
- **Subs per 1,000 views** and **shares** (shares mean the "wait, really?" turn landed).
- **Traffic source**: Shorts feed vs search. If search is above 20%, the title wording matters more than we think.
- **Audience geography and age**: if 13-17 dominates, or the audience is mostly outside the US, revisit the voice and the slot.
- **Experiment design**: change one thing per Short. #1 tests the clock format. #2 (knuckles) tests
  a non-clock turn. #3 tests a second voice on the same format. Decide after 6 Shorts, not after 1.
  One Short is noise.

---

## Summary of my strongest objections

1. The cited "Your Organs When..." outliers are 16:9 long-form. The same channels' Shorts get 38k-457k (CasiCreativo, 777k subs)
   and 32-1,887 (Organ Drama). The format is unproven as a Short. We need to say so and test it.
2. The hook takes 3.4 s, it ends on "I'm your liver", and the stakes come at about 4-7 s. The top text repeats the voice, which breaks our own rule 1.
3. About 40 s with "half" said 3 times, 50% shown twice, and a 19-word turn that leaves out its best fact ("they didn't notice").
4. Every scene is the same maroon liver on the same magenta. The night-to-dawn story isn't visible, and "you" never appears.
5. Scene 4's arms block the mouth and hold nothing. The scene 3 card text is too small. The source line collides with the captions.
6. The loop seam shows: the can jumps from y -240 to about 185, the tense shifts, and the end card breaks the loop.
7. The title promises liver damage, but the payoff is about sleep.
8. The voice budget (about 5 takes until 10 Jan) can't cover 3 a week. One youthful cartoon voice for every organ increases the made-for-kids risk.
9. "Minute by Minute" doesn't fit #1 or half the idea list. 18:30 ET has no evidence behind it.
