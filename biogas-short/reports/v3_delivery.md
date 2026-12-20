# Biogas Short v3: delivery notes

**File:** `out/final_v3.mp4` (rendered from the project, not re-encoded from v1 or v2)
**Sources kept untouched:** `out/final_3d.mp4` (v1) and `out/final_v2.mp4` (v2)
**Tools used:**
- Remotion 4 with @remotion/three, rendered headless through SwiftShader WebGL
- edge-tts for the voice
- Procedural music and sound effects, synthesised in `scripts/generate-audio.mjs`, so there are no copyright issues
- ffmpeg/ffprobe and OpenCV for checks (`scripts/qa_gate.py`, `scripts/analyze_visuals.py`)

## 1. Original vs improved

| Metric | v1 (`final_3d.mp4`) | v2 (`final_v2.mp4`) | **v3 (`final_v3.mp4`)** | Top-video median / target |
|---|---|---|---|---|
| Duration | 60.2 s | 33.4 s | **27.8 s** | 25–30 s (brief) |
| Opening line | "One village…" (slow, starts on black) | "This blue flame is burning yesterday's cow dung…" | **"Can cow dung actually power your kitchen?"** | question or payoff-first |
| First word spoken | 0.5 s+ | frame 2 | **frame 1 (0.03 s)** | 0.08 s |
| Frame-0 brightness (0–255) | 0.8 (black) | 120 | **109** (with the big title) | ≥ 90 |
| First 3 s brightness / motion | 56 / 0.9 | 128 / 12.4 | **105 / 4.3** | 123 / 4.8 |
| Whole-video brightness | 61 | 110 | **105** | ≥ 85 |
| Longest time on one view | 8.2 s | 2.0 s | **1.0 s** | ≤ 3.0 s |
| New views per 10 s | 6.3 | 9.6 | **9.7** | 8.7 |
| Words per minute | 153 | 182 | **188** | 166 |
| Longest pause / silence at end | — / 1.5 s | 0.26 / 0.10 s | **0.23 / 0.09 s** | < 0.35 / ≤ 0.2 s |
| Loudness | — | −14.8 LUFS | **−14.5 LUFS** | −14 ± 1 |
| On-screen statistics | several | 25 kg, 8 ft, 2 h (unsourced) | **none, except "about 1:1"** | only sourced claims |
| Scene titles | stop labels | stop labels | **large animated beat titles** | n/a |
| Ending | follow card | cow-dung-gas question | **LPG question card, seamless loop** | opinion question + loop |
| Automated checks (`scripts/qa_gate.py`) | not run (predates the script; fails at least the duration, frame-0, first-3 s, longest-view and tail-silence checks) | 16/16 | **16/16** | all pass |

**Export check (ffprobe):**
- Video: H.264 High, 1080×1920, 30 fps, yuv420p, 835 frames, about 24 Mb/s.
- Audio: AAC-LC at 48 kHz, 189 kb/s.
- Duration: 27.84 s.

**Visual check:** I viewed a 22-frame contact sheet across every scene, plus `data/keyframes/final_v3.jpg` and the splice frames.

**Note:** frames 0–166 were re-rendered after a brightness fix and joined to the main render at frame 167. The camera path is identical from that frame on, so the join is invisible (checked frame by frame).

## 2. Every change implemented

### Hook (0–2 s)
- The video opens on a lit blue-flame close-up from frame 0. The burner blooms in over 6 frames, with a synthesised "whoomp" ignition sound and burner roar.
- The full question **"CAN COW DUNG POWER YOUR KITCHEN?"** is on screen from frame 0, with COW DUNG and KITCHEN in gold, and settles in with a slight zoom. The narration says "Can cow dung actually power your kitchen?" starting at about 0.03 s.
- No logo, intro card or handle.
- At 2.0 s there is a whip transition (motion blur, punch-in and whoosh) to a low close-up of the dung heap: the "curiosity" reveal.

### Scene order
It now follows the 7-scene brief exactly:

