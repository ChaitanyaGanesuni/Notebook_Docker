# Inside You #1 in 3D: energy drink (Script A)

`out/short.mp4` (30.6 s, 1080x1920, 30 fps, -14 LUFS) and `out/preview.mp4` (9.5 MB). Packaging is in `packaging/upload_kit.md`; the cover is `packaging/cover.jpg`.
`out/stills.jpg` is one frame every 0.5 s. `out/frame0_vs_last.jpg` shows the loop seam.

Rebuild (all free; VENV is a Python 3.11 venv with kokoro, torch 2.6 CPU, faster-whisper, soundfile and scipy):

    VENV/bin/python ../tools/prosody_voice.py . voice.json     # Kokoro 60/40 michael/puck blend (+ af_nicole for the brain's "I'm tired?")
    VENV/bin/python ../tools/words_json.py .                    # real word times; fails on a wrong or missing word
    VENV/bin/python build_audio.py                              # align.json, cues, crack+fizz, ACE-Step bed, mix, mouth envelope
    (cd ../three3d && npm i && node render.js scene_short1.js /tmp/pic.mp4)   # about 6 min on 4 CPU cores
    VENV/bin/python gate.py /tmp/pic.mp4                        # mux + the decisions_r2 gate -> out/short.mp4, out/preview.mp4
