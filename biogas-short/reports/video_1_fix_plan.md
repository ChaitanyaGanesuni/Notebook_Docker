# `video_1.mp4` audit and fix plan

**Video audited:** `video_1.mp4` → `out/final_3d.mp4`, the Style B 3D diorama: 60.2 s, 1080×1920, 30 fps.

**Channel:** new, so there is no channel history to compare against.

**Benchmark:** the 15 measured viral samples in `reports/viral_teardown.md` §4, using the same analyzer (`scripts/analyze_visuals.py`), plus the transcripts of the Top 50.

## 1. Side-by-side scorecard

| Metric | video_1 | Viral median (15) | Gap | Verdict |
|---|---:|---:|---|---|
| **Frame-0 brightness** (luma 0–255) | **0.8** (black) | 129 | Frame 0 is pure black: the video fades in from black | ❌ critical |
| **First-3 s brightness** | **56** | 123 | 2.2× darker | ❌ |
| **First-3 s motion** (optical flow) | **0.9** | 4.8 | 5× less movement | ❌ |
| First-3 s contrast (luma std) | 35 | 51 | flat, muddy | ❌ |
| Whole-video brightness | 61 | 130 | | ❌ |
| **Longest same view** | **8.2 s** (52–60 s), 5 s (1–6 s), 5 s (47–52 s) | 3.0 s | the hook itself holds one wide shot for 5 s | ❌ |
| New view per 10 s | 6.3 | 8.7 | | ⚠️ |
| Duration | 60.2 s | 32 s (the share of 2x+ hits drops above 60 s: 14% vs 29% at 45–60 s) | | ⚠️ |
| First spoken word | 0.03 s | 0.0 s | | ✅ |
| Narration WPM | 153 | 166 (Zack-style 165–185) | slightly slow | ⚠️ |
| Mid-video pauses | max 0.45 s | ~0 | ok | ✅ |
| **Dead air at end** | **1.5 s** (last word 58.7 s, file ends 60.2 s) | 0 | breaks the loop | ❌ |
| Loudness | -14.5 LUFS | -10.8 | YouTube normalizes to about -14, so this is fine | ✅ |
| Caption words on screen | 5–7 per page, top third (y≈300), 76–90 px | 2–3, lower-middle (≈75% height) | | ❌ |
| HUD elements on screen at once | up to 5 (header, dots, gauge/chip, polaroid, pins) | 0–1 | | ⚠️ |
| **Placeholder in CTA** | **"FOLLOW @yourhandle"** + watermark "@yourhandle" | real handle with a specific promise | | ❌ critical |
| CTA formula | "Which stop surprised you most? Send this to someone who farms and follow for more" | outcome line → instant loop, or "Follow for the next route" | generic | ❌ |
| Hook sentence | "This farm hasn't paid for cooking gas in years. The secret is a five-stop journey…" | H1/H2: subject + consequence in 2 s | abstract, with no visible subject on screen | ⚠️ |
| Hook visual (keyframes 0–3 s) | black, then a small, dark, wide diorama with tiny pins | hero subject filling 40–70% of the frame | | ❌ |
| 3D asset polish | cows read as smooth blobs at 10 s; terrain is good | photoreal humans and animals, macro push-ins | | ⚠️ |

## 2. Prioritized fix list (ranked by expected impact on viewed-vs-swiped-away rate, then completion)

