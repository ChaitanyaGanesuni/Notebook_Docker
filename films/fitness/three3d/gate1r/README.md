# Gate 1 (realistic): the athlete in three.js

- `gate1_realistic.mp4`: 6 s, 1080x1920, 30 fps, silent.
  - 0-2.2 s hook: "WHAT HAPPENS IF YOU DO 100 PUSH-UPS A DAY?" The athlete stands in a real gym while the
    calendar counts Day 1 -> 30 and his body morphs from soft (Day 1) to lean and muscular (Day 30).
  - 2.2-4.0 s form check: a side-on push-up, the hips sag (red dashed body line + cross), then lift (green line + check).
  - 4.0-6.0 s: a low front push-in. The chest turns into an X-ray of the pectoralis major (fibres fanning to a
    white tendon at the armpit), with a dashed ring, a label and a check.
- `contact_sheet.jpg`: 8 frames across the 6 s.

How it's made (all free, all from code):
- Body, skeleton, skin weights, skin texture, hair, brows, lashes, eyes, sneakers: MakeHuman assets, released
  CC0 (github.com/makehumancommunity/makehuman and files2.makehumancommunity.org). `human/build_human.py` bakes
  them into one rigged `athlete.glb` with a Day 1 -> Day 30 morph target.
- Gym: the Poly Haven "Crossfit Gym" HDRI (CC0), projected onto the ground, plus real soft shadows.
- `three3d/athlete.js`: physical skin (sheen, a little clearcoat for sweat, a soft subsurface tint), the X-ray
  muscle shader, shorts cut in the shader, and the pose solver (bones aimed at world points, 2-bone IK, so
  hands and toes stay planted).
- `three3d/scene_gate1r.js`: shots, a bloom and film-grain grade, and 2D callouts projected from 3D points.

Rebuild: `cd three3d && npm i && node render.js scene_gate1r.js out.mp4` (about 2.2 s a frame on SwiftShader).
Rebuild the GLB: `python3 human/build_human.py <makehuman dir> human/athlete.glb` (inputs listed in the script).
