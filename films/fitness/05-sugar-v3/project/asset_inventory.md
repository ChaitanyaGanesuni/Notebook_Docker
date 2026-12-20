# Asset inventory

Everything is free and open, made in code or CC0. No paid generation was used, no ElevenLabs, and no downloaded footage.

| Asset | Source | Licence | Where |
|---|---|---|---|
| Character (body, rig, belly variant, Day 30 morph) | MakeHuman | CC0 | `human/athlete_belly.glb` |
| Skin, hair, eye and shoe textures | MakeHuman system assets | CC0 | `human/tex/` |
| Skin shader (X-ray glass, fresnel rim, subsurface look) | written for the channel | ours | `three3d/athlete.js` |
| Liver, gallbladder, ribcage | procedural three.js geometry + shader (this rebuild) | ours | `three3d/anatomy.js` |
| Kitchen set, can, bottle, sugar cubes | procedural three.js geometry + canvas textures (this rebuild) | ours | `three3d/kitchen.js` |
| Reflections | three.js RoomEnvironment (procedural) | MIT (three.js) | in the scene |
| Font "Cond" | the channel's caption font | as in `fonts/` | `fonts/cond.ttf` |
| Voice | Kokoro-82M, voices am_michael 60% + am_puck 40% | Apache-2.0 | `audio/narration.wav` |
| Word timing | faster-whisper small.en | MIT | `audio/words.json` |
| Music | "Inspiration" (FreePD) | CC0 / public domain | `music/Inspiration.mp3` |
| Sound effects | synthesised in code (`build_sfx.py`, plus can-open, fizz and scan hum in `build_audio.py`) | ours | `audio/sfx.wav` |
| Renderer | three.js 0.170 in headless Chromium (Playwright) | MIT | `three3d/render.js` |

## Reused from v1
The character, the skin shader, the caption/HUD style, the voice settings, the music track and the SFX library.

## New in v2
`anatomy.js`, `kitchen.js`, `scene_short5v2.js`, `scene_short5v2_cover.js`, and the new script, voice, words, mix and finish files in `05-sugar-v2/`.

## Brand safety
- The can says only "COLA · 330 ml" on a plain red-to-maroon gradient: no logo, no wave stripe, no real brand's typeface.
- The water bottle says "WATER".