| # | Time | Problem (measured) | Fix (code level) | Impact |
|---|---|---|---|---|
| **1** | 0.00–0.30 s | Frame 0 is black (luma 0.8); `Dips` fades in from black | Remove the opening fade in `src/hud3d/Overlay3D.tsx` → `Dips`, keeping only the s5 transition dip. Frame 0 must be a fully lit picture | ★★★★★ swipe rate |
| **2** | 0–3 s | Wide, dark establishing shot; the subject is tiny; motion 0.9 | **Open on the payoff:** a macro shot of the blue flame igniting on the chulha, so the "free gas" is visible in frame 0. Then fly the camera *down the gas pipe into the digester cutaway* by 2.5 s (the cross-section is the niche's strongest asset, H1/H4). Add 2–3 keys to `src/three/cameraPath.ts` for hook frames 0–90 at ≥0.4 units per frame. Reuse the s3 digester and s4 flame scenes, since all assets already exist | ★★★★★ |
| **3** | 0–8 s | Hook line is abstract and slow (0.42 s pause at 2.7 s) | Rewrite with H2/H1 in under 2 s, e.g. **"This blue flame is burning yesterday's cow dung."** then **"Two cows, one pit, and this family hasn't bought gas in years. Here's how, in five stops."** Update `script/storyboard_3d.json` hook text; run `npm run audio3d` | ★★★★☆ |
| **4** | whole | Mean luma 61, first 3 s 56 (benchmark 123) | `src/three/timeOfDay.ts`: raise `exposure` (dawn 0.95→1.35, mist 1.0→1.25, sunset 1.05→1.25), lift `hemiI` by +0.25, cut `fogDensity` in mist by ~40%. Replace the dawn hook light with **morning**. Keep night only for the final ≤4 s, at exposure 1.6 with brighter lamps. Target ≥110 luma in the first 3 s and ≥90 overall (re-measure with the analyzer) | ★★★★☆ retention |
| **5** | 1–6, 6–9, 47–52, 52–60 s | Same view for up to 8.2 s | Replace hold keys with a **continuous follow-the-material camera**: dung → slurry → bubble → pipe → flame → fertilizer, with a new framing at least every 2.5 s (tighter FOV and push-ins on every cue word). In `cameraPath.ts`, remove the `E("s3")+12` hold and the CTA static wide; add mid-keys at each `C(...)` cue. Rule: `max_same_view_sec ≤ 3` in QA | ★★★★☆ |
| **6** | whole | 60.2 s, 153 WPM | Trim to **42–48 s**: drop "Left in a heap it's a smelly problem", merge s2 into two lines, shorten s5. Set edge-tts `rate: "+12%"` (≈170 WPM) in `storyboard_3d.json` → `meta.tts.rate` | ★★★☆☆ completion |
| **7** | 53.5–60.2 s | Generic CTA, `@yourhandle` placeholder, 1.5 s dead air, dark ending (luma ≈30) | End on a **loop line** that leads back into frame 0: *"…and that fertilizer feeds the cows that make tomorrow's flame."* Cut the audio tail to ≤0.1 s after the last word (`DUR3D` = last word end + 3 frames). Replace the CTA pills with a single pinned-comment trigger: **"Would you cook on cow-dung gas? 👇"** Set a real handle in `src/data3d/timeline.ts` → `HANDLE`, or hide the watermark if none is set | ★★★☆☆ rewatch + comments |
| **8** | whole | 5–7-word caption pages at the top, 76–90 px | `src/hud3d/EditorialCaptions.tsx`: pages of ≤3 words, `top` ≈ 1180 (lower-middle, above the bottom UI safe zone), 84 px Inter 800 white with a heavy shadow, keyword in gold. Break on every 3rd word | ★★★☆☆ |
| **9** | whole | Up to 5 HUD items at once | Header: keep the "NO. n" label only for 1.2 s at each stop, then fade it. Remove the progress dots and world chips; keep **one** data widget per stop (gauge or ratio). Show the polaroid only in the hook | ★★☆☆☆ |
| **10** | 8–18 s | Blob-like cows at medium distance | Keep cows small or backlit with a slow push-in, or swap in a higher-fidelity CC0/CC-BY cow and credit it. Fill the frame with the dung → bucket action rather than cow close-ups | ★★☆☆☆ |
| **11** | whole | No motion SFX | Add a whoosh on each camera fly (`public/sfx`), bubble pops in the digester and a gas *fwoomp* on ignition. Keep the voice 6–8 dB above the bed | ★★☆☆☆ |
| **12** | packaging | Title "5 stops that turn cow dung into free cooking gas" | Title: **"How Cow Dung Becomes Free Cooking Gas 🔥"** (How/Why plus an emoji pattern, 7 words). First frame = the flame (it doubles as the thumbnail) | ★★☆☆☆ |

## 3. Proposed new script (about 45 s at +12% rate). Needs your confirmation before I change code.

| Beat | Line | Visual |
|---|---|---|
| Hook 0–2.5 s | "This blue flame is burning yesterday's cow dung." | Macro on the chulha flame igniting (frame 0 lit), then the camera dives down the pipe into the glowing digester cutaway |
| Hook 2.5–5 s | "This family hasn't bought cooking gas in years. Here's the whole trick, in five stops." | Pull out through the dome to the farm, morning light; stop pins pop in |
| 1 Cowshed | "One: two cows drop twenty-five kilos of dung a day." | Push in on a bucket filling, with the gauge |
| 2 Mixing tank | "Two: mix it one-to-one with water, and it slides into the dark." | Follow the slurry down the inlet pipe |
| 3 Digester | "Three: eight feet underground, bacteria with no oxygen turn it into methane." | Cutaway, bubbles rise, camera rides a bubble up |
| 4 Kitchen | "Four: the gas rises up a pipe to a clean blue flame. Two hours of cooking, every day." | Ride the pipe up to the stove |
| 5 Fields | "Five: what's left is rich fertilizer…" | Slurry onto fields, fodder grows (golden hour, bright) |
| Loop | "…that grows the grass, that feeds the cows, that makes tomorrow's flame." | Camera returns to the same flame macro as frame 0, so the loop is seamless |
| On-screen comment bait | "Would you cook on cow-dung gas? 👇" (pinned comment and final 1.5 s text, no voice) | |

## 4. Pre-render QA gates (to be added to `VIRAL_RULES.md`, Phase 4)

- **Analyzer thresholds** (`analyze_visuals.py`): frame-0 luma ≥ 90, first-3 s luma ≥ 100, first-3 s motion ≥ 3, `max_same_view_sec` ≤ 3.
- **Tail silence:** ≤ 0.2 s.
- **No placeholders:** `grep -r "@yourhandle"` in `src/` must be empty.
- **Duration:** ≤ 50 s.
