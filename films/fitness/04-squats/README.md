# 30days Club #4: 100 squats a day for 30 days

Built from the owner's brief, with the health claims corrected to match the sources (see `script.json` facts):
"control" became "may predict"; "directly linked" became "linked" (Steves 2015: 324 women twins); "strengthens the
tendons" became "good form builds the muscles that protect them" (Hartmann 2013); "pulls sugar right out of your
bloodstream" became "muscle is where most blood sugar gets used" (DeFronzo 1981); the unsourced Day 30 promise
("posture locks in, noticeably tighter") became the on-screen payoff: "25 reps... to 100". "Day thirty" was misheard
by Whisper in three readings; "And on day thirty?" is clean.

Brief rules: no day badge in the hook (it appears at 4.4 s with Day 1); he squats in every shot (Day 1 shakes, then
drops to a knee); there are no static cards (the study plays as small chips over the running X-ray); captions sit at
65 % of the height and switch off for the last 2.4 s; the outro card is alone; there's a 0.45 s audio tail;
"Illustration · results vary" appears only on the reveal; music builds, cuts out before "thirty", then drops.

Rebuild: `prosody_voice.py . voice.json` → Whisper words (unprompted) → `build_audio.py` →
`node render.js scene_short4.js pic.mp4` → `python3 finish.py pic.mp4`. Pose: `squat()` in `three3d/athlete.js`.

## v2: X-ray hook and loop ending
- **Frame 0 is the X-ray:** the blue glass body, glowing red quads and glutes, and a dashed line from the legs to a brain that
  pulses on "brain". It snaps back to normal skin with a flash on "Day 1". This is the channel's most distinctive image, and it
  used to first appear at 15 s.
- **The loop:** the last line ends "...subscribe for 30 days of planks... and be honest:", which runs straight into the
  opening "Can you do a hundred squats a day?" on replay. The tail is 0.3 s (was 0.45 s), so the seam stays tight but
  nothing clips. Lines 1-7 kept their timing (max shift 0.03 s).
