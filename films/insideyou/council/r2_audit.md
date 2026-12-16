# Round 2 audit: Short #1 "Midnight energy drink", watched as a 19-year-old at midnight

Role: audience auditor (devil's advocate). I watched the three renders the way the feed delivers them: sound on, thumb
ready, no context. Every claim below comes from evidence I extracted myself (scratch: `/tmp/claude-0/s/363911642875/scratchpad/r2_auditor/`):

- frames at 2 fps (contact sheets `tom_sheet.jpg`, `michael_sheet.jpg`, `puck_sheet.jpg`, plus full-size stills in `hi/`)
- the first 12 frames of Puck (`first12.jpg`) and the first and last frames of each version (`seams.jpg`)
- faster-whisper `small.en` word timestamps for all three
- loudness (ebur128) and voice-gap measurements (silencedetect on `narration.wav`)

| | Tom (ElevenLabs, 29.2 s) | Michael (Kokoro, 31.1 s) | Puck (Kokoro, 26.1 s) |
|---|---|---|---|
| Speech rate (91 spoken words) | 3.2 words/s | 3.0 words/s | **3.6 words/s** |
| Line 1 reads as a question? (whisper punctuation) | **yes, "drink?"** | no, "drink." (a statement) | no, runs on: "drink by 5 a.m." |
| "half" (the stake word) lands at | 3.04 s | 3.50 s | **2.84 s** |
| Stake sentence finished ("...blood.") | 4.9 s | 5.2 s | **4.4 s** |
| How long "five A M" takes | 1.0 s | **1.3 s** (worst) | 0.8 s |
| Silence inside the first 2 s | about 0.3 s | **0.45 s (1.50-1.95)** | none |
| Silent tail before the loop restarts | about 1.1 s | 0.5 s + 0.25 s lead-in | 0.46 s + 0.25 s lead-in |
| What whisper heard in line 8 | "you're wiped" | "you're wiped" | **"your wife"** |
| Integrated loudness / LRA | -15.1 LUFS / 3.2 LU | -14.0 / **1.2 LU** | -14.0 / **1.3 LU** |

The visual loop seam is clean in all three. The last frame matches frame 0: the same liver pose and the same can
(`seams.jpg`). That part works.

---

## 1. Second by second

All three versions share the same picture. Only the voice timing moves the cuts. I give Puck in full, then only where
Michael and Tom differ.

### Puck (26.1 s)

| t | Sees | Hears | Me, at midnight |
|---|---|---|---|
| 0.0 | Navy bokeh. The liver holds up a green can. Badge "12:00 AM" top-left, "INSIDE YOU · #1" top-right. No text in the middle yet. | "Mid-" | A cartoon blob with a can. Is that a battery? |
| 0.5 | "CAN: 1 / SLEEP: 0" fades in, with "SLEEP: 0" in a yellow box. Caption "MIDNIGHT ENERGY DRINK?" | "-night energy" | OK, a scoreboard. Mild curiosity. |
| 1.0 | Same frame. | "drink by" (no question rise, straight on) | I hear "midnight energy drink by 5 AM", which sounds like a product slogan. |
| 1.5 | Same. | "five a.m." | |
| 2.0 | The hook text fades out. At the same moment a white "YOUR LIVER" tag pops in **on top of the fading "SLEEP: 0"**, and the two overlap for about 0.5 s. | "a.m." | Messy. Two labels fighting. |
| 3 | A yellow tilted "~50%" sticker stamps onto the can. | "About half of it can still" | The sticker reads as a **price tag** ("50% off"). At feed size the tilde looks like a minus. |
| 4 | Same. | "be in your blood." | Stake heard at 4.4 s. Fine. |
| 5 | The liver's face falls, half-lidded eyes. | "I'm your liver, but what" | |
| 6 | The liver holds a tiny receipt with a red "???". | "did it cost you?" | Thanos meme? The receipt is too small to read. **No new information for 2 s.** |
| 7 | Whip-pan to a blood vessel with green bolt capsules. A brain at the left edge, partly cut off, says "I'M TIRED". Badge "12:20 AM". | "Twelve twenty, it blocks" | Nice change of scene. The brain is small. |
| 8 | Green headphones clamp onto the brain. The "I'M TIRED" bubble greys out. | "the signal that says" | The headphones read as "listening to music" first and "can't hear" second. It works, just. |
| 9 | Same. | "I'm tired." | |
| 10 | Whip to a purple 1 AM scene. Sweaty liver, wide eyes. A small circle inset top-right. | "One a.m., wide awake," | The inset is an **unreadable smudge** (a person in bed with a phone?) at phone size. |
| 11 | Yellow hard hat drops onto the liver. | "I'm on the night shift," | Hard hat lands on "shift". Good joke beat. |
| 12 | The liver crushes a capsule (sparkle). | "breaking it down." | |
| 13 | Cut to a **grey spotlight room**. The clock badge is gone. Clipboard "SLEEP STUDY", alarm clock, citation "DRAKE ET AL., J CLIN SLEEP MED, 2013". The liver is **smiling**. | "One sleep study," | **SWIPE.** This is the classroom. The colour dies, the clock (our story) disappears, and a citation appears. |
| 14-16 | Same. | "a big dose six hours before bed still cut" | Six hours before bed? I drank it at midnight. What does that mean for me? Nobody says. |
| 17 | A red "-1 HOUR / OF SLEEP" stamp lands on "hour". | "over an hour of sleep." | This is the best fact in the video, and it is buried at 17 s. |
| 18-19 | "DIDN'T NOTICE" stamp. An inset of a sleeper with "zzz". | "And people didn't even notice." | Good line. |
| 20 | Whip to a 5 AM orange dawn. A big phone shows "ALARM 7:00 AM / SNOOZE". The liver is droopy. | "Five a.m., alarm" | The colour arc pays off. The clearest image in the video. |
| 21 | "2 HRS / TILL THE ALARM" stamp. | "in two hours," | Wait, so did I sleep or not? At 1 AM I was "wide awake", and the top text said "SLEEP: 0". |
| 22 | Fade. | "I'm still on it." | |
| 23 | Back to the navy midnight. The liver's closed eyes are drawn as **two flat red discs**, mouth open. | "Tonight, your wife" (whisper) | Red empty eye sockets look creepy, not tired. And did he say "your wife"? |
| 24 | Same. | "didn't notice, so" | "Your wife didn't notice"? Now it is a different joke. |
| 25 | The can rises into frame, back to the frame 0 pose. | "you reach for another." | The loop seam is visually perfect. |
| 25.6-26.1 | Same. | **0.46 s of music only**, then 0.25 s of lead-in after the restart | The pause tells me it's over. I swipe instead of looping. |

### Michael (31.1 s): the same picture, everything 1-2.5 s later

| t | Difference from Puck |
|---|---|
| 0.0-1.5 | "Midnight. Energy. Drink." Slow, falling intonation: **a statement, not a question.** |
| 1.5-1.95 | **Dead air (0.45 s)** with no new image. In the first two seconds this is fatal. |
| 2.0-3.3 | "By... five... A... M." This takes 1.3 s. Kokoro spells the letters out. It is the most robotic moment in any version. |
| 3.5 | "half". The stake lands a full second later than Puck. |
| **2.0** | **SWIPE.** A flat statement, then silence, then a spelled-out time, and nothing on screen has changed since 0.5 s. |
| 6.5-7.3 | "cost you?" The same dead beat, but longer. |
| 8.2 | 12:20. A whip frame at about 11.5 s is a near-white blur (sheet frame 24). |
| 16.1 | "One sleep study". The same classroom cliff, 3 s later than in Puck. |
| 28.0 | "you're wiped" is clear. |
| 30.6-31.1 | 0.5 s silent tail. |

### Tom (29.2 s): the same picture, best intonation, weaker middle

| t | Difference |
|---|---|
| 0.0-1.4 | "Midnight energy drink?" A real question rise. The best first second of the three. |
| 1.4-1.7 | A small gap (about 0.3 s). |
| 1.86-2.9 | "five A M" takes about 1 s. It is less robotic than Michael, but still slow. |
| 3.04 / 4.9 | "half" at 3.0 s. Stake finished at 4.9 s. |
| 6.5-7.0 | "...cost you?" Then a **full-frame grey whip blur** (sheet frame 15). It is the brightest, emptiest frame in the video, right after the weakest line. |
| **~7.0** | **SWIPE.** The hook made its promise, line 2 asks a meme question instead of escalating, and the screen goes blank grey. Anyone who survives this leaves at 15.1 s ("One sleep study"). |
| 22.0-25.0 | The 5 AM sequence plays at a relaxed pace. It is the best-looking part. |
| 28.1-29.2 | About 1.1 s of tail before the loop. It is the weakest seam of the three. |

### Every moment of confusion (all versions unless marked)

1. **0.0-0.5 s: the can reads as a battery.** It is a green cylinder with bands and a bubbling window. The ring-pull is too small at feed size. "CAN: 1" rescues it 0.5 s later.
2. **2.0-2.5 s: "YOUR LIVER" collides with the fading "SLEEP: 0".** Two labels overlap.
3. **3 s: the "~50%" yellow sticker on the can reads as a sale tag.** It is also on the *can*, while the voice says *blood*.
4. **6-7 s: "what did it cost you?"** depends on a meme. The receipt with "???" is about 4% of frame width and the question is answered 11 s later. It is a joke that doesn't land.
5. **7-9 s: the brain is cut off at the left edge.** The headphones are ambiguous for a beat.
6. **10-12 s: the 1 AM inset circle is an illegible smudge.** It is the only "you" in the video, and you can't see it.
7. **13-17 s: the lecture.** The clock disappears, a citation appears, and the liver smiles while delivering bad news. "Six hours before bed" is never connected to "you drank it at midnight".
8. **The story is unclear about whether you slept.** "SLEEP: 0" and "wide awake" (1 AM) say no. "Alarm in two hours" and "cut an hour of sleep" say yes.
9. **23-25 s: closed eyes are drawn as solid red discs** (also mid-blink at about 2, 6 and 10 s in the sheets). At phone size they look like blank or bloody eyes.
10. **23 s: "Tonight" over a 12:00 AM badge.** Is this a new night or the same one? It works as a loop, but it confuses for a beat.
11. **Puck only, 23.4 s: "you're wiped" is heard as "your wife".** The caption is right, but anyone listening rather than reading hears a different sentence.
12. **Sound (Kokoro versions): LRA 1.2-1.3 LU**, a wall of constant level. No measurable dip or hit at the turn ("-1 HOUR"). The bed fills every pause, so nothing feels like a beat.

---

## 2. What the evidence says Shorts reward (2025-2026)

- **The swipe decision is the first gate.** Studio reports *viewed vs swiped away* (Analytics → Content → Shorts). Since 31 Mar 2025 a view counts the moment a Short starts or replays. **Engaged views** (past the first few seconds) still drive YPP. ([YouTube Help: content performance, "Stayed to watch past the initial seconds"](https://support.google.com/youtube/answer/12220281?hl=en); [YouTube blog: engaged views](https://blog.youtube/inside-youtube/engaged-views-youtube-explained/); [TechCrunch on the view change](https://techcrunch.com/?p=2986224))
- **Seed audience, then expansion.** Each Short is shown to a small seed audience first. A high swipe-away rate or low retention there stops distribution. The fix vidIQ names is the first 1-3 seconds. Todd Sherman (Shorts product lead) says most Shorts views come from the feed without a conscious choice, which is why YouTube tests every Short. ([vidIQ, Shorts algorithm 2026](https://vidiq.com/blog/post/youtube-shorts-algorithm/))
- **No official benchmark exists.** Creator data clusters around **70-90% viewed** for Shorts that perform, and below about 60% rarely works (an April 2023 study of 5,400 Shorts, cited by Shortimize). ([1of10, Shorts analytics 2026](https://1of10.com/blog/youtube-shorts-analytics/); [Shortimize](https://www.shortimize.com/blog/how-to-analyze-youtube-shorts-performance); [ContentStudio guide](https://contentstudio.io/blog/youtube-shorts-analytics-guide))
- **Length is secondary to retention.** Nate Black's analysis of 35 billion views found peaks around 13 s and 60 s. vidIQ's own rule is "the shortest length that delivers the idea". For us that means 26 s beats 31 s unless the extra 5 s carry a beat, and they don't (they are pauses). ([vidIQ](https://vidiq.com/blog/post/youtube-shorts-algorithm/); [Toptal on Shorts length](https://www.toptal.com/creator/post/youtube-shorts-length))
- **Loops and replays.** Every loop now counts as a view, and creators treat rewatches as a positive signal. YouTube has published no weight for them, so this is inference from creator data. A loop only works if there is no audible "end" before the restart. ([vidIQ](https://vidiq.com/blog/post/youtube-shorts-algorithm/); [dev.to, reverse-engineering Shorts 2026](https://dev.to/kyle_clipspeedai/reverse-engineering-the-youtube-shorts-algorithm-in-2026-signals-ml-and-what-actually-moves-the-ep6). Treat the second as low-grade evidence.)
- **AI-voiced faceless Shorts.** Since 15 Jul 2025 YPP excludes "inauthentic" (mass-produced or repetitive) content. AI is not banned, but templated sameness is the risk. ([TechCrunch, 9 Jul 2025](https://techcrunch.com/2025/07/09/youtube-prepares-crackdown-on-mass-produced-and-repetitive-videos-as-concern-over-ai-slop-grows); [Search Engine Journal](https://www.searchenginejournal.com/youtube-targets-mass-produced-content-in-monetization-update/550337/))
- **What makes them feel cheap.** It is delivery, not the fact that the voice is AI: flat pacing, unnatural pauses, mispronounced tokens, and switching narrator between uploads. ([dev.to, "Your AI voiceover is costing you views"](https://dev.to/ken_deng_ai/your-ai-voiceover-is-costing-you-views-heres-how-to-fix-it-b9l); [BlackHatWorld creator thread, anecdotal](https://www.blackhatworld.com/posts/21081211/); [SEJ, YouTube's AI-slop problem](https://www.searchenginejournal.com/youtubes-ai-slop-problem-and-how-marketers-can-compete/)) Vendor claims like "70% lower retention with AI voices" are unverifiable, and I don't use them.
- **What this means for us.** Our three biggest leaks are exactly the ones the evidence names:
  - a weak first 2 s (Michael)
  - an unnatural spelled-out token in the hook ("five A M", all three)
  - a visible template-y "lecture" segment (all three)
- **Shorts UI overlays.** These are from my round-1 audit and still hold. The title, channel and music bar cover the bottom 20-25%, and the right rail covers the right 12% from mid-height down. Our captions at about 68% height and the stamps all sit clear.

---

## 3. The 7 biggest problems, ranked, each with a fix

### 1. The hook's first 2 s sound synthetic: no question, and a spelled-out "five A M"
**Evidence:**
- Michael: "drink." as a statement, a 0.45 s hole, then 1.3 s of "five... A... M".
- Puck: "drink by 5 a.m." with no question, so it sounds like a slogan.
- Tom: gets the question but still takes 1 s for "5am".

This is the seed-audience gate.
**Fix** (`tools/kokoro_voice.py`, line 1 entries in the speed and pause tables, in a scratch copy first):
- Voice line 1 as two chunks: "Midnight energy drink?" (keep the "?") + a 0.12 s pause + "By five A M, ...". Then **check that whisper prints "drink?"**. If Kokoro won't rise, try "Energy drink? At midnight?" in the chunk text. That is the same words reordered, so it has no fact impact, but check with the fact editor.
- Fix the token: feed Kokoro "five ay em" (or "five a.m." with phonemes, whichever whisper transcribes as "5 AM" in under 0.6 s). Line 1 speed for Michael ≥ 1.1.
- Gate: "half" must land at or before 3.0 s in whichever voice ships.

### 2. The lecture cliff at 13-17 s ("One sleep study")
**Evidence:** at the line 5 cut, the colour drops to grey, the clock badge disappears, a citation appears and the liver smiles. That is the moment the story ("your night") becomes a seminar. The best fact (-1 hour) arrives at 17 s, after the swipe.
**Fix:**
- `draw_scenes.py`, scene 5:
  - Keep the night background (violet, about 2 AM, or keep the "1:00 AM" badge).
  - Drop the spotlight room.
  - Make the liver's face worried, not grinning.
  - Shrink the citation to a footnote at 60% opacity, bottom-left above the caption.
- `script.json`, line 5:
  - Cut the spoken "One sleep study:" and keep it on the clipboard. Line 5 becomes "A big dose, even six hours before bed, still cut over an hour of sleep." It keeps "even", "a big dose" and "over an hour" inside Drake 2013. Needs fact editor sign-off: it removes the "in one sleep study" attribution from the voice, but the citation stays on screen.
  - Add the missing bridge: "...six hours before bed. You? Midnight." The third word is a story beat, not a new claim.

### 3. Line 2 "But what did it cost you?" is a 2 s dead beat
**Evidence:** it is the most important 2 s after the hook (5-7 s). The line relies on a meme. The receipt with "???" is about 4% of frame width. In Tom it is followed by a full grey whip frame. That is my swipe point for Tom.
**Fix:**
- Visual (`draw_scenes.py`, scene 2): make the receipt 3x bigger, unspool it on "cost", and print it legibly: "1 ENERGY DRINK ... SLEEP: −1 HR" with "TOTAL: ???" on "you". The joke then carries the real stake on screen.
- Engine: kill the whip's near-white blur frame. Cap the blur opacity so no frame is more than 50% washed out (Tom about 6.5 s, Michael about 11.5 s).
- Or rewrite the line: "I'm your liver. And your sleep pays for this." This is story, not a claim, but the fact editor should check.

### 4. The story is unclear about whether "you" slept
**Evidence:** "SLEEP: 0" (0.5 s) and "wide awake" (1 AM) contradict "alarm in two hours" and "-1 hour of sleep". The only "you" image (the 1 AM inset) is illegible.
**Fix:**
- Top text becomes `CAN: 1` / `SLEEP: ?`. That keeps the scoreboard joke without making a claim. Edit `script.json` hook text.
- Make the 1 AM inset 2x bigger: a person lying in bed, eyes open, phone glow on the face. Show it at 10-11 s for at least 1 s.
- At 5 AM, add a small inset of the person *asleep, frowning*. That shows they slept, but badly, which is the true story of the study.

### 5. Three visual misreads at phone size
**Evidence:** see confusion list items 2, 3 and 9.
**Fix:**
- **Red-disc closed eyes** (`organs.py`, the closed-eye or blink pose): draw closed eyes as a dark lid arc with lashes over skin colour, never a filled red disc. Cap blinks at 0.15 s. This is the payoff frame at 23-25 s, so it matters most.
- **"~50%" sticker:** move it off the can and onto the liver or a blood droplet. Change it to "HALF STILL IN YOU" or "½ LEFT", in a box rather than a tilted price-tag shape.
- **"YOUR LIVER" tag:** delay it until the hook text has fully faded (about 2.5 s), or place it below the liver.
- **Brain:** move it fully into frame in scene 3 (it is cropped at the left edge).

### 6. Puck's "you're wiped" is heard as "your wife"
**Evidence:** whisper `small.en` transcribed Puck's line 8 as "Tonight, your wife didn't notice". Michael and Tom are clean. If an ASR model mishears it, so does a tired listener with the volume low. It also wrecks the closing joke ("your wife didn't notice"?!).
**Fix:**
- Add a pause after "Tonight," and slow "wiped" in Puck's line 8 entry in `kokoro_voice.py`. Or change the wording to "Tonight? You're wiped." (punctuation only).
- **Add an ASR gate** to the pipeline: after voicing, run faster-whisper, diff against `spoken`, and refuse to render if any content word differs. That check would also have caught problem 1.

### 7. The sound gives away the ending, and it has no dynamics
**Evidence:**
- A 0.46-0.5 s silent tail plus a 0.25 s lead-in in the Kokoro versions, and about 1.1 s in Tom. "...another" then a pause tells the viewer "the end". It breaks the loop that the picture gets right.
- LRA is 1.2-1.3 LU. Nothing changes at the turn.

**Fix:**
- `tools/kokoro_voice.py` or the render: trim the tail so the last word ends ≤ 0.15 s before the cut, and drop the 0.25 s lead-in on line 1, so "another..." runs straight into "Midnight".
- `tools/mix_with_bed.sh` (or `sfx_cues.json`): cut the bed out entirely for 0.4 s on "cut", then hit on "-1 HOUR". Raise the bed about 3 dB at the 5 AM dawn. Put a can-crack and fizz exactly at 0.0, and repeat it as "another" ends so the seam is an action, not a pause.
- Target an LRA of about 4-6 LU. Keep -14 LUFS integrated, which both Kokoro mixes already hit.

---

## 4. Which version is strongest today

**Puck, clearly, with two fixes required before upload: the line 1 question rise and the "wiped" diction.**

- **Puck:**
  - Fastest stake ("half" at 2.84 s, sentence done at 4.4 s). That matters most at the seed-audience gate.
  - The shortest runtime (26.1 s). That gives a higher average percentage viewed and a cheaper loop.
  - No silence in the first 2 s.
  - Its two flaws are both fixable for free in `kokoro_voice.py` tables: the run-on hook and the "wife" mishearing.
- **Tom:**
  - Has the best single second (a real "drink?" rise), but it is the old render: older score, a 1.1 s tail and the grey whip flash after line 2.
  - Every re-voice costs credits, and the brief says voicing is now free only on Kokoro.
  - The channel should not launch on a voice it can't afford to keep for 6 Shorts (narrator consistency).
- **Michael** is the weakest. It is a statement instead of a question, has 0.45 s of dead air at 1.5 s and the slowest "five A M" (1.3 s), and it is the longest at 31.1 s. I swipe at 2.0 s.

The honest verdict: **none of the three would survive the 13 s "One sleep study" cut for most 19-year-olds.** The voice choice decides whether people reach 13 s. Problems 2 and 3 decide whether they stay. Fix 1, 2, 3 and 6 before publishing, and treat 4, 5 and 7 as the same render pass if time allows. All of it is free and buildable today.
