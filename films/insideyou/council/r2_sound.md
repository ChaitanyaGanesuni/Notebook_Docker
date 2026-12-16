# Round 2: sound and voice (Short #1, "Midnight energy drink")

Role: sound and voice designer. Free local tools only (Kokoro 82M, faster-whisper base.en, librosa, Praat via
parselmouth, ffmpeg). No credits spent. No shared file edited, nothing committed.

**Listen:**
- `council/r2_sound_A.mp3`: a **60/40 Michael:Puck blend** with phrase-level pacing, emphasis and question rises, plus the new mix. 29.4 s, -14.3 LUFS, -1.6 dBTP.
- `council/r2_sound_B.mp3`: **tuned Puck** with the same treatment and the same mix. 28.7 s, -14.2 LUFS, -1.7 dBTP.

**Prototype code** (scratch, not the shared tools), in `/tmp/claude-0/s/363911642875/scratchpad/r2_sound/scripts/`:
- `prosody_voice.py`: the voice engine.
- `make_cfg.py`: the phrase tables. The exact configs are in `../cfg/D_blend64.json` (take A) and `../cfg/B_puck.json` (take B).
- `mix_r2.py`: the mix.
- `asr.py`, `analyse.py`, `pitch.py`, `qcheck.py`, `mixstats.sh`, `mrange.sh`: the measurements.

I cannot listen. Every claim below is a measurement, and the owner's ear decides between A and B.

---

## 1. Measurements: the three shipped versions

Narration = `audio/narration.m4a`. The words come from Whisper with word timestamps. Pitch comes from Praat autocorrelation (70-280 Hz, so octave errors are rejected).

| | Tom (ElevenLabs) | Michael (v01) | Puck (v01) | **A: blend 60/40 (r2)** | **B: Puck (r2)** |
|---|---|---|---|---|---|
| Length | 29.2 s | 31.1 s | 26.1 s | 29.4 s | 28.7 s |
| Words per minute (speech span) | 193 | 181 | **201** | 192 | 198 |
| Pauses ≥ 80 ms inside the speech | 20 | 17 | **8** | 19 | 18 |
| Pause mean / standard deviation | 0.20 / 0.066 s | 0.30 / 0.090 s | 0.33 / 0.054 s | 0.25 / 0.116 s | 0.28 / 0.103 s |
| F0 median | 100 Hz | 115 Hz | 116 Hz | 124 Hz | 126 Hz |
| F0 standard deviation (semitones) | 4.35 | 3.19 | 3.54 | 3.94 | 3.71 |
| Mean pitch range per 1-s window (and its spread) | 8.7 st (5.6) | 7.2 st (2.0) | **5.0 st (1.8)** | **8.9 st (2.6)** | 6.9 st (2.5) |
| Pitch on "drink?" (line 1) | +0.4 | +0.2 | **-3.7** | **+3.5** (raw: 90→128 Hz) | **+5.6** (raw: 91→124 Hz) |
| Pitch on "Didn't notice?" (line 8) | +3.9 | -3.8 | -3.0 | +4.1 | +3.7 |
| Spread of the voice's momentary loudness (p10-p95, 400 ms) | 13.5 LU | n/a | **7.0 LU** | 10.6 LU | 11.3 LU |
| Whisper errors | none | "reached" | "your wiped" | none | none ("wiped" is low confidence, see 6) |

How to read the "drink?" and "notice?" rows: they give the pitch change across the word. The Whisper word windows are noisy. The raw Hz figures come from the line's own wav.

**Mix** (`mix_final.m4a`, v01-michael and v01-puck use `tools/mix_with_bed.sh`):

| | v01 (both) | r2 (A and B) |
|---|---|---|
| Integrated loudness / true peak | -14.0 LUFS / -1.5 dBTP | -14.0 / -1.3 to -1.5 (the mp3s: -14.2 to -14.3 / -1.6 to -1.7) |
| LRA | 1.2-1.3 LU | 1.2-1.4 LU (see the note below) |
| Momentary spread of the mix (p10-p95) | 9.8 (Michael), **6.9 (Puck)** | 9.4 (A), 9.5 (B) |
| Voice | -16.5 LUFS | -16.0 LUFS |
| Ducked bed (stem after the sidechain) | **-39.1 (Michael), -35.4 (Puck)**: 19-23 LU under the voice | -29.3 (A), -29.6 (B): **13-14 LU under the voice** |
| SFX bus as mixed | about -23.5 LUFS | about -25.8 LUFS |
| Music at the turn | none (see 2.3) | a 2.1 s drop under line 6, then back in on a strong downbeat |
| Sound at the loop seam (100 ms RMS around the join) | dips to -30 dBFS | stays at -14 to -25 dBFS, no dip |

