# Day 30 Club #2: audit of v1, and what v2 changed

## Realism (frame by frame, v1)
| Flaw in v1 | Fix in v2 |
|---|---|
| Crouched walk: the stance knee stayed bent (worst in the side-tracking shots) | The pelvis height now comes from the stance leg (98.5 % of leg length), so the knee is almost straight in stance, as in a real walk |
| Feet slapped flat: no heel strike or push-off | Toe up at heel strike, heel rise and toe-down at push-off, toe clearance in swing |
| Shoulders turned with the hips | The chest counter-rotates against the pelvis |
| Mannequin hands: fingers straight and splayed | Relaxed curl (more toward the little finger, thumb in) when standing and walking |
| Arms flared out from the body | Elbows 5 cm out instead of 7, wrists in; in profile the arm sits back, off the belly |
| Head bobbed with the body | The head stays level, eyes on the path; tiny breathing sway when standing |
| Hair read as a shiny helmet | Darker, matte hair |
| Visceral fat X-ray barely visible (the layer missed the belly body) | The fat layer's centre and size are now per shot; on Day 21 it sits on the deep belly, ringed and labelled |
| Locked-off camera felt like CG | A slow handheld drift (millimetres, never a shake) |
| Far-off floor smeared in the HDRI (the CTA walk started 7 m away) | Every walk stays near the set's centre |

## Script (v1 vs v2)
v1 read like a list of tips: there was no question the viewer needed answered, so nothing held them to the end.
v2 is built for retention:
- **Open loop at 0 s:** "Your belly can shrink before your scale even moves." Then "Why?" It's answered only at
  Day 21, about 20 s in. Hook score 78 (STRONG) on `hookscore.py`; v1's hook scored 59.
- **A day counter as the spine:** Day 1, 7, 14, 21, 30. A new day lands every 3-5 s, and the belly visibly
  shrinks a notch at each one. Viewers stay to see the next notch.
- **Re-hooks:** a question every few seconds ("Why?", "Doing crunches?", "Here's why:", "Ready?").
- **The reveal is held back** until about 28 s: a "?" holds the place, then Day 30 appears on the word "thirty",
  with a flash.
- **The ending loops into the start:** "...see what 30 days can do for..." runs into "Your belly can shrink...".
- **A call to act with a reason:** follow, to see what 30 days can do. On screen: "COMMENT YOUR DAILY STEPS"
  (a number anyone can comment).
- 35.4 s, down from 38.9 s.

Every claim is sourced and hedged ("can", "results vary"). See `script.json` `facts`.

---
# v3: watched as a viewer (would I swipe?)
Verdict on v2: **swipe by 2 s.** The words were fine (the hook scored 78), but the video gave a viewer nothing to look at.

| What a viewer feels in v2 | Why | v3 fix |
|---|---|---|
| "Nothing's happening" (0-3 s) | 3 s of one wide shot, a guy walking toward me, a faint ring | Frame 0 is a slam push-in on the Day 1 belly in profile; the scale pops in on "scale"; the opener is a command, "Stop trusting your scale." |
| "Slow" | 8 cuts in 35 s (one every 4.4 s) | A cut every 1-3 s, punch-in zooms on 9 key words, 4-frame smear cuts |
| "I can't see any change" | Wide shots; Day 1 → 14 looked the same on a phone | One day clock drives the belly; profile and close shots where the silhouette shrinks |
| "How long is this?" | No progress device; the step counter vanished after 3 s | A DAY N/30 badge and progress bar on screen the whole time |
| Too much to read | Top text paraphrased the voice, plus chips, bubbles and a graph | Word-by-word captions (the current word in yellow); the top text is gone |
| The X-ray looks like yellow paint, and the head is cut off | A skin tint, a camera too close | A real X-ray look (the body turns dark glass with a blue rim; the deep fat glows and shrinks as the days run); head in frame |
| A tiny payoff | Day 1 vs 30 as small far-away figures, after a dead "Ready?" shot | No dead shot: "Day 30" lands on a "?" placeholder with a flash, both men big in profile |
| A soft ending | "Results vary, it starts with one walk" | "Comment your steps today, and follow for 30 days of dead hangs" (a reason to follow: the next episode) |
| It looks CG | Full-body wide shots, blank face | Mostly belly and torso shots, which read as more real |

v3 script (31.5 s): Stop trusting your scale. / Your belly can shrink before it even moves. Watch. / 10,000 steps a day. /
Day 3. Fast enough to talk, but not sing. / Day 7. Walk after meals. It can blunt the sugar spike. / Day 10. The
scale? Barely moved. / **But look inside.** / The deep fat around your organs can shrink, even when your weight
barely changes. / And crunches? They won't burn belly fat. Nobody burns fat from one spot. / Day 30. / Results vary.
Comment your steps today, and follow for 30 days of dead hangs.

Still a limit: it's a three.js body, not a filmed person; the face is neutral and the hair is a solid mesh.

---
# v3.1: "the walking looks like the screen is shaking" (owner's note)
Measured on 75 frames of the side-tracking shot:

| | Before | After |
|---|---|---|
| Biggest head move in one frame | 51 mm (a visible jolt at every footstep) | 6 mm |
| Jerk (sudden change of motion) | 63 mm | 2.5 mm |
| Head bob per step | 6.5 cm | 3.2 cm (a real walk is about 3-4 cm) |
| Planted foot sliding per step | about 14 cm (skating) | 0-0.4 cm |

Causes and fixes:
- **Hip height jumped at every heel strike**, because it was taken from whichever leg was planted. It's now one smooth curve
  per step: lowest when both feet are down, highest mid-stance.
- **Stride didn't match walking speed**, so the planted foot slid. Stride is now 60 % of the cycle length (1.3 m per
  cycle, about 115 steps a minute).
- **The main light followed the bobbing chest**, so shadows wobbled. It now follows at a fixed height.
- **Palms faced outward while walking** (a "shrugging" look). The forearms now twist so the palms face the thighs.
- **The camera is calmer:** a slower, smaller handheld float and gentler zoom punches.

---
# v4: owner's 6-point review
| Point | Done |
|---|---|
| 1. Day 30 payoff killed by a spoken "results vary" | The voice now says "Day thirty. The scale barely moved... but look at that waist." On screen: SAME SCALE, then a SMALLER WAIST ring. "Illustration · results vary" is small text only. (I didn't use "energy is steadier / belly fat is actually dropping": unsourced and a guaranteed result.) |
| 2. Make him actually move | He now walks in every shot, including Day 10, the X-ray, crunches, and the reveal (Day 1 and Day 30 side by side) |
| 3. Audio | Faster, punchier voice (+5-8 % speed, more pitch movement and emphasis). Music: filtered and quieter on Day 1, opening up toward Day 27; 0.4 s of silence before "thirty"; the reveal slams back on a fuller bar with extra bass. New sounds: a sci-fi scan hum under the X-ray, a buzzer on each crunches X, a pop on TALK ✓, a whoosh + impact on the reveal, a whoosh on the rewind |
| 4. First 2 s | The belly shrinks (counter 1 → 10) while the scale needle sits still, labelled STUCK; on "Watch." it rewinds ◀◀ to Day 1 |
| 5. Day 21-27 felt disconnected | "Skip the endless crunches. You can't spot-burn belly fat. That's why the walking matters." |
| 6. Safe zones / realism | Captions moved up from 69 % to 65 % of the height (they were already above the 76 % overlay line). The citations moved up from 76 % to 73 %. Day 30 toned down by 20 % (morph 0.8) |
