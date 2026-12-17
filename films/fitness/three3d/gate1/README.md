# Gate 1: Rook in three.js

- `gate1_test.mp4`: 5 s, 1080x1920, 30 fps, silent.
  - 0-1.7 s: wide shot of push-up reps on the rooftop deck. The 3D calendar flips from Day 1 to Day 30, with a "3 x 10" dose chip.
  - 1.7-3.2 s: side-on form check. The hips sag, with a red glow, a red dashed body line and a red cross; then they lift, the line turns green and a check pops in.
  - 3.2-5.0 s: low camera push-in on the chest. The near arm fades to a ghost, the pecs show as X-ray muscle fibre, then a dashed ring, a bouncing arrow and a check.
  - Two-line top text on every shot (white setup line, big yellow keyword) and the DAY 30 CLUB brand chip.
- `contact_sheet.jpg`: frames at 0.0, 0.9, 1.4, 2.0, 2.8, 3.4, 3.9 and 4.6 s.
- `model_sheet.jpg`: Rook standing with Fibi (a block-out), the double-biceps pose with the chest X-ray on, and the push-up top position.

Rebuild: `cd three3d && npm i && node render.js scene_gate1.js out.mp4` (about 70 s: WebGL2 on SwiftShader,
about 0.45 s a frame). Time comes from the frame number only, so every render is identical.

Code: `toonkit.js` is the Inside You toon kit (toon rim shader, ink outlines, eyes, mouths); `rook.js` holds the
mascot (a joint-driven puppet with push-up and standing poses, the X-ray shader, the ghost arm) and Fibi;
`set.js` holds the rooftop set, calendar, check and cross marks, dashed ring and arrow.
