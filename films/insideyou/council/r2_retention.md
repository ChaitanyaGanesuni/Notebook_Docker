# R2 retention: what winning body Shorts do second by second that Short #1 doesn't

Role: hook & retention researcher, council round 2 (16 Dec 2026). I edited no shared file and spent no credits.
Scratch work, scripts and raw numbers are in `/tmp/claude-0/s/363911642875/scratchpad/r2_retention/`.

## 0. What I could and could not measure (read this first)

- **Today YouTube blocked every new yt-dlp call, downloads and searches alike.** `-f "worst[ext=mp4]"` returned
  "Sign in to confirm you're not a bot" or "Failed to extract any player response" for all 6 target Shorts
  (PV8jMqqW088, Rzu4ZNnaTb8, NXwk37EndSA, 6ywK1XyqP9I, S_h5egCmb5w, L3dWfPW-bP8). A flat `ytsearch` gave HTTP 403.
  I retried politely: one attempt per video per round, with 5 minutes between rounds. I used no cookies, no other
  player clients and no mirrors. Storyboard sprites also returned 403. Retry script:
  `scratchpad/r2_retention/scripts/retry_dl.sh`. Logs: `scratchpad/r2_retention/dl/log_*.txt`.
- **So no competitor video was downloaded, and I could not measure their cuts per second.** The cut and visual
  columns below are measured on **our** files only. For competitors, I used:
  - the round-1 metadata (514 Shorts, 31 channels: views, duration, channel medians);
  - the 4 auto-caption files round 1 obtained, which have **word-level timestamps**. Two are animated-organ hits
    (Health Manager, Low Poly) and two are narrated body-fact hits (Luke Davidson, Dr. Panzner);
  - the public cover frames (`i.ytimg.com/vi/ID/oardefault.jpg`) of 13 Shorts
    (`scratchpad/r2_retention/covers.jpg`).
- Our three files were measured directly: ffmpeg scene scores for every frame, faster-whisper `small.en` word
  timings, `silencedetect` on the narration stems, 2 fps contact sheets, and frame 0 vs the last frame.

## 1. The outlier set (≥5x their channel's median, ≤60 s, animated or faceless body explainers)

Ranked with `.claude/skills/yt-viral/swipe.py` on the round-1 collection, plus round 1's table. I removed
"Dr Karan Rajan" (a re-upload channel with about 100 views per video, which is noise).

| # | Short (id) | Channel | Views | x median | Len | Style | Transcript? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | What is Stage 1 of Labor? (6ywK1XyqP9I) | Nucleus Medical Media | 21.4M | 275x | 51 s | 3D medical animation | no |
| 2 | What Really Happens When You Throw Up? (PV8jMqqW088) | Health Manager | 9.56M | 137-151x | 32 s | 2D cartoon organs, dialogue | **yes** |
| 3 | What Happens If You Don't Sleep for 11 Days? (L3dWfPW-bP8) | Insight Fusion | 2.15M | 72-76x | 38 s | AI-animated face, time jumps | no |
| 4 | 1 Minute Biology Quiz: Cell Structure (w95xAmvZitc) | Nucleus | 993k | 12.8x | 44 s | 3D, quiz | no |
| 5 | How Does an IUD Prevent Pregnancy? (o97gpxFH00Y) | Nucleus | 945k | 12.2x | 59 s | 3D medical | no |
| 6 | What Happens When You Don't Get Enough Sleep (kD69JtvPXwY) | Luke Davidson Facts | 622k | 12x | 41 s | faceless VO over split screen | **yes** |
| 7 | Why You Get Sleep Paralysis/Sleepwalk (Rzu4ZNnaTb8) | Low Poly Shorts | 18.2M | 5-11x | 39 s | 3D low-poly brain character | **yes** |
| 8 | WTF is brain freeze?? (NXwk37EndSA) | Smart Nonsense | 3.85M | 10x | 57 s | 2D cartoon brain, karaoke captions | no |
| 9 | Red Meat (S_h5egCmb5w) | CasiCreativo English | 457k | 8.3x | 40 s | 2D organ characters, gag | no |
| 10 | What is a CABG? (QWmn8UTnAlY) | Nucleus | 508k | 6.5x | 35 s | 3D medical | no |
| 11 | Only the best for the Baby (RF9D3-dphwQ) | CasiCreativo English | 283k | 5.1x | 42 s | 2D organ characters | no |
| 12 | Hidden Dangers of the Celsius Energy Drink (mFC2eapbXNc) | Dr. Tyler Panzner | 2.87M | ~2,400x | 60 s | talking head (same topic as ours) | **yes** |
| 13 | What If You Stopped Sleeping (pb1Pbz6hthU) | Facts' Mine | 19.7M | 8x | 52 s | live action, time jumps | no |
| Controls | Organ Drama (8 Shorts, 57 s, ≈1x), 3D Poly Films "Hold a sneeze" (2.0x, 38 s), Danno Cal "Why do we yawn" (1.2x, 54 s) | | | | | | |

