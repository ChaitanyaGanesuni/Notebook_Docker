# Inside You in 3D: the plan

Short version: keep everything the earlier sessions decided about **what** we say and how it sounds.
Change **how it looks**: the 2D skia cartoons become real 3D characters built and rendered in three.js.
Cost: free (open-source three.js, headless Chromium, ffmpeg, Kokoro voice). No ElevenLabs anywhere.

## What carries over (unchanged)

- **Format:** `FORMAT.md`, "Inside You, Minute by Minute". One body part narrates the hours after one
  ordinary thing you did: hook in 1.5 s, a clock badge, one sourced turn fact, a loop ending.
- **Scripts:** Short #1 = Script A from `council/decisions_r2.md` (energy drink, 8 lines, ~27-31 s).
  #2 knuckles and #3 no sleep from their `script.json`, rewritten in Script B's rule-of-three pattern.
- **Voice:** Kokoro, the locked 60/40 `am_michael`/`am_puck` blend through the prosody engine
  (`tools/r2_proto/sound/D_blend64.json` and `prosody_voice.py`; this is the file the brief calls
  `voice_blend.json`, which was never written under that name: it gets copied there when we voice #1).
  The brain's "I'm tired?" uses a second stock Kokoro voice. Whisper is for timing only.
- **Sound:** toon-short's synthesised SFX (crack, fizz, ticks, stamps, riser), the ACE-Step bed
  (`music/acestep_bed_01.flac`) or a code-made one, mixed to -14 LUFS, at most -1.3 dBTP.
- **Captions and packaging:** word-timed captions from `audio/words.json` (up to 3 words, current word
  yellow, at 68% of the height), the `INSIDE YOU · #N` corner badge, the clock badge, the source line on
  the turn, title, description with sources, 3-5 hashtags + #Shorts, pinned comment, "not made for kids".

## What changes: the picture

| | Before (2D) | Now (3D) |
| --- | --- | --- |
| Characters | flat skia drawings (`organs.py`) | three.js meshes: toon shading, ink outline, soft shadows |
| Motion | 2D pans and zooms | real camera moves (push, orbit, crane), squash and stretch, blinking, mouth shapes |
| Frame 1 | a posed organ | the action already happening (the can cracking, fizz in the air) |
| Look | generic | one recurring cast, same design in every episode, so the channel is recognisable at feed size |

## The cast (one design, every episode)

- **Liva the liver (hero).** Dark-red, wedge-shaped, big eyes, tired night-shift worker. Narrates any
  Short about food, drink, alcohol or medicine.
- **The brain (co-star).** Pink, folded, sleepy eyelids. Gets the one-word jokes ("I'm tired?").
- **Villain objects.** Grinning "everyday" things with angry brows: the energy-drink can first (an
  invented "VOLT" brand, never a real one), then soda bottle, phone, cigarette, sugar cube.
- Later heroes, same kit (eyes, mouth, arms, outline): heart, stomach, knuckle joint, kidneys, tooth.

Every character is built from the same parts in `three3d/cast.js`, so a new one is an afternoon, not a week.

## The pipeline

1. `three3d/scene_*.js` builds the scene. Time comes from the **frame number** (`t = frame / 30`), never the clock.
2. `three3d/render.js` opens it in headless Chromium (WebGL2 on SwiftShader, checked working here), calls
   `renderFrame(n)` for each frame and grabs the canvas with `toDataURL`, piping the frames to ffmpeg.
3. Mouth shapes are driven by `audio/words.json` (word times from Whisper), the same file the captions use.
4. Overlays (captions, badges, top text, source line) are drawn on top of each frame in the same page
   with the channel font `fonts/cond.ttf`, following the toon-short caption rules.
5. ffmpeg muxes the 3D picture with the toon-short mix; then the gate in `decisions_r2.md`.

## Gates

1. **Character test** (this step): liver, can and brain in one 4 s scene, contact sheet + MP4 to the owner.
2. **Short #1 in 3D**, checked against the decisions_r2 gate (words.json passes, "half" by 3.0 s, 27-31 s,
   caption band clear, last frame matches frame 0), preview under 30 MB.
3. **#2 and #3 proposals + posting plan:** 3 a week for 6 weeks, one series, no kids' content.
