# Production notes

## Phase 8: tools checked

| Tool | Status | Used for |
|---|---|---|
| FFmpeg | ✅ installed | mux, encode, cover text, contact sheet, loudness checks |
| Python 3 + numpy, scipy, soundfile | ✅ (venv) | sound design, mix, alignment |
| Kokoro-82M (TTS) | ✅ local, free | the voice (the series' locked 60/40 Michael:Puck blend) |
| faster-whisper | ✅ local | word timestamps (captions and cue timing) |
| three.js 0.170 + Playwright Chromium (SwiftShader) | ✅ | all 3D, rendered frame by frame (deterministic) |
| OpenCV | ❌ not installed | not needed: frames were checked with ffmpeg stills and contact sheets |
| MoviePy | ❌ not installed | not needed: FFmpeg did the editing directly |
| Blender | ❌ not installed | three.js does the 3D (also a channel rule) |
| AI image/video generation (Higgsfield, Canva, ElevenLabs connectors) | available, **not used** | Channel rules: no ElevenLabs, and no paid generation without asking. Generated clips would also break character consistency. |

## How it was built (rebuild commands)
```
cd films/fitness/05-sugar-v2
VENV/bin/python ../../insideyou/tools/prosody_voice.py . voice.json   # narration.wav + timing.json
VENV/bin/python words.py                                              # Whisper word times, unprompted, mapped to the script
VENV/bin/python build_audio.py                                        # align.json, SFX, music bed, -14 LUFS mix
cd ../three3d
node render.js scene_short5v2.js /tmp/pic.mp4                         # 771 frames, about 1.2-1.6 s per frame
node render.js scene_short5v2_cover.js - --stills /tmp/cov --list 80  # a caption-free cover frame
cd ../05-sugar-v2 && python3 finish.py /tmp/pic.mp4 /tmp/cov/f0080.png
```

## Quality control (Phase 10)

| Check | Result |
|---|---|
| Does the first second grab attention? | Frame 0 is the liver itself, glowing, with "30 DAYS." on screen, a boom and a push-in. |
| Can you follow it without sound? | Yes: big text per scene (habit, cravings, 41 children, 9 days, 7.2% → 3.8%, Day 1 → 30, could you do it?) plus word captions. |
| Captions readable on a phone? | 96 px condensed bold with a dark outline, at y 1250 (inside the safe zone, above the Shorts UI). |
| Does every scene add to the story? | One idea per shot: habit, temptation, turn, study, result, choice, question. |
| Dead time? | None. The longest gap between lines is 0.44 s (a held beat before the CTA). |
| Character consistency | One rigged character throughout: same face, hair, shorts, skin and build. |
| Scientific claims | One study, quoted as the paper reports it (abstract checked on PubMed). "Controlled study" was avoided because there was no control group. v1's unsupported "same weight" claim is removed. |
| Smooth transitions | A 3-frame smear on cuts, colour flashes for the X-ray switches, eased camera moves (no shake). |
| Clear narration | Ducked music (about -28 LUFS under the voice), a -14 LUFS master, a limiter, no clipping. |
| Satisfying payoff | He takes the water over the cola on "a new habit", with the day counter hitting 30 and an impact. |
| Last frame links to the first | The final 0.6 s dives into the liver at frame 0's framing; see `output/loop_seam.jpg`. |

## Fixed after the frame-by-frame review of the first full render
- The sternum rendered as a solid grey box in the X-ray. Removed (the ribs alone read better).
- The day badge stayed on the last frame and broke the loop seam. It now hides for the final 0.6 s, so the last frame matches frame 0.
- The fatty liver read as orange, like a sweet potato. It's now a browner tissue base with yellow fat flecks and a softer clearcoat.

## Limitations (honest)
1. **"Ultra-realistic" is not fully reached.** This is real-time three.js on a CPU renderer: no path tracing, no hair simulation, a CC0 body with modest face detail.
   - It looks like a clean, semi-realistic 3D explainer, not a film studio's.
   - Closing the gap needs a GPU renderer (Blender Cycles or Unreal) or paid generation. Both are outside the channel's rules unless you approve them.
2. **Expressions are limited** to the rig's brows, eyelids, jaw and blinks. He can't smile. The cravings close-up uses a furrowed brow and a downward gaze.
3. **The fingers wrap the can and bottle approximately.** The prop is placed from the hand's real position each frame, so it never floats, but the finger curl isn't a full grip solve.
4. **Voice.** The brief asks for a deep documentary voice. I kept the channel's locked Kokoro blend for consistency across the series; it's free but still a synthetic voice. A deeper Kokoro voice (am_onyx or am_fenrir) is one setting change if you want to try it.
5. **Music** is the channel's CC0 track, rebuilt as tension → build → resolution, not a bespoke score.
6. **No 1M-views guarantee.** This maximises the measurable things (hook, sound-off clarity, pacing, loop, accuracy); reach still depends on how viewers respond.
