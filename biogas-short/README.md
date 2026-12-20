# biogas-short: programmatic 9:16 explainer (Remotion)

This project renders **"How one village biogas plant powers a whole farm"**. It is a 1080×1920, 30 fps short in the `STYLE_A_2D_CUTAWAY` style.

The video is one SVG world with a cutaway of the ground beneath it. A spring-driven virtual camera moves around that world. Every visual beat is timed to a word in the voiceover.

## Pipeline

```bash
npm install
pip install edge-tts            # free TTS
npm run audio                   # TTS + word timings + music/SFX mix  (add -- --reuse-tts to skip re-synthesis)
npm run previews                # 6 QA stills -> out/previews/  (or: node scripts/render-previews.mjs 120 900 ...)
npm run render                  # -> out/final.mp4 (H.264, CRF 18, yuv420p)
npm run studio                  # live editing in Remotion Studio
```

| Step | File | Output |
|---|---|---|
| Script, retention beats, camera keys and cues | `script/storyboard.json` | the single place to make changes |
| TTS with word timestamps | `scripts/tts_edge.py` (edge-tts) or ElevenLabs `/with-timestamps` | `public/_tmp/*.mp3` and `*.words.json` |
| Trim, frame-snap, concat, music at −18 dB, SFX, loudness at −14 LUFS | `scripts/generate-audio.mjs` | `public/voiceover.mp3`, `public/mix.mp3`, `src/data/captions.json`, `src/data/timeline.ts` |
| Visuals | `src/world/*` (diorama), `src/components/*` (CameraRig, AnimatedCaptions, CalloutBadge, KeywordLabel, HudWidgets, FlowArrow, Icons), `src/scenes/Scene_*.tsx` | — |

### How timing works

- Each scene is synthesized on its own. Its length is snapped to whole frames, so the audio never drifts from the visuals.
- Each `cue` in the storyboard names a spoken word. The pipeline turns it into an absolute frame in `CUES`, about 2 frames before the syllable.
- Camera keys (`at: "word"`) are resolved the same way.
- Scenes use `CUES.xxx` with `spring()` and `interpolate()` only. There are no CSS transitions.

### Editing the script

1. Change the text, cues or camera keys in `script/storyboard.json`.
2. Run `npm run audio`. Every frame number is regenerated.
3. If a cue word is no longer spoken, the script stops and lists the words that are available.

### Switching TTS

- Set `meta.tts.voice` or `meta.tts.rate` to change the voice.
- For ElevenLabs, run `TTS_PROVIDER=elevenlabs ELEVENLABS_API_KEY=... [ELEVENLABS_VOICE_ID=...] npm run audio`.

### Swapping in custom assets

- **Music**: replace the procedural bed in `generate-audio.mjs`. Decode your track into `mL`/`mR`; it stays at −18 dB under the voice.
- **Characters and buildings**: edit or replace the SVG components in `src/world/`. Positions are set in `src/world/constants.ts` (`LAYOUT`).
- **Handle**: change `meta.handle` in the storyboard.
- **Brand font**: drop a `.woff2` into `public/fonts/` and update `src/Root.tsx`.

### Safe zones

`SAFE` in `CalloutBadge.tsx` keeps text away from the platform's interface:

- 210 px from the top and 230 px from the bottom.
- Lower half: text stays left of x=900, clear of the like/share buttons.

World-anchored labels are clamped into these bounds automatically. Run `npm run previews` to check them.

---

# Style B: 3D diorama version (`Main3D` → `out/final_3d.mp4`)

The same topic, restructured as a numbered five-stop journey (`NO. 1 · THE COWSHED` … `NO. 5 · THE FIELDS`). Time of day moves forward at each stop: dawn, morning, noon, misty afternoon, sunset, night. It is a real-time 3D scene built with **three.js** (`@remotion/three` + react-three-fiber + drei + postprocessing). Remotion renders it frame by frame in headless Chromium using SwiftShader WebGL (`--gl=swangle`), so no GPU is needed. **Blender** (`bpy`) is used offline to build and optimise the assets.

```bash
pip install bpy edge-tts                 # Blender as a Python module (asset building only)
npm run assets3d     # CC0 Poly Haven textures/HDRIs/models -> decimated GLBs; procedural cows; Wikimedia photos
npm run audio3d      # voiceover + word captions + cinematic piano bed  (add -- --reuse-tts)
npm run previews3d   # QA stills -> out/previews/3d_*.png   (or add frame numbers: ... 400 1050)
npm run render3d     # -> out/final_3d.mp4 (H.264 CRF 18, yuv420p).  About 2 s/frame on 4 CPU cores.
```

| Part | File |
|---|---|
| Script, stops, time of day, cues | `script/storyboard_3d.json` |
| CC0 assets (Poly Haven) and credits | `scripts/fetch-assets.py`, then `public/3d/CREDITS.txt` |
| Blender decimation to a triangle budget (for software WebGL) | `scripts/blender/optimize_models.py` |
| Blender procedural zebu cows (skin modifier, voxel remesh, animated head/tail nodes) | `scripts/blender/build_cows.py` |
| Polaroid photos with attribution (freely licensed, Wikimedia Commons) | `scripts/fetch-photos.py` → `src/data3d/photos.json` |
| World layout (metres) and pins | `src/three/layout.ts` |
| Terrain, soil cut face, half-section brick digester | `src/three/Terrain.tsx` |
| Cowshed, cows, dung heap, mixing tank, gas pipe | `src/three/Farm.tsx` |
| House with real window/door openings and kitchen | `src/three/House3D.tsx` |
| Instanced vegetation, fodder field, fireflies | `src/three/Nature.tsx` |
| Glowing route line and pins | `src/three/Route.tsx` |
| Sky, fog and light presets blended per stop | `src/three/timeOfDay.ts` |
| Hermite camera flythrough keyed to spoken cues (orbit, window pass-through, cut) | `src/three/cameraPath.ts` |
| Canvas, shadows, Bloom, ACES tone mapping, Vignette | `src/three/Scene3D.tsx` |
| HUD layers: gold header and progress dots, editorial captions (Inter + Lora italic keywords), gauges, ratio bars, projected 8 FT depth ruler, world-anchored chips, route map, Polaroids, CTA | `src/hud3d/*` |

HUD elements that point at 3D objects use `project(frame, [x,y,z])`, which runs a matching camera, so they stay attached to the depth ruler, chips and pin numbers.

The heavy assets (`public/3d/tex`, `hdri`, `opt/*.glb`) are gitignored. Run `npm run assets3d` to regenerate them. The cows, audio and photos are committed.

If Wikimedia rate-limits the photo fetch, re-run `python3 scripts/fetch-photos.py` later. It keeps the photos it already has, and Polaroids without a photo are skipped.

## Viral reverse-engineering pipeline

| Step | Command | Output |
|---|---|---|
| Collect metadata | `python3 scripts/scrape_viral_data.py` (yt-dlp; needs a home IP) or `--import-apify data/apify_*.json` | `data/videos_raw.json` (outlier score, like/comment rate, top50/bottom20/top15) |
| Visual/audio metrics | `python3 scripts/analyze_visuals.py data/samples_metrics.json data/samples/*.mp4` | brightness, motion, new-view rate, longest static view, LUFS, silence, keyframe grids |
| Patterns | `python3 scripts/analyze_patterns.py > data/patterns.json` | hooks, WPM, first-speech time, title features, duration buckets |
| Reports | — | `reports/viral_teardown.md`, `reports/video_1_fix_plan.md` |

Transcripts, sample MP4s and their keyframes are gitignored (third-party content).