## 2. Us vs them, measured

Competitor timings come from caption word starts. Ours come from whisper word starts; both are accurate to about
±0.1 s. A "pause" is a word-to-word start gap of more than 0.6 s. "Set" means a change of background or scene.

| Metric | Health Manager (2D organs, 32 s) | Low Poly (3D organ, 39 s) | Luke Davidson (41 s) | Panzner (60 s) | **Ours: Tom (01)** | **Ours: Michael** | **Ours: Puck** |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Length | 32.0 | 39.0 | 41.0 | 60.0 | 29.2 | **31.1** | **26.1** |
| First spoken word | 2.08 s (2 s of music + action first) | 0.00 s | 0.10 s | 0.04 s | ~0.25 s | ~0.25 s | ~0.25 s |
| Words per minute (speech span) | 206 | 204 | 202 | 194 | 180 | **179** | **214** |
| Words in the first 3 s / 5 s | 4 / 17 | 10 / 17 | 10 / 15 | 7 / 10 | 6 / 15 | 7 / 17 | 9 / 20 |
| Pauses over 0.6 s, per 10 s | 2.2 | 1.5 | 1.5 | 2.5 | 5.5 | **4.5** | **3.8** |
| Time lost to those pauses (each minus 0.3 s) | 4.3 s (13%) | 2.4 s (6%) | 2.5 s (6%) | 7.7 s (13%) | 8.5 s (29%) | **7.8 s (25%)** | **4.4 s (17%)** |
| Voice-stem silence ≥0.25 s (`silencedetect`, -40 dB) | n/a | n/a | n/a | n/a | 2.9 s | **6.3 s (20%)** | **3.4 s (13%)** |
| Words per sentence | 5.2 (dialogue) | 21.3 | 13.6 | 13.7 | 4.7 | 4.3 | 6.5 |
| Hard cuts (ffmpeg `gt(scene,0.3)`) | not measurable (blocked) | n/m | n/m | n/m | **0** (max scene score 0.14) | **0** (max 0.16) | **0** (max 0.18) |
| Visual change rate | speaker changes at 6.4, 7.8, 11.9, 13.8, 16.6, 17.9, 19.2, 21.0, 25.7 s: one every ~2.4 s after 6.4 s | n/m | n/m | n/m | 6 sets in 29 s | 6 sets, one every 5.2 s | 6 sets, one every 4.4 s |
| Longest stretch on one set | n/m | n/m | n/m | n/m | ~7 s | **7.7 s (0-7.7) and 7.5 s (16.0-23.5)** | **6.4 s (0-6.4) and 6.5 s (13.3-19.8)** |
| Time spent in blurred transitions | n/m | n/m | n/m | n/m | ~3.4 s | ~3.4 s (4 whips, 3 pushes, 1 dissolve) | ~3.4 s (**13%**) |
| First on-screen text | cover: single word "OPEN" | cover: small lowercase "dream engine running" | — | — | top text by 0.1 s | top text by 0.1 s, caption 0.25 s | same |
| Caption style | 1 word, white, black outline, about 70% height | 2-3 words, small, yellow | — | — | 2-3 words, caps, yellow key word, 68% height, timed by letter share (median 0.11 s off the voice) | same, median 0.14 s off (28 of 85 words more than 0.2 s off) | same, median 0.10 s off |
| Ending | zoom out to the human: doctor names the condition | vivid image, hard stop | stakes statistic | share CTA, cut mid-sentence | loop | loop; **0.89 s with no voice** across the seam | loop; **0.89 s with no voice** across the seam |
| Frame 0 vs last frame | — | — | — | — | — | pixel-matched (good) | pixel-matched (good) |

Notes on the table:
- All four measured winners speak at **194-206 wpm** with few pauses. Michael is the slowest of the seven; Puck is
  the only one of ours inside or above the winners' range.
- Our 0 hard cuts is literal. Every change of scene is a whip, push or dissolve, and the strongest frame-to-frame
  change in the whole Short scores 0.18, below ffmpeg's usual 0.3 cut line. To the eye, our Short is one long
  shot of a liver in the middle of the frame, with the background changing colour about 5 times.
- Cover frames (13 Shorts): the winners show a character **mid-action** filling 50-100% of the frame
  (Health Manager's stomach peering into the gut, Smart Nonsense's brain cross-section with veins, CasiCreativo's
  heart over a steaming bowl). Their captions are small (1 word, or 2-3 small words). The only cover with a giant
  headline ("GROWL") is the **control**, Organ Drama, at about 1x. Our liver is about 85% of the frame width at
  frame 0, which is fine. But it is **posed**: smiling, with the can held up, and frames 0-2 s barely change
  (frame-difference scores of 8-9 against 20-110 elsewhere).