**LRA note** (the auditor's point 4): EBU LRA uses 3-second windows. On a 29-second, voice-led Short it stays near 1-2 LU whatever we do, so it is the wrong gauge. The useful gauge is the **momentary spread**. On the voice it rose from 7.0 to 10.6-11.3 LU, and Tom's is 13.5. On the mix it rose from 6.9 to 9.5 LU. The flat feel came from three places, and all three are fixed:
1. `kokoro_voice.py` normalises the narration with a **one-pass `loudnorm`**. In one pass it works as an automatic gain control and irons out phrase dynamics.
2. Kokoro gives every word the same level.
3. The bed was ducked to near-inaudible, so nothing moved under the voice.

## 2. What sounded robotic, with evidence

### 2.1 Voice
1. **Puck runs whole lines together.** It has only 8 pauses in 25 s, and all 8 are the script's line gaps: 0 pauses inside a line. "1 AM. Wide awake. I'm on the night shift..." comes out as one breath. At 201 words per minute it reads as rushed, and then it stops dead between lines.
2. **The line gaps are uniform.** The GAP table is 0.28-0.44 s, with a standard deviation of only 0.054 s on Puck. Tom's pauses are shorter (mean 0.20 s) but there are 2.5 times as many, and they follow the punctuation. A lot of evenly spaced pauses is what reads as "machine".
3. **Questions end like statements.** "Midnight energy drink?" falls by 3.7 st on Puck, so it reads as a slogan (auditor point 1). "Didn't notice?" falls on both Kokoro voices. Kokoro has no question intonation for one- or two-word questions.
4. **"A M" is read as two stressed letters.** The script's `spoken` field has "five A M". The phonemizer produces `fˈIv ˈA ˈɛm`, with two primary stresses, which is the spelled-out, robotic "five... A... M" (auditor point 3). Written as "a.m.", it becomes `ˌAˈɛm`, one unit. Line 4 already used this (`kokoro_spoken`), but lines 1 and 7 did not.
5. **The pitch is flat.** On Puck, the mean pitch range per 1-s window is 5.0 st, against Tom's 8.7. Its variability is also low (sd 1.8 against 5.6), so every second sounds alike. Kokoro stresses no word more than the next.
6. **"you're wiped" turns into "your wife".** The final "pt" of "wiped" is swallowed at Puck's speed (auditor point 2; Whisper gives "your wiped", with "wiped" at p 0.43).
7. **Starts are not clipped.** Phrase onsets rise from -40 to -12 dB in 10-50 ms on every take, about the same as Tom. That is fine. The v01 trim (`silenceremove` at -50 dB, then a 10 ms fade-in) keeps the attacks.

### 2.2 Michael
- It is slow: 181 words per minute, 31.1 s.
- Ends fall hard: up to -11 st at clause ends, with heavy final drops.
- "drink" is flat, then there is dead air (auditor point 3).
- In my test it was the voice most damaged by pitch shaping: "drink" became "drank" (take C, `cfg/C_michael.json`).

### 2.3 Mix
1. **The bed is inaudible under the voice.** The ducked stem is 19-23 LU under the voice (-35 to -39 LUFS). The cause is stacking: -9 dB, plus a slow leveller, plus a ratio-4 sidechain with a 550 ms release.
2. **The turn has no sound at all.** `mix_with_bed.sh` swaps the engine's `score.wav` for the ACE-Step bed. The script's `hush` and its drum live inside `score.wav`, so they vanish. Line 5 has `"cues": []`. Only a whoosh marks the biggest moment of the Short.
3. **The source bed breaks in the wrong places.** It has its own drop at 21.5-23.5 s, it fades from 27 s, and from **28.26 s to 32 s it is silent**. With Michael (31.1 s), the music is gone for the whole loop line. With Puck, the bed's own break lands on line 7, not on the turn.
4. **The SFX are not on the words.** The engine times cue words by letter count. Against Whisper, cues land 170-280 ms off: "half" 170 ms early, "blocks" 210 ms late, "notice" 200 ms late, "Alarm" 280 ms late. A stamp 200 ms late reads as lag.
5. **The music dips at the loop seam.** The bed fades in over 0.25 s and out over 0.9 s, so the seam drops to -30 dBFS.

## 3. What I changed

### 3.1 Voice engine (`prosody_voice.py`): exact settings

- **Voice blend with weights.** `am_michael:0.6,am_puck:0.4` is a weighted mean of the two voice tensors. Kokoro's own `"a,b"` syntax only gives an equal mean. Take A is 60/40, take B is pure Puck.
  - A 50/50 blend (take A_blend, `cfg/A_blend.json`) measured close to 60/40.
  - But on one take it produced a Whisper insertion ("you *can* reach", p 0.0), so 60/40 was kept.
- **Phrases, not lines.** Each line is split at sentence ends ("Midnight energy drink?" | "By five a.m., about half..."). Each phrase is synthesised separately, with its own speed, and commas stay inside a phrase, so Kokoro keeps the continuation tone.
  - Base speed: A 1.08, B 1.03, multiplied by a per-phrase factor from 0.88 to 1.04. "And people didn't even notice." is the slowest at 0.88. The night-shift phrase is the fastest at 1.04.
- **Pauses follow the punctuation and are jittered.** Pause lengths (all × 0.8, each ± 25 ms random):
  - inside a line: 0.12 s after a short time stamp ("One a.m."), 0.14-0.2 s after a sentence, 0.24 s after "I'm your liver.";
  - between lines: 0.24-0.32 s;
  - **0.48 s before the turn** (end of line 5), 0.39 s after it;
  - lead-in 0.12 s (was 0.25, so the voice is in by frame 4), tail 0.45 s.
- **Per-word emphasis, inside the model.**
  - Kokoro's duration step divides by `speed`. I pass a **speed vector** (one value per phoneme) instead of a scalar. The stressed word's phonemes are about 18% longer in take A (`emph_slow` 1.18) and 15% longer in take B (1.15).
  - The predicted F0 curve is edited before the decoder: +1.4 st on the stressed word in take A, +1.2 st in take B.
  - In the waveform, the word gets +1.5 dB, and each phrase gets a 2 dB downward slope (starts about 1 dB up, ends about 1 dB down) for natural declination.
  - Stressed words: drink, half, liver, cost, blocks, tired, wide, shift, big, hour, even, notice, alarm, two, still, wiped, another.
- **Pitch widening.** Each frame's distance from the phrase median is multiplied by 1.30 in take A and 1.20 in take B (`f0_expand`).
- **Question rise.** On the last word of a yes/no question, the model's own falling contour is replaced by a level line plus a rise of 4.5-5 st. Values:
  - "drink?": 5 st in take A; 4.5 st in take B, with no stretch on "drink".
  - "Didn't notice?": 5 st in take A, 6 st in take B.
  - "another...": 2 st, so the loop tag hangs rather than closes.
  - "But what did it cost you?" gets **no rise**: a wh-question falls in English, and forcing it up sounded wrong in the measurements.
- **Text fixes, for the voice only:**
  - "five A M" becomes "five a.m." (lines 1 and 7).
  - "Tonight you're wiped." becomes "Tonight, you're wiped.", with "wiped" stretched and lifted.
  - The captions and the approved wording are unchanged.
- **Trim.** 30 ms of pre-roll and 60 ms of decay are kept, with an 8 ms fade-in and a 50 ms fade-out.
- **Voice FX.** The same chain as v01: high-pass at 75 Hz, +1.5 dB at 3.2 kHz, -1.5 dB at 250 Hz, a 2.5:1 compressor, an 18/31 ms early-reflection echo, and room tone at -62 dBFS.
- **Linear two-pass `loudnorm`** to -16 LUFS: one gain for the whole read, so the phrase dynamics survive.

Every take was checked with faster-whisper. The pitch on "drink" was also read off the raw line wav.

**Rejected takes:**
- Take C (Michael alone): 32.1 s even at speed 1.10, and Whisper heard "drank".
- An earlier take B with "drink" stretched and a 6 st rise: Whisper heard "drank" (`keep3/`).
- **The lesson:** above about 5 st of rise on a stretched short vowel, the vowel changes. Keep rises at 4.5-5 st with no stretch on the question word.

### 3.2 Mix (`mix_r2.py`)

- **Cues on the real words.** Cue times come from Whisper word onsets, not letter counts.
- **The sting on frame 0.** `heartbeat` 0.7 and `tick` 0.45 at t 0. The ACE-Step bed also has a hit on its first sample (peak 0.83 within 0.1 s), and the voice starts at 0.12 s.
- **The turn:**
  1. a `riser` from "big" to the end of line 5 (about 3.8 s, gain 0.42);
  2. the **bed cuts to silence** from 0.06 s before line 6 until line 7, with 50 ms fades;
  3. one hit on "notice": `stamp` 0.8 plus `boom` 0.55;
  4. the bed **re-enters on line 7 ("Five a.m.") on a strong downbeat** of the source, at 8.58 s.
- **The loop.** The bed runs to the last sample, with only a 30 ms fade out and no 0.9 s fade. A `riser` from "reach" to the end of the file (dur = T − t(reach), gain 0.5) peaks into the frame-0 hit. The music no longer dips at the seam.
- **SFX density.** 23 cues in 29 s (0.8 a second): 7 whooshes at the cuts (gain 0.28) and one accent a line. There is one stamp a beat at most ("half", "notice").
- **Bed chain.** Equaliser dip of -3 dB at 2.4 kHz, then **-8 dB**, then a sidechain at **threshold 0.05, ratio 2.5, attack 20 ms, release 300 ms**. The slow leveller is gone. With the faster release, the bed breathes up in the gaps.
  - Result: the ducked bed sits 13-14 LU under the voice, inside the 10-18 dB band in `sound_plan.md`. On a phone it is now heard, not just felt.
- **Master.** SFX bus at -4 dB. Two-pass linear `loudnorm` to -14 LUFS, TP -1.5. `alimiter` at 0.84. A 20 ms end fade.

## 4. Proposed changes to `tools/kokoro_voice.py` (not applied)

1. **Phrase tables instead of the per-line SPEED and GAP dicts.** Each line in `script.json` may carry:
   ```json
   "kokoro": {"phrases": [{"text": "Midnight energy drink?", "speed": 1.0, "rise": 5.0, "pause": 0.11},
                          {"text": "By five a.m., about half of it can still be in your blood.", "speed": 0.97,
                           "emph": ["half"]}], "gap": 0.24}
   ```
   - Fallback when a line has none: split `kokoro_spoken` (or `spoken`) at `[.?!:]` followed by a space, with a 0.16 s pause.
   - Keep `SPEED` only as the default.
2. **A global speed and weighted blends** on the command line, e.g. `kokoro_voice.py PROJECT "am_michael:0.6,am_puck:0.4" --speed 1.08`. Copy `blend()` from `prosody_voice.py` (5 lines).
3. **Replace `pipe(...)` with `synth()`** from `prosody_voice.py` (about 70 lines). It is the same model calls as `KModel.forward_with_tokens`, plus:
   - a per-phoneme speed vector;
   - F0 edits: `f0_expand` 1.2-1.3, stressed word +1.2-1.4 st, question rise 4.5-5 st on the last word;
   - waveform gain: +1.5 dB on stressed words and a 2 dB declination slope.
4. **"A M" auto-fix.** Before phonemizing, apply `re.sub(r"\b([AP]) M\b", lambda m: m.group(1).lower() + ".m.", text)`, so a time is never spelled out letter by letter.
5. **Jitter all pauses by ± 25 ms** (seeded), and set `LEAD` to 0.12.
6. **Trim:** replace `silenceremove` with the numpy `trim()` (30 ms pre-roll, 60 ms decay).
7. **Two-pass linear loudnorm** for `narration.m4a`, replacing the one-pass call. The code is in `prosody_voice.py`.
8. **Automatic Whisper check at the end** (the showrunner asked for this):
   - Transcribe `narration.wav` with faster-whisper `base.en`, `word_timestamps=True`.
   - Normalise both sides: lower case, digits to words (`5`→`five`, `1220`→`twelve twenty`, `a .m.`/`am`→`a m`), and homophones folded (your/you're).
   - Diff against the joined `spoken` text with `difflib.SequenceMatcher` on words.
   - Print every **substitution, insertion and deletion**, and every word with probability < 0.3. Exit 2 if any substitution or insertion is left after normalisation. These takes would have failed: "reached" (Michael), "drank" (C), "you can reach" (A_blend).
   - Write `audio/words.json`, a list of `{"w", "s", "e", "p"}`. That is the file `mix_with_bed.sh` uses to put cues on real words (5.1).
   - Cost: about 10 s on CPU.
9. Write `audio/phrases.json` (the phrase texts, speeds and lengths) so a reviewer can see the pacing.

## 5. Proposed changes to `tools/mix_with_bed.sh` (not applied)

1. **Snap cues to words.** After the engine's `toon_short.py audio` writes `sfx_cues.json`, re-time every cue that has a `word` from `audio/words.json`. A small Python step does it, the `at()` function in `mix_r2.py`. Then run `build_sfx.py` again.
   - The cleaner fix is in the engine: `Project.W()` in `toon_short.py` should read `audio/words.json` when it exists. That is not my file, so I flag it for the engine owner.
2. **Edit the bed instead of trimming it:**
   - from 0 s to (line 6 start − 0.06 s): source 0 s onward;
   - from there to (line 7 start − 0.04 s): silence;
   - after that: the source from 8.58 s (a strong downbeat) to the end.
   - Take the turn lines from new `script.json` keys, `"mix": {"drop": [6, 7], "reenter": 8.58}`.
   - This also replaces the lost `hush`. It works for any Short up to about 30 s, because the source content runs out at about 28 s.
3. **Remove the bed's 0.9 s end fade and its 0.25 s start fade.** The bed's first sample is a hit, and the riser covers the seam.
4. **Mixer settings:** `--music-db -8`, `--duck-ratio 2.5`, `--duck-threshold 0.05`, drop `--music-level`, `--music-eq-dip 3`, and the sidechain release to 300 ms. `mix_soundtrack.py` hard-codes `release=550`, so either add a `--duck-release` flag (one token) or use the ffmpeg graph from `mix_r2.py`.
5. **Fail the build on a bad balance.** Add `--stems`, then print `I(narration) − I(mix_music.wav)` and fail outside 10-18 LU. v01 would have failed at 19-23.
6. **Script cues** (data, in `script.json`):
   - line 1: `heartbeat` 0.7 and `tick` 0.45 at t 0;
   - line 5: a riser on "big", with `dur` to the end of the line;
   - line 6: `stamp` 0.8 plus `boom` 0.55 on "notice";
   - line 8: a riser on "reach", with `dur` = T − t(reach).
   - Drop line 1's `pop` at 0 and its late tick and heartbeat at 0.35 and 0.45 s.

## 6. Recommendation: the 60/40 Michael:Puck blend (take A)

- **Its numbers sit closest to Tom's.**
  - Pace: 192 words per minute against Tom's 193 (Puck 201, Michael 181).
  - Pitch movement: 8.9 st per second against Tom's 8.7 (tuned Puck 6.9, old Puck 5.0).
  - Voice dynamics: 10.6 LU.
  - Length: 29.4 s, inside the 30-s band.
- **It takes the treatment best.** The question rises landed (+3.5 st on "drink", +4.1 on "notice") and Whisper found no word errors. Pure Michael broke the "drink" vowel, and Puck needed the stretch removed.
- **It keeps the casting brief.** Michael gives the weight and the adult register `sound_plan.md` asked for (dry, not a cartoon kid). Puck gives the speed and the bite. The blend's F0 median is 124 Hz, the same register as both parents, so it does not sound like a third, odd character.
- **The risk:** a blend is a voice no one else has, which is good for branding, but it must be **locked** (weights, `f0_expand` and seed) for #2 and #3. Put the voice spec into the series `FORMAT.md` as `am_michael:0.6,am_puck:0.4`.
- **Fallback:** take B, Puck with the treatment, if the owner prefers a lighter, quicker narrator. Its one fragile word is "wiped" (Whisper p 0.09 on the final take, though correct). The burned captions carry it.
- **Either way, ship the new mix.** The bed is audible, the turn has a drop and a hit, the cues sit on the words and the loop has no dip. It works the same under both voices.
