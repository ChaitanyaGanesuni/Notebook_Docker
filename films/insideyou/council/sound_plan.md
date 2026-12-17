# Sound plan: Inside You #1-#3

Role: sound designer. This file covers the voice, the series sound identity, the score and cue JSON for
each Short, the mix spec, and the engine gaps. I read `README.md`, `audit.md`, `scripts_notes.md`, the three
`script.json` files, `.claude/skills/toon-short/SKILL.md`, `toon_short.py` (`cmd_audio`, `make_bed`),
`cinematic-film/scripts/build_sfx.py` and `mix_soundtrack.py`.
No credits were spent, and no script or engine file was edited. The JSON below is for the head writer or
showrunner to paste in.

---

## 0. Two findings that come first

1. **`audio` crashes on all three scripts as written.** Every Inside You `script.json` writes `"pulse"` as an
   object: `"pulse": {"from": 3, ...}`. `make_bed` loops over it as a list (`for pl in sc.get("pulse", [])`).
   Looping over a dict gives its key strings, so `pl.get(...)` raises `AttributeError: 'str' object has no attribute 'get'`.
   The other projects in the repo (`onoda-short`, `hindi/*`, `telugu-mythology`) write `"pulse": [ ... ]` and work.
   **Fix (data only):** use a list, as every JSON block in section 3 does. The code guard is in section 5.
2. **The budget does not fit a full-rate model.** The three scripts' `spoken` text joined by newlines is
   555 + 569 + 578 = **1,702 characters**. At 1 credit per character that is more than the 1,480 left, before
   any test. **All three Shorts plus the test fit only on a half-rate model** (section 1.3).

---

## 1. Voice

### 1.1 Casting rationale: an adult, dry, witty organ, not a cartoon kid

- **The joke is contrast.** The pictures are soft-3D cartoons. When the organ talks like a tired, sarcastic
  adult colleague ("I'm the one doing the work", "Rude."), it reads as adult animation, the register of
  shows aimed at 16-30. When a bright, youthful cartoon voice says the same lines over cartoon art, the
  whole package reads as children's animation.
- **Made-for-kids risk.** YouTube's made-for-kids factors include animated characters and a tone and
  language aimed at children. The art is fixed and the channel's history includes a nursery song, so the
  voice is the cheapest lever we have to signal "not for kids". A Short marked made-for-kids loses comments
  and the subscribe flow (audit, section 3).
- **One voice for every organ** (budget and brand) only works if that voice can do attitude: a liver on a
  night shift, a knuckle sick of a myth, a brain over the limit. A dry, low, unhurried adult voice can play
  all three. A "youthful, expressive, made for cartoons" voice makes every organ the same cheerful kid.
- **Facts need trust.** Lines like "a big dose 6 hours before bed still cut sleep by over an hour" and "zero
  point zero five percent blood alcohol" land as credible from an adult deadpan voice, and as a gag from a
  child voice.

**My lean:** Callum (premade, no library multiplier, husky, trickster attitude), or a drier 25-40 voice
found by the search below, ahead of Clover. Clover keeps the job only if the blind A/B (1.4) shows it does
not read as a kids' voice. On a tie, the drier voice wins.

### 1.2 Attributes to search for (Voice Library)

Listening to library previews is free, so build the shortlist by ear before spending any credits.

| Filter | Want | Avoid |
| --- | --- | --- |
| Age | young adult (late 20s) to middle-aged | "youthful", teen, child |
| Tone tags | deadpan, dry, sarcastic, wry, laid-back, conversational, storyteller | cartoon, animation, kids, cute, bubbly, cheerful, hype, announcer, ASMR, whisper |
| Pitch and texture | low to mid pitch, slight grain or husk, relaxed pace | bright, high, sing-song |
| Accent | General American, or neutral British (dry British also plays well) | heavy regional accents (numbers have to stay clear) |
| Use case | Narrative & Story, Conversational, Characters (adult) | Children's content, Animation for kids |
| Practical | premade, or a library voice with **no credit multiplier**, high usage count, clean studio sample, reads numbers well | any voice with a multiplier above x1 (budget) |