## 3. The five biggest gaps, ranked by likely effect on viewed-vs-swiped (VVS) and average % viewed (APV)

### Gap 1: dead air and slow pace (Michael especially). Effect: APV, high; VVS, medium
**Evidence.** The winners average 1.5-2.5 pauses over 0.6 s per 10 s. Michael has 4.5 and Puck 3.8. Michael's
voice is silent for 6.3 of 31.1 s (20%), and 179 wpm is 13% slower than the slowest measured winner. Most of the gap
is built in: `GAP = {1: 0.30, 2: 0.42, 3: 0.32, 4: 0.36, 5: 0.28, 6: 0.44, 7: 0.36}` adds 2.48 s of fixed
silence between lines. Kokoro adds more after "?", "." and ":" inside lines; the script has 14 sentence stops in
8 lines.
**Fix.** In `tools/kokoro_voice.py`:
- set `GAP` to 0.12-0.18 s on every line, except 0.30 before the turn (line 5) and after "notice" (line 6);
- for Michael, raise `SPEED` by about 0.06 per line (1.04 becomes 1.10, and so on);
- in `script.json`, add `kokoro_spoken` variants that join clipped fragments with commas ("One A M, wide awake,
  I'm on the night shift…"; "Five A M, alarm in two hours…") so Kokoro doesn't add a full stop pause.
**Target.** 195-210 wpm and at most 2.5 pauses per 10 s. For Michael that gives about 27 s. Facts are unchanged.

### Gap 2: the first 6-8 seconds are one shot, posed, then a blur. Effect: VVS, high
**Evidence.**
- Frames 0-2.0 s have the lowest frame-to-frame change in the video.
- The first change of set comes at 6.5 s (Puck) or 7.8 s (Michael), after the identity line, and it is a 0.36 s
  whip blur (visible at 6.5 s and 9.5 s on the contact sheet).
- Low Poly speaks the mechanism at 0.00 s. Health Manager instead spends 2 s on **action** (organs moving, no
  words), then its speakers change every ~2.4 s.
- Round 1's frame-0 rule (the organ mid-reaction, never posing) is not yet met.

**Fix.**
- In `01-energy-drink/draw_scenes.py`, change `s01`/`midnight_frame`: at 0.00 the tab is already cracking (squash
  on `crack_sq`, fizz spray, eyes snapping wide). Delay the smile until "half".
- In `script.json`, split line 1 into two shots at "By 5 AM" (same words, an `"in": {"type":"cut"}` close-up of the
  face and the ~50% stamp). That gives a **hard visual change at about 1.8 s**.
- Make line 2 ("I'm your liver…") a cut to a new framing (side-on, receipt prop) instead of `push`.

This gives 3 visual states in the first 6 s instead of 1.

### Gap 3: the turn sits on the most static stretch in the video. Effect: APV, high (the mid-video sag)
**Evidence.** Lines 5-6 (the sleep study and "didn't notice") share one dark set, one pose and one clipboard prop
for 6.5 s (Puck, 13.3-19.8 s) or 7.5 s (Michael, 16.0-23.5 s). That is 51-76% of the runtime, exactly where
round 1 predicted the sameness sag and where the payoff lands. Only two stamps move.
**Fix.**
- In `draw_scenes.py`, give `s06` its own set: the "you" inset blown up to full frame (a silhouette asleep, duvet
  and phone glow, per D7) with "DIDN'T NOTICE" stamped over the sleeper. Or a desaturated close-up of the liver's
  side-eye.
- In `script.json`, set line 6 `"in": {"type":"cut"}` (now `push`) so the change reads as new information.

The longest single-set stretch should be 4 s or less.

### Gap 4: the loop seam has 0.9 s with no voice. Effect: APV, medium-high (whether the replay counts)
**Evidence.** The last word ends 0.64 s before the end (TAIL 0.45 plus the trailing "another…"). The replay's first
word starts at 0.25 s (LEAD). That is **0.89 s with no voice** at the exact point where "another…" is supposed to
run into "Midnight energy drink?". Visually the seam is perfect: frame 0 and the last frame match pixel for pixel.
The narrated winners leave 0.4-0.5 s at the end (Panzner even cuts mid-word), and even they don't loop. A pause
that long reads as "the video ended", and the swipe happens there.
**Fix.**
- In `tools/kokoro_voice.py`: `LEAD, TAIL = 0.05, 0.12`.
- In line 8, put `"kokoro_speed"` at 1.0, not 0.97, so the trail-off doesn't stretch.
- Keep the fizz (`pop` at t=0.0 in line 1's cues) so the seam has sound.

**Target.** 0.3 s or less with no voice across the seam.

### Gap 5: no hard cuts, and 13% of the runtime is transition blur. Effect: VVS and APV, medium
**Evidence.**
- There are 0 cuts at ffmpeg's 0.3 threshold in all three versions.
- The 8 transitions (4 whips at 0.36 s, 3 pushes at 0.45 s, 1 dissolve at 0.6 s) put about 3.4 s of smeared
  frames on screen; in Puck that is 13% of 26 s.
- The one cartoon-organ winner with a transcript (Health Manager) changes speaker, and so picture, about every
  2.4 s.

I could not measure the winners' cuts directly, so this gap is ranked below the measured ones.
**Fix.**
- In `script.json`, change the `"in"` of lines 2, 5 and 6 to `{"type":"cut"}`, and keep whips only on the clock
  jumps (lines 3, 4 and 7, which the time badge explains).
- Add one camera change inside each long line (line 1 and line 5) as a cut. The engine supports `cut` already
  (`TRANS["cut"] = 0.0` in `.claude/skills/toon-short/scripts/toon_short.py`).

**Target.** One visual change every 2-3 s, with at least 4 hard cuts.

**Smaller, not ranked:**
- **Caption timing.** The engine times caption words by their share of the letters (`word_times()` in
  `toon_short.py`), not from the audio. The median error is 0.10-0.14 s, which is mostly fine. The worst word is
  0.56 s off, and on Michael 28 of 85 words are more than 0.2 s off. Kokoro's `KPipeline` results carry token
  timestamps, which `kokoro_voice.py` could write into `timing.json` for the engine to use. That needs an engine
  change, so it is for the showrunner.
- **Monologue vs dialogue.** The biggest cartoon-organ hit we have a transcript for (Health Manager, 151x) is two
  organs talking. This is a format bet for Short #4+, not a fix for #1.

## 4. Michael (31.1 s) vs Puck (26.1 s): the data

| | Winners measured | Michael | Puck |
| --- | --- | --- | --- |
| WPM | 194-206 | 179 (below the range) | 214 (4% above the top) |
| Pauses over 0.6 s per 10 s | 1.5-2.5 | 4.5 | 3.8 |
| Voice silence | — | 20% | 13% |
| Words in the first 5 s | 10-17 | 17 | 20 |
| Longest static set | — | 7.7 s | 6.5 s |

**Length band.** Each Short's multiple of its own channel's median (411 Shorts, 30 channels, ≤90 s, round-1
metadata):

| Length | n | ≥3x | ≥5x |
| --- | --- | --- | --- |
| 25-30 s (Puck) | 35 | 9% | 6% |
| 30-35 s (Michael) | 31 | 6% | 6% |
| 35-40 s | 47 | 19% | 13% |

- **On length alone the data doesn't separate them.** Michael and Puck are in statistically identical bands. The
  best band, 35-40 s, holds mostly 130-200-word explainers, and we are not adding words.
- **On pace, Puck wins.** It is the only one of our versions that talks like the winners. Michael's extra 5 s is
  almost all silence: the same 91 words, 3 s more voice silence, slower speech. Extra length that is silence
  lowers APV and adds no information.
- **On the loop, Puck wins mechanically.** At 26 s a viewer who rewatches the first 5 s scores 119% APV; at 31 s the
  same viewer scores 116%.
- **The risk with Puck** is clarity on the numbers ("five A M", "six hours", "over an hour") at 214 wpm. Line 5 is
  the densest. Keep line 5's `SPEED` at 0.96 or lower and give the 0.30 s pause before it.

**Recommendation: ship Puck's pace.** If the owner prefers Michael's voice, re-voice Michael with the Gap 1 settings
(SPEED +0.06, GAP 0.12-0.18): that should land at about 26-27 s and 200+ wpm. Michael's timbre is not the problem;
his pacing is. Either way, Gaps 2-5 apply to both versions, because the visuals are identical.

## 5. How to prove this wrong after posting

Read the 48-hour retention curve with the `yt-retention` skill.
- If the drop between 0 and 3 s is steeper than the drop from 5 to 10 s, Gap 2 was right.
- A dip at 13-20 s (Puck) or 16-23 s (Michael) confirms Gap 3.
- A curve that ends below 60%, or APV under 100%, means the seam (Gap 4) is still read as an ending.
- Re-run `scratchpad/r2_retention/scripts/retry_dl.sh` when YouTube stops blocking. Downloading 4-6 winners
  would let ffmpeg fill in the competitors' cut-rate cells marked n/m.