| # | Time | Visual | On-screen title |
|---|---|---|---|
| 1 | 0.0–2.0 s | Blue flame close-up, push-in | Can cow dung power your kitchen? |
| 2 | 2.0–6.1 s | Dung heap close-up, then pull back to reveal the cowshed and cows | It starts with something unexpected! |
| 3 | 6.1–10.3 s | Mixing tank, a 1:1 dung/water guide, then follow the inlet pipe down | Mixed with water to create slurry |
| 4 | 10.3–16.6 s | Underground cutaway; push in on glowing microorganisms in the slurry | Microorganisms break down organic matter without oxygen |
| 5 | 16.6–20.8 s | Gas filling the dome, a photo of a real home plant, glowing gas particles flowing along the pipe to the house | Biogas is produced and collected |
| 6 | 20.8–24.9 s | Fly in through the kitchen window; the flame ignites under the pot; orbit | Waste becomes useful cooking fuel! |
| 7 | 24.9–27.8 s | Golden-hour aerial of the whole working system, then a whip back into the frame-0 flame | Would you use this instead of LPG? / Tell me in the comments 👇 |

### Accuracy
- Removed every on-screen figure that came from me rather than from a source: "25 kg of dung a day", "8 feet underground" and "2 hours of cooking a day". The fertilizer/fodder loop was also dropped because it was not in the brief.
- The only quantity left is "about one to one" for dung to water. That is the standard mixing guidance for household digesters, and it is phrased as approximate.
- No claims about gas yield or savings.

### Animation and camera
- The camera path was rebuilt around the new beats, with a fresh framing about every 1–2.5 s and no static holds.
- Whip transitions on the three hard cuts: into the dung, into the aerial, and back into the flame for the loop.
- Golden-hour lighting on the kitchen and aerial, so the last frame matches the first.
- The existing good assets were kept: cows, cowshed, mixing tank, cutaway digester, microorganism glow, gas pipe particles and kitchen.

### Captions and typography
- Each scene has a large animated title (Poppins Black, uppercase) whose words pop in one by one. Keywords are in gold: COW DUNG, BIOGAS, DIGESTER, SLURRY, KITCHEN, COOKING, FUEL, LPG, MICROORGANISMS.
- Narration captions are at most 3 words per page and timed to the voice's word timestamps (frame-accurate). Keywords are uppercase gold Poppins 900 at 92 px; other words are white at 82 px. All captions have a dark stroke and shadow for contrast.
- The captions are hidden during the hook, so the question appears once, big.
- All text stays inside the Shorts safe zone:
  - top ≥ 230 px;
  - captions at y ≈ 1180;
  - nothing in the bottom 380 px or the right 140 px.
- Removed the data widgets (gauges, depth ruler, numbered pins) so there is less text on screen.

### Voice and sound
- New energetic, conversational script: 87 words in 27.8 s (188 words per minute).
- Pauses between words are capped at 0.24 s, and there is no leading or trailing silence.
- New synthesised sound effects:
  - burner ignition and roar at frame 0 and when the stove lights;
  - gas hiss as the gas enters the pipe;
  - bubbles and pops on the microorganism and biogas beats;
  - whooshes on transitions.
- The music is a subtle procedural piano and pad bed at −18 dB under the voice, with sound effects at −12 dB, so the voice always leads. The final mix is normalised to about −14 LUFS.

### Engagement and loop
- The end question is the one you specified: "Would you use this instead of LPG?". It is a genuine opinion question, not a request for likes or follows.
- The last second pushes into exactly the frame-0 flame framing, and the card clears 0.5 s before the end, so the replay is seamless.

### Export
H.264 High, yuv420p, 1080×1920 (9:16), 30 fps, CRF 18, AAC 192 kbps at 48 kHz, MP4. No black bars and no watermark.

## 3. Final voiceover script

> **[Hook]** Can cow dung actually power your kitchen?
> **[Surprise]** It starts with something unexpected: fresh cow dung, straight from the shed.
> **[Process]** Mix it with water, about one to one, into a smooth slurry.
> **[Digester]** The slurry slides into a sealed underground digester, where microorganisms break it down, without oxygen.
> **[Gas]** That makes biogas. It collects under the dome, then flows out through a pipe.
> **[Result]** All the way to the stove, as a clean blue flame. Waste becomes cooking fuel.
> **[Engagement]** Would you use this instead of LPG? Tell me in the comments.