Check every candidate's preview on a **phone speaker**. That is where the Short will be heard.
**Check Clover's card for a credit multiplier.** Library voices can carry one. With anything above x1,
Clover is out on budget alone.

### 1.3 Model: quality against credits

Pricing as of December 2026 (ElevenLabs model docs and API pricing page):

| Model | Credits/char (self-serve, UI rule) | API list price per 1K chars | Notes |
| --- | --- | --- | --- |
| Eleven v4 | 1 | $0.08 | most emotive, best quality |
| Eleven v3 | 1 | $0.08 | dramatic delivery, audio tags, 5K-char limit |
| Multilingual v2 | 1 | $0.08 | most stable over long text |
| **Eleven v4 Turbo** | **about 0.5** | $0.04 | v4 family, low latency, audio tags |
| **Flash v2.5 / Turbo v2.5** | **0.5** | $0.04 | "50% lower price per character"; no audio tags |

The docs say only "1 character = 1 credit, excluding multipliers" for the full-rate models, give Flash and
Turbo v2.5 as 50% lower, and list v4 Turbo at the same $0.04 API price as Flash/Turbo. The 0.5 rate for
v4 Turbo is inferred from that price ratio. **The A/B test measures the real rate (1.5 step 4) before any
Short is voiced.**

**Recommendation:** voice all three Shorts on **one half-rate model**, so the narrator sounds the same
across the series.
- First choice: **Eleven v4 Turbo**, if the creative flow offers it at the half rate. It is the newer and
  more expressive half-rate model.
- Fallback: **`eleven_flash_v2_5`** (or Turbo v2.5).
- Check the model id with `creative_get_model_guide` or `creative_get_model_schema`. Both are free reads.
- Full-rate v4 for #1 only is rejected: the narrator's timbre would change between #1 and #2, and it eats the reserve (table below).

### 1.4 Settings

- **Stability 0.5** ("Natural" on v3/v4-style discrete settings). It is the safe middle for a single take:
  lower values give more character and more glitches.
- **Similarity 0.75, speaker boost on.**
- **Style 0.15** (v2.5 models), or 0 if offered only as on/off. Higher style values add instability, and we
  cannot retake.
- **Speed 1.0** at generation. Fit the length afterwards, for free, with
  `toon_short.py voice --target 35 --gap 0.22 --tail 0.45` (pitch-preserving, up to 15% faster). The
  natural read is about 38-40 s.
- **Text format:** paste the `spoken` lines exactly, one per line with a newline between them (1 character).
  - No `[pause]` tags: 7 lines × 8 characters ≈ 56 extra characters.
  - No audio tags: Flash does not support them and may read them aloud, and every tag is billed as characters.
  - Use punctuation for delivery (`...`, `?`).

### 1.5 Credit budget (1,480 credits until 10 Jan 2027)

Rules: one take per Short, `generations_count: 1`, never retry a generation. A flawed take ships, and the
flaw is fixed in the edit (split, tighten, captions carry the words). Re-voicing because the script itself
changed is a new spending decision for the showrunner, not a retry.

**A/B line** (82 characters, the hook plus the dry beat, the same for both voices):
`You drank an energy drink at midnight. I'm your liver. I'm the one doing the work.`

| Step | Characters | Half-rate (0.5) | Full-rate (1.0), for comparison |
| --- | ---: | ---: | ---: |
| A/B: Clover, A/B line | 82 | 41 | 82 |
| A/B: Callum (or the searched dry voice), A/B line | 82 | 41 | 82 |
| Short #1 energy drink (current script; about 460 if the audit's cuts land) | 555 | 278 (230) | 555 |
| Short #2 knuckles | 569 | 285 | 569 |
| Short #3 no sleep | 578 | 289 | 578 |
| **Total spend** | 1,866 | **934** | 1,866 (does not fit) |
| **Reserve left of 1,480** | | **546 (37%)** | -386 |

- **Reserve rule:** keep at least 300 credits until the reset. That covers one emergency re-voice of a single
  Short (for example a fact fix) plus a margin. The rest (about 246) can fund a 4th Short at the half rate.
