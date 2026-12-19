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
