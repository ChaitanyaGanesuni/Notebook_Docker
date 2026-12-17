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