## 4. Title options

1. Can Cow Dung Actually Power Your Kitchen? 🔥
2. This Blue Flame Runs on Cow Dung
3. How Cow Dung Becomes Cooking Gas (3D)
4. From Cowshed to Kitchen Stove: Biogas Explained
5. Cow Dung → Free Cooking Gas? Here's How It Works

## 5. Description

> Can cow dung really cook your food? Yes: inside a sealed underground biogas digester, microorganisms break down cow dung without oxygen and release biogas, a mix of mostly methane that burns with a clean blue flame. Here's the whole journey in 3D: dung → slurry → digester → gas pipe → kitchen stove.
>
> Would you switch from LPG to biogas? Tell me in the comments 👇
>
> #biogas #renewableenergy #science #3danimation #shorts

The "mostly methane" wording in the description is standard (biogas is typically 50–70% methane). It isn't spoken in the video.

## 6. Hashtags (5)

`#biogas` `#renewableenergy` `#science` `#3danimation` `#shorts`

## 7. Cover/thumbnail frame

Use **frame 0** (`reports/v3_cover.jpg`): the blue flame under the copper pot with "CAN COW DUNG POWER YOUR KITCHEN?" in large type. It is the brightest, highest-contrast frame and it states the question.

The alternative is the cutaway with glowing microorganisms (about 13.8 s), if you want the cover to say "science".

## 8. Why it should perform better

- **First frame.** v1 opened on black (luma 0.8). v3 opens on a lit flame plus a bold question, so the viewer sees the payoff and the curiosity gap at the same moment. That is the H1/H3 hook pattern most common in the top-50 Shorts we analysed (`reports/viral_teardown.md`).
- **Pacing.** The narration starts within 0.05 s, and the top outliers started speaking at a median of 0.08 s. It runs at 188 words per minute against a viral median of 166 and v1's 153. It has no pauses longer than 0.24 s and lasts 27.8 s instead of 60 s, so the "% viewed" metric gets a much better base.
- **Visual novelty.** A new view every 1–2.5 s, plus whip-cut pattern interrupts at 2 s and 25 s.
- **Clarity.** There is one idea per beat, and each beat's title states the point, so the video still works with the sound off.
- **Rewatch and comments.** The loop ending lands back on frame 0, and the final opinion question ("instead of LPG?") is relevant to the many viewers who use LPG.
- **Trust.** There are no invented statistics, which removes "that's not true" comment risk.

**No view count is guaranteed.** Reaching 1 million views depends on the channel, the topic and the algorithm. This edit maximises the factors under our control.

## 9. What could not be implemented, and why

| Request | Status | Why / manual workaround |
|---|---|---|
| "Show cow dung being collected" (a person with a shovel or basket) | Partly done: dung heap with a spade, then the cowshed and cows | There is no rigged human character in the project, and I didn't fabricate one. Workaround: add a stock clip or a Mixamo-rigged character in the kitchen and collection shots. |
| "Someone cooking" | Partly done: a pot on the lit burner | Same reason, no human model. |
| "No robotic narration" (fully human-sounding voice) | edge-tts neural voice (Andrew Multilingual) at +10% rate | This is the best free voice available here. For a more human read, re-voice the script with ElevenLabs or a real narrator, then run `npm run audio3d`; captions and cues re-time automatically from the word timestamps. ElevenLabs needs an API key, and it spends your credits. |
| Licensed or stock music | Procedural original score instead | It is copyright-safe by construction. You can swap in a track from the YouTube Audio Library in `scripts/generate-audio.mjs` (keep it at about −18 dB under the voice). |
| More realistic fluid simulation of the slurry | Kept the existing animated slurry surface and particle flow | A real fluid simulation (for example Blender Mantaflow) is far too slow to render on a CPU-only cloud container. |
| A live playback preview | Verified instead with contact sheets of every scene, an ffprobe stream check, and the automated checks in `scripts/qa_gate.py` (luma, motion, novelty, silence, loudness, caption timing) | There is no human playback in this environment. |