- **Hybrid option (rejected):** v4 for #1 and v4 Turbo for #2-#3 costs 82 + 555 + 574 = 1,211, leaving 269.
  That is under the reserve, and the voice changes between Shorts.
- **Optional third A/B voice:** +41 credits. Spend it only if the free previews leave a real three-way tie.

### 1.6 A/B protocol (one generation per voice)

1. Before generating, read the balance with `account_get_usage`. Write it down.
2. Generate the A/B line once per voice: same model, same settings, `generations_count: 1`.
3. Listen **blind** on a phone speaker over the scene-1 art. The channel owner scores each clip:
   - (a) "Would this be the voice of a cartoon for under-13s?" (a yes is disqualifying)
   - (b) Does "I'm the one doing the work" land as a dry joke?
   - (c) Are "midnight" and "liver" clear?
4. Read the balance again. If the two clips cost more than about 90 credits, the model is **not** half-rate.
   Stop and re-plan before voicing any Short.
5. Lock the winner's `voice_id`, model and settings for the whole series.

---

## 2. Series sound identity

### 2.1 Signature sting (0-0.3 s): "tick, lub-dub"

- **The sound:** a bright clock **tick** (the series' clock and counter device), then a soft, low **heartbeat
  lub-dub** (the body). Both use existing `build_sfx` kinds:
  - `tick` lands at about 0.025 s.
  - `heartbeat` thumps at 0.02 s (62 Hz) and 0.24 s (55 Hz).
  - Both are over by 0.3 s, and the voice comes in at 0.25 s (the lead). The heartbeat is sub-200 Hz, so it
    does not mask the first word.
  - It replaces the current `impact` at t 0. The impact is 1.2 s of 90→42 Hz plus noise, which muddies the hook word.
- **Making it identical in every Short:** `build_sfx` seeds each cue by its index (`seed = 100 + i`) and pans
  it by index too. Line 1 has no whoosh, so if the sting is always **the first two cues of line 1**, it gets
  seeds 100 and 101 and the same pan every time: bit-identical across the series. Short-specific line-1
  cues always come after the sting.
- **Making it a loop hit, not a restart tell:** every Short's last line ends on a `riser` that peaks at the end
  of the file. On replay, the lub-dub is heard as the payoff of the riser (section 2.5), not as "the video
  restarted". The same applies to the audit's point about the hook text popping in.

```json
"cues": [{"type": "tick", "t": 0.0, "gain": 0.5},
         {"type": "heartbeat", "t": 0.0, "gain": 0.85}]
```

### 2.2 Music bed

- **One progression for the series, a key for each organ.** All three scores already use
  i - VI - iv - V (minor, ending on the major dominant). Keep that as the house harmony. The Short ends on
  V, and the loop resolves it back to i under the sting, so the seam sounds like an arrival.

| Short | Key | Chords (sections) | Tempo feel (the `pulse` heartbeat) |
| --- | --- | --- | --- |
| #1 energy drink | D minor | Dm, Bb, Gm, (D-A open fifth on the turn), A | **speeds up**: 0.6 s → 0.5 s → 0.43 s (100 → 120 → 140 bpm), the caffeine heart racing |
| #2 knuckles | E minor | Em, C, Am, (E-B fifth on the turn), B | **steady 0.5 s** (120 bpm), a counter; it stops for the turn |
| #3 no sleep | C minor | Cm, Ab, Fm, (C-G fifth on the turn), G | **slows down**: 0.5 s → 0.62 s → 0.75 s (120 → 97 → 80 bpm), the brain dragging |

- **The turn section:** a bare open fifth at a lower gain (0.22). The harmony goes hollow after the hit and
  fills back in with V on the next section.
- **Ducking under the voice** (engine settings in `cmd_audio`, kept as they are):
  - The bed is low-passed at 2.4 kHz in `make_bed`.
  - `--music-db -3`, a slow leveller (`--music-level 0.08`), and a 4 dB EQ dip at 2.4 kHz.
  - Side-chain compression keyed by the narration: threshold 0.03, ratio 3, attack 35 ms, release 550 ms.
  - Line gaps are 0.22-0.32 s, shorter than the 550 ms release, so the bed stays ducked through a line and
    only swells in the hush aftermath and the tail. That is the intended feel: felt, not followed.
- **No `drums`:** the engine's drum pattern is a dhol groove, which reads as folk. The only drum we use is
  the hush hit.
- **No `ambience`:** the only kinds are jungle, rain and wind. None fits "inside a body", and wind's
  200-900 Hz band sits on the voice's fundamental and first formant.

### 2.3 SFX grammar (the same in every Short)

| Event | Sound (existing kinds) | Gain |
| --- | --- | --- |
| Every cut | `whoosh`, added automatically at the cut - 0.18 s | 0.32 (engine) |
| **Clock or counter jumps forward** (5 AM, 1 AM, hour 24, 2015...) | `ticks` at t 0 (a decelerating counter "settling" on the new time) | 0.35-0.45 |
| **Rewind** ("Rewind. 12:20.") | `riser` with `dur` 0.6 on "Rewind" (a short up-sweep, like a tape rewinding) | 0.45 |
| **Stamp** (an on-screen number or word lands) | `stamp` on the stamp word; **at most one stamp per line** | 0.6-0.75 |
| Small gags (a caption word, a gesture) | `pop` or `click` | 0.45-0.6 |
| "Slows down" or falls | `drop` | 0.55 |
| Scan or reveal | `shimmer` | 0.4 |
| Ticking clock under a line | `clock` with `dur` | 0.4 |
| **The turn** | `hush` (bed silent for 0.5 s before the word), then the engine's big low drum **on** the word, plus a `stamp` on the same word | stamp 0.8 |

- **The turn: no `boom` on top of the hush drum.** Both are sub-bass hits. Stacked, they muddy each other and
  push the SFX bus peak, and since the bus is peak-normalised that pulls every other cue down. One hit, one word.
- **Hold for the visual director:** the line after the turn should come in on `"in": {"type": "cut"}` (SKILL
  rule), not a whip. All three scripts currently whip.

### 2.4 Hush, then hit

`"hush": [{"line": N, "word": W, "dur": 0.5}]` gates the whole bed (music and pulse) to silence for 0.5 s
before W, with an 80 ms fade-out, and lands the big drum (70 → 40 Hz, 0.9 s) on W.
- The voice and SFX keep going. In #3 the `clock` ticks carry on into the silence, which is good.
- Word times are estimated from letter counts, not aligned. Check the hit in the `--draft` render and nudge it
  with a cue `offset` (±0.1 s) if needed. The engine has no `offset` for the hush itself (section 5).

### 2.5 Loop point

- **Voice:** run `--tail 0.45` instead of the default 0.8. With the 0.25 s lead, the gap across the seam is
  then about 0.7 s, close to a normal line gap, so the replay sounds like the next line.
- **SFX:** the last line's `riser` is set to peak at the end of the file:
  1. Put the riser on a word about 1.5 s before the end.
  2. After the `voice` step, set `dur` = `total_duration` - that word's time. Read it from
     `audio/timing.json`, or from `sfx_cues.json` after a first `audio` run. Re-running `audio` is free.
  3. The riser cuts at its peak, the file's 0.04 s fade removes the click, and the sting's lub-dub lands as
     the hit.
- **Harmony:** the file ends on V and the loop starts on i (2.2).
- **Pulse:** in #1 and #3 the pulse runs to `"end"`, so the heartbeat carries into the sting.
- **Known gap:** the bed fades in over 1.6 s at the head and out over 1.4 s at the tail, so the music dips at
  the seam. The sting and riser cover it, but it is not seamless (fix in section 5).
- **Seam check:** play the mix twice end to end and listen at the join:
  `ffmpeg -stream_loop 1 -i audio/mix_final.m4a -c copy /tmp/loop_check.m4a`

---

## 3. Score and cues JSON per Short

These are keyed to the **current** `text` of each line. `word` matches the first caption word that starts
with it, digits included. Paste each line's `cues` over that line's `cues`, and `score` over `score`. If
the head writer adopts the audit's rewrites, re-key the words marked ⟲.

### 3.1 #1 Energy drink (`01-energy-drink`)

```json
{
 "lines": [
  {"id": 1, "cues": [{"type": "tick", "t": 0.0, "gain": 0.5},
                     {"type": "heartbeat", "t": 0.0, "gain": 0.85},
                     {"type": "pop", "word": "liver", "gain": 0.5}]},
  {"id": 2, "cues": [{"type": "ticks", "t": 0.0, "gain": 0.45},
                     {"type": "stamp", "word": "half", "gain": 0.75}]},
  {"id": 3, "cues": [{"type": "riser", "word": "Rewind", "dur": 0.6, "gain": 0.45},
                     {"type": "click", "word": "stops", "gain": 0.55}]},
  {"id": 4, "cues": [{"type": "ticks", "t": 0.0, "gain": 0.35},
                     {"type": "pop", "word": "work", "gain": 0.55}]},
  {"id": 5, "cues": [{"type": "ticks", "t": 0.0, "gain": 0.35},
                     {"type": "stamp", "word": "half", "gain": 0.55}]},
  {"id": 6, "cues": [{"type": "stamp", "word": "hour", "gain": 0.8}]},
  {"id": 7, "cues": [{"type": "ticks", "t": 0.0, "gain": 0.4},
                     {"type": "clock", "word": "alarm", "dur": 2.0, "gain": 0.4}]},
  {"id": 8, "cues": [{"type": "riser", "word": "reach", "dur": 1.7, "gain": 0.5}]}
 ],
 "score": {
  "sections": [{"from": 1, "chord": ["D2", "A2", "D3", "F3"], "gain": 0.32},
               {"from": 3, "chord": ["Bb1", "F2", "Bb2", "D3"], "gain": 0.32},
               {"from": 5, "chord": ["G1", "D2", "G2", "Bb2"], "gain": 0.3},
               {"from": 6, "chord": ["D2", "A2"], "gain": 0.22},
               {"from": 7, "chord": ["A1", "E2", "A2", "C#3"], "gain": 0.32}],
  "pulse": [{"from": 2, "to": 4, "period": 0.6, "note": "D1", "gain": 0.3},
            {"from": 4, "to": 6, "period": 0.5, "note": "D1", "gain": 0.33},
            {"from": 7, "to": "end", "period": 0.43, "note": "D1", "gain": 0.35}],
  "hush": [{"line": 6, "word": "hour", "dur": 0.5}]
 }
}
```

Notes:
- Line 6 hush moves from "cut" to **"hour"** (the `-1 HOUR` stamp word). The current script has a hush drum
  on "cut" and a `boom` on "hour" 0.8 s later, which is two hits.
- ⟲ If the audit's turn line is adopted ("...it stole an hour of sleep. And people didn't notice."), keep
  hush and stamp on "hour" and add `{"type": "pop", "word": "notice", "gain": 0.5}` for the
  `DIDN'T NOTICE` stamp. That is a pop, not a second stamp.
- ⟲ If line 5's half-life sentence is cut, drop its `stamp`.
- ⟲ If line 7 becomes "5 AM. Alarm in 2 hours.", the word "Alarm" still matches.
- ⟲ If line 8 changes to "...You open another can...", move the riser to "open".
- Line 8's riser `dur` is a placeholder. Set it after the voice step (2.5).

### 3.2 #2 Knuckles (`02-knuckles`)

```json
{
 "lines": [
  {"id": 1, "cues": [{"type": "tick", "t": 0.0, "gain": 0.5},
                     {"type": "heartbeat", "t": 0.0, "gain": 0.85},
                     {"type": "pop", "t": 0.0, "gain": 0.75}]},
  {"id": 2, "cues": [{"type": "stamp", "word": "arthritis", "gain": 0.7},
                     {"type": "pop", "word": "pop", "gain": 0.5}]},
  {"id": 3, "cues": [{"type": "riser", "word": "Rewind", "dur": 0.6, "gain": 0.45},
                     {"type": "slide", "word": "pull", "gain": 0.55}]},
  {"id": 4, "cues": [{"type": "pop", "word": "Pop", "gain": 0.85},
                     {"type": "pop", "word": "bursting", "gain": 0.45}]},
  {"id": 5, "cues": [{"type": "ticks", "t": 0.0, "gain": 0.35},
                     {"type": "shimmer", "word": "filmed", "gain": 0.4},
                     {"type": "stamp", "word": "born", "gain": 0.75}]},
  {"id": 6, "cues": [{"type": "ticks", "word": "cracked", "gain": 0.4},
                     {"type": "stamp", "word": "Never", "gain": 0.65}]},
  {"id": 7, "cues": [{"type": "ticks", "t": 0.0, "gain": 0.35},
                     {"type": "click", "word": "No", "gain": 0.5},
                     {"type": "stamp", "word": "link", "gain": 0.65}]},
  {"id": 8, "cues": [{"type": "riser", "word": "bending", "dur": 1.4, "gain": 0.5}]}
 ],
 "score": {
  "sections": [{"from": 1, "chord": ["E2", "B2", "E3", "G3"], "gain": 0.32},
               {"from": 3, "chord": ["C2", "G2", "C3", "E3"], "gain": 0.32},
               {"from": 5, "chord": ["A1", "E2", "A2", "C3"], "gain": 0.3},
               {"from": 6, "chord": ["E2", "B2"], "gain": 0.22},
               {"from": 7, "chord": ["B1", "F#2", "B2", "D#3"], "gain": 0.32}],
  "pulse": [{"from": 3, "to": 5, "period": 0.5, "note": "E1", "gain": 0.33},
            {"from": 6, "to": "end", "period": 0.5, "note": "E1", "gain": 0.3}],
  "hush": [{"line": 5, "word": "born", "dur": 0.5}]
 }
}
```

Notes:
- Line 1 keeps the knuckle **pop at t 0** after the sting: the knuckle cracks on the "lub". Line 8's riser
  peaks into it, so the replay lands on the crack, as the script intends.
- Line 5's `boom` on "born" is replaced by the hush drum plus a stamp.
- Line 7 had two stamps; "No" becomes a click.
- The pulse stops for the turn (line 5) and comes back after it.

### 3.3 #3 No sleep (`03-no-sleep`)

```json
{
 "lines": [
  {"id": 1, "cues": [{"type": "tick", "t": 0.0, "gain": 0.5},
                     {"type": "heartbeat", "t": 0.0, "gain": 0.85},
                     {"type": "pop", "word": "brain", "gain": 0.5}]},
  {"id": 2, "cues": [{"type": "ticks", "t": 0.0, "gain": 0.45},
                     {"type": "stamp", "word": "drunk", "gain": 0.75}]},
  {"id": 3, "cues": [{"type": "riser", "word": "Rewind", "dur": 0.6, "gain": 0.45},
                     {"type": "stamp", "word": "already", "gain": 0.55}]},
  {"id": 4, "cues": [{"type": "ticks", "t": 0.0, "gain": 0.3},
                     {"type": "drop", "word": "slow", "gain": 0.55}]},
  {"id": 5, "cues": [{"type": "ticks", "t": 0.0, "gain": 0.35},
                     {"type": "click", "word": "0.10%", "gain": 0.45},
                     {"type": "stamp", "word": "Over", "gain": 0.7}]},
  {"id": 6, "cues": [{"type": "clock", "word": "woke", "dur": 1.5, "gain": 0.4},
                     {"type": "stamp", "word": "midnight", "gain": 0.8}]},
  {"id": 7, "cues": [{"type": "click", "word": "all", "gain": 0.45},
                     {"type": "pop", "word": "late", "gain": 0.55}]},
  {"id": 8, "cues": [{"type": "riser", "word": "play", "dur": 1.6, "gain": 0.5}]}
 ],
 "score": {
  "sections": [{"from": 1, "chord": ["C2", "G2", "C3", "Eb3"], "gain": 0.32},
               {"from": 3, "chord": ["Ab1", "Eb2", "Ab2", "C3"], "gain": 0.32},
               {"from": 5, "chord": ["F1", "C2", "F2", "Ab2"], "gain": 0.3},
               {"from": 6, "chord": ["C2", "G2"], "gain": 0.22},
               {"from": 7, "chord": ["G1", "D2", "G2", "B2"], "gain": 0.32}],
  "pulse": [{"from": 2, "to": 4, "period": 0.5, "note": "C1", "gain": 0.3},
            {"from": 4, "to": 6, "period": 0.62, "note": "C1", "gain": 0.33},
            {"from": 7, "to": "end", "period": 0.75, "note": "C1", "gain": 0.3}],
  "hush": [{"line": 6, "word": "midnight", "dur": 0.5}]
 }
}
```

Notes:
- Line 5's two hits ("percent" stamp plus "Over" boom) become a click and one stamp, so the turn's hit one
  line later stays the biggest moment.
- The click's word "0.10%" is the caption token. It normalises to "010", which matches.
- Line 6's `clock` ticks keep running into the hush silence, then the drum and stamp land on "midnight".

---

## 4. Mix spec

| Target | Value | How the engine gets there now | Gap |
| --- | --- | --- | --- |
| Integrated loudness | **-14 LUFS** (±0.5) | `mix_soundtrack.py` two-pass `loudnorm`, **default -15**; `cmd_audio` does not pass `--lufs` | yes, see 5.3 |
| True peak | **≤ -1.0 dBTP** on the final file | `loudnorm TP=-1.5`, then `alimiter limit=0.708` (-3 dBFS sample peak) after it, then AAC 256k | the -3 dBFS limiter fights a -14 target, see 5.3 |
| Voice above bed | **≥ 10 dB** (aim 14-18 dB) | ducking and levels above; the doc's reference is music near -30 LUFS under a -15 mix, about 15 dB | not measured by `audio`, see 5.4 |
| Loudness range | ≤ 8 LU | short, ducked, limited | none |
| SFX | loudest hit no more than about 3 LU above the voice's momentary level | the SFX bus is **peak-normalised** (loudest cue at -1 dBFS, then `--sfx-db -2`), so cue gains are relative to the loudest cue | keep gains as given, and the hush drum in the bed |
| Hush | bed at 0 for 0.5 s, voice continues | `hush` | none |
| Loop | seam gap about 0.7 s, no click | `--tail 0.45`, `fade_out` 0.04 | bed dips at the seam, see 5.2 |

**Checks after `audio` (free, local):**

```bash
P=films/insideyou/01-energy-drink
# 1) loudness and true peak of the final file (and again on out/short.mp4 after render)
ffmpeg -hide_banner -i $P/audio/mix_final.m4a -af ebur128=peak=true -f null - 2>&1 | tail -14
# 2) voice vs ducked bed: re-run the mixer by hand with the same settings plus --stems and -14
python3 .claude/skills/cinematic-film/scripts/mix_soundtrack.py --project $P \
  --voice audio/narration.m4a --sfx audio/sfx.wav --music audio/score.wav --out audio/mix_check.m4a \
  --music-db -3 --sfx-db -2 --duck-ratio 3 --duck-threshold 0.03 --music-level 0.08 --music-eq-dip 4 \
  --fade-in 0.02 --fade-out 0.04 --lufs -14 --stems
for f in narration.m4a mix_check_music.wav; do
  ffmpeg -hide_banner -i $P/audio/$f -af ebur128 -f null - 2>&1 | grep -m1 " I:"; done
# voice I minus music I must be >= 10 dB. If it is less, lower --music-db to -6 and re-run.
```

- The stem and the narration are both taken before the master gain, and `loudnorm linear=true` applies one
  gain to everything, so their difference holds in the final mix.
- Until 5.3 is applied, `audio/mix_check.m4a` from the command above is a valid -14 LUFS / -1.5 dBTP master.
  Copy it over `mix_final.m4a` before `render`. That is a file in the project's output folder, not a code change.

---

## 5. What in the engine blocks this, and the smallest fix (described, not applied)

### 5.1 `pulse` given as an object crashes `make_bed` (blocks all three Shorts today)

- **Data fix:** write `"pulse"` as a list (done in every block in section 3).
- **Code guard** in `toon_short.py` `make_bed`, once, after `sc = ...`:
  ```python
  for key in ("pulse", "ambience", "drums", "hush"):
      if isinstance(sc.get(key), dict):
          sc[key] = [sc[key]]
  ```
- Also correct SKILL.md, which documents `pulse` as a single `{...}`.

### 5.2 No seamless loop for the bed

The first section fades in over 1.6 s, the last fades out over 1.4 s, and there are 50 ms edge fades. The
music dips to near silence at the seam.

**Fix:** support `"score": {"loop": true}` in `make_bed`:
1. Synthesise `N + 2 s`.
2. Give the first section a 0.02 s attack instead of 1.6 s.
3. Let the last section run on past the end.
4. Add the overflow (`m[N:]`) onto `m[:len overflow]`, then trim to N.
5. Skip the 50 ms head and tail fades.

About 8 lines. The loop's ending chord (V) then rings into the opening (i).

### 5.3 Loudness target and limiter are hard-coded

- `cmd_audio` never passes `--lufs` (so -15).
- The post-limiter at `limit=0.708` (-3 dBFS) caps peaks 2 dB below what -1 dBTP allows. That costs
  loudness, or squashes the voice, at -14.

**Fix:**
1. In `cmd_audio`, add `"--lufs", str(p.script.get("mix", {}).get("lufs", -15))` to the `mix_soundtrack.py` call.
2. Change the limiter to `limit=0.794` (-2 dBFS sample peak, which leaves AAC overshoot margin under -1 dBTP).
3. Set `"mix": {"lufs": -14}` in each Inside You `script.json`.

Three tokens of code, and other projects keep their -15.

### 5.4 The voice-over-bed level is never measured

**Fix:** in `cmd_audio`, add `"--stems"` to the `mix_soundtrack.py` call, then print
`I(narration) - I(mix_music.wav)` with two `ebur128` runs (about 6 lines). Fail loudly below 10 dB.
Workaround until then: section 4, check 2.

### 5.5 No stinger or motif primitive

There is no pitched one-shot, and the bed's chords have a 1.6 s attack, so a melodic sting in the first
0.3 s is impossible. The SFX sting in 2.1 works around this. For a real musical logo:
- **Fix:** add `score.motif` in `make_bed`, e.g. `{"t": 0.0, "notes": ["D4", "A4", "F5"], "step": 0.07, "gain": 0.4}`.
  For each note, add a plucked sine (`sin(2π f t) · exp(-t/0.25)` plus a 2nd harmonic) at `t + k·step`
  into `m`. About 6 lines, reusing `hz()`.
- The same intervals transposed per Short's key would give a series motif that also changes with the organ.

### 5.6 No cue anchored to the end of the file

A cue's `t` is relative to its line start only, so the loop riser's `dur` must be hand-set after the voice step.

**Fix:** in `cmd_audio`, accept `"end": s` on a cue. Set `t = p.total - s`, and for a riser set `dur = s`.
That is 2 lines. Example: `{"type": "riser", "end": 1.5, "gain": 0.5}`.

### 5.7 Small

- `hush` has no `offset`. The hit lands on the estimated word time (letter-proportional, not aligned), with
  no way to nudge it. Fix: `tw = p.W(line, h["word"]) + h.get("offset", 0.0)` in both hush loops.
- The hush gates only the bed. An auto whoosh landing inside the 0.5 s window would break the silence.
  That cannot happen with the current mid-line hush words, but keep hush words at least 0.6 s after a line start.

---

Sources for model pricing: [ElevenLabs model overview](https://elevenlabs.io/docs/help-center/technical/what-models-do-you-offer-and-what-is-the-difference-between-them),
[ElevenLabs API pricing](https://elevenlabs.io/pricing/api),
[ElevenLabs help: Eleven v3 cost](https://help.elevenlabs.io/hc/en-us/articles/35869113958801-How-much-does-it-cost-to-generate-using-Eleven-v3),
[ElevenLabs help: character counting](https://help.elevenlabs.io/hc/en-us/articles/49101802985105-How-is-character-length-calculated).
