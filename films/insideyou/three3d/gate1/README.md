# Gate 1: three.js character test

- `character_test.mp4`: 4 s, 1080x1920, 30 fps, silent. A frame-0 hook (the can's tab snapping open,
  fizz in the air), a push-in, then a pull-back that reveals the liver (a startled hop with squash and
  stretch, then a shocked face and talking mouth shapes), then a crane up as the brain drifts in (heavy
  sleepy lids, a blink and a yawn).
  Overlays: the series badge, the clock badge, top text (frames 0-2 s) and word-timed captions at 68%.
- `contact_sheet.jpg`: frames at 0, 1.0, 1.8, 2.6, 3.2 and 3.8 s.
- `model_sheet.jpg`: each cast member in 4 poses (rest, talking "ah", shocked + squash, blink + stretch).

Rebuild: `cd three3d && npm i && node render.js scene_test.js out.mp4` (about 45 s on this machine:
WebGL2 on SwiftShader, about 0.35 s a frame; time comes from the frame number only, so it is deterministic).
