# VIRAL_RULES.md: production rules for every Short

These rules come from `reports/viral_teardown.md`: 288 Shorts, 58 transcripts, and 15 videos measured frame by frame.

**[GATE]** rules are checked automatically by `scripts/qa_gate.py`. A video that fails a gate does not ship.

## 1. Hook (0–3 s), which decides viewed-vs-swiped

| Rule | Target | Why (data) |
|---|---|---|
| **[GATE] Frame 0 is a lit picture** | frame-0 luma ≥ 90/255; no fade-in from black | viral median 129. v1 opened black (0.8) |
| **[GATE] First word by 0.15 s** | voice starts at frame ≤ 4 | 15/15 winners speak at 0.0 s |
| **[GATE] Movement from frame 1** | first-3 s optical flow ≥ 3.0 | viral median 4.8; v1 had 0.9 |
| **[GATE] Bright opening** | first-3 s luma ≥ 100 | viral median 123 |
| Hero subject large | subject fills ≥ 40% of the frame at frame 0; no wide establishing shot | every top-15 keyframe grid |
| Payoff visible first | show the *result* (flame, explosion, cross-section) before explaining it | Zack: bullet → skull by 2 s; Hornbill cross-section by 3 s |
| Inside reveal by 3 s | cutaway, x-ray or "inside" camera move within the first 90 frames | the niche's core payoff |

### Approved hook templates (write the first sentence from one of these)

| ID | Formula | Example |
|---|---|---|
| H1 | **In-medias-res consequence:** subject + surprising verb + stake, in under 2 s | "This blue flame is burning yesterday's cow dung." |
| H2 | **Second-person scenario:** "If you… / You… / Order… / Insert…" | "If you breathe through your mouth instead of your nose…" |
| H3 | **Named-object authority:** "This is the [specific thing], [superlative]" | "This is the Iranian Shahed 136…" |
| H4 | **Visible experiment:** someone does X on camera and the result appears in 3 s | "He dipped his gloved hand into bacteria, then shook…" |
| H5 | **"Did you know" + number promise** | "Did you know this train passes five amazing places…" |

Banned openers:
- "In this video…"
- "Hey guys"
- "Today we'll learn…"
- A greeting, logo sting or title card
- Any sentence with no concrete noun in its first 5 words

## 2. Pacing and retention

| Rule | Target |
|---|---|
| **[GATE] Longest same view** | `max_same_view_sec` ≤ 3.0 s (viral median 3.0) |
| **[GATE] View-change rate** | `new_view_per_10s` ≥ 7 (viral median 8.7) |
| **[GATE] Duration** | ≤ 50 s; sweet spot 30–45 s. Over 60 s is banned (lowest share of 2x+ hits, 14%) |
| Narration speed | 160–185 WPM (viral median 166). edge-tts `rate: "+12%"` gives ≈ 174 |
| No pauses | gaps between sentences ≤ 0.3 s |
| Camera grammar | a continuous follow-the-material camera (the object travels, the camera rides along). Push in on every cue word; hard cuts are allowed only on a new location |
| Story shape | consequence → mechanism → twist → outcome, chained with *but / so / then*. For list formats, numbered stops with one fact each |

## 3. Look

| Rule | Target |
|---|---|
| **[GATE] Overall brightness** | whole-video luma ≥ 85 (viral median 130). Night scenes only as a deliberate, short beat with strong highlights |
| Saturation | first-3 s saturation ≥ 80 |
| Lighting presets | use `morning`, `noon`, `sunset` or `golden`. `mist` is allowed only with fog density ≤ 0.007. `night` is never longer than 4 s |
| Asset polish | weak models (blob animals) stay small in frame or out of focus; the camera does the work |

## 4. Captions and HUD

| Rule | Target |
|---|---|
| Words on screen | ≤ 3 per page |
| Position | lower-middle: `top` ≈ 1180 px of 1920 (above the Shorts UI, below the subject) |
| Type | 86 px Inter 800 in white with a heavy shadow; keyword 96 px in gold |
| HUD density | at most **one** data widget per stop, in the upper third. No progress dots or floating chips |
| Stop labels | show for ≤ 1.5 s at each stop, then remove |
| Hook frame | no header, label or watermark in the first 1.5 s |

## 5. Audio

| Rule | Target |
|---|---|
| **[GATE] No leading silence** | `leading_silence_sec` = 0 |
| **[GATE] No tail silence** | silence after the last word ≤ 0.2 s (the loop depends on it) |
| **[GATE] No mid gaps** | 0 silences ≥ 0.35 s below -35 dB |
| Loudness | integrated -14 ± 1 LUFS (YouTube normalizes to about -14) |
| SFX | a whoosh on every camera fly or cut; a pop or ding on each number; bloops for liquid or gas. SFX sit about 12 dB under the voice |
| Music | low bed at -18 dB under the voice; no lyrics |

## 6. Ending, loop and CTA

| Rule | Target |
|---|---|
| **[GATE] No placeholders** | no `@yourhandle`, `TODO`, `lorem` or `XXX` anywhere in `src/`, `script/` or captions |
| Loop | the last line runs into the first line, and the last frame matches frame 0's framing. For example: "…that makes tomorrow's flame." → "This blue flame…" |
| CTA formula | **no "follow for more" / "like and subscribe"**. Approved: (a) a polarizing yes/no comment question on screen ("Would you cook on cow-dung gas? 👇") with no voice; (b) a specific promise, "Follow for the next [specific thing]" (Peelwick: "Follow for the next route") |
| Handle | show it only if a real handle is set (`meta.handle`); otherwise hide it |

## 7. Packaging

- **Title:** 5–8 words using a How/Why/What or story pattern plus one emoji, for example "How Cow Dung Becomes Free Cooking Gas 🔥". Avoid "X VS Y" spec titles (65% of underperformers).
- **Topic:** must touch something universal (your food, body, money or home). Pure spec-sheet topics underperform even within their own channel.

## 8. Pre-render QA checklist (run `python3 scripts/qa_gate.py out/<file>.mp4`)

1. `grep` for placeholders: blocks on any hit.
2. Storyboard target ≤ 50 s, and the TTS rate is set.
3. Captions: the first word starts at frame ≤ 4, the tail after the last word is ≤ 0.2 s, and no gap is ≥ 0.35 s.
4. After rendering, the analyzer gates from sections 1–5 must all pass:
   - frame-0 luma ≥ 90
   - first-3 s luma ≥ 100
   - first-3 s motion ≥ 3.0
   - `max_same_view_sec` ≤ 3.0
   - new views ≥ 7 per 10 s
   - whole-video luma ≥ 85
   - no leading or tail silence
   - duration ≤ 50 s
5. Visually check the keyframe grid in `data/keyframes/<file>.jpg` (0, 1, 2, 3, 10, 25 s and the end): frame 0 must look like a thumbnail.
