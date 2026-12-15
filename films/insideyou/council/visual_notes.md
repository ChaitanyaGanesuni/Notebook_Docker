# Visual notes: round 1 (visual director & animator)

Files: `organs.py`, `01-energy-drink/draw_scenes.py`. Frames: `vd_before_01.jpg` (before),
`vd_after_01.jpg` (after, the same contact-sheet command at t = 1.7 s), `vd_new_characters.jpg` (knuckle and brain).
No credits spent. Nothing committed.

## What changed and why

### The liver (audit §2 rows 1 and 4, Risk 3)
| Change | Why |
| --- | --- |
| New silhouette: a rounded right lobe tapering to an upturned tip, a notch, and a small green gallbladder peeking out underneath | The old wedge read as "a red blob". The gallbladder is the one detail that says "liver" at 1/4 size. |
| `glossy()` rebuilt: a darker core (form) shadow bottom-right, a rim light in the grade's colour, bounce light from below, a broad sheen plus a sharp specular, a thin dark contour | It looks like a lit 3D form and keeps its edge on any background. |
| A soft glow behind each character in the grade's light colour | Red on red was the main separation problem. Now red sits on navy, violet, grey or gold, with a halo. |
| Face 22% bigger, with eye sockets, bigger pupils on shock, curved brows, dimples; the face slides toward where it looks | It reads from a thumbnail, and the slide sells a head turn. |
| Arms are tapered, shaded tubes with a mitten hand (thumb, cuff, fist creases when gripping). Back arms come out from behind the silhouette; front arms have a shoulder ball and a contact shadow | They attach believably and can hold things. |
| Scene 4 rebuilt: the left arm reaches into the vessel and plucks an orb, tosses it over the head, and the right fist crushes it into sparkles at chest height, all on a 1.4 s cycle. The mouth stays clear | Audit: it read as "gagging". Now it reads as "working". |
| Squash/stretch anchored at the base (`sq`); breathing by default; an impact squash when the can lands; a squash on the scene 4 crush and the scene 6 stamp | It feels alive and has weight. |
| Arm poses can be names (`down up hips wave point shrug fright hold flop`) or `(hx, hy, front, grip)` offsets, blended with `lerp_arms()` | Hands can reach props and move between poses without popping. |

### Composition and colour (audit §2, Risks 3 and 4)
- **A colour grade per clock time** (`GRADES`, `body_bg(grade=...)`): midnight navy with phone glow (1, 8) → 12:20 night blue (3) → 1 AM indigo (4) → 3 AM violet (5) → the turn in a grey-blue spotlight, the "hush" (6) → 5 AM dawn coral (2) → sunrise gold with light shafts (7). Each scene is recognisable at 1/4 size, and the night is told by colour.
- **Bigger character**: the liver is about 1000 px wide at the home size of 1.2 (the old shape at 1.22 was about 930 px, with a smaller face). Scene 2 is a 1.55 close-up face punch. The smallest is 1.05 (scene 6, a deliberate wide "hush" shot in the spotlight).
- **"YOUR LIVER"** tag with a pointer on frame 1, at y about 800 (31%), clear of the hook text (13-23%).
- **Caption band 68-78% is calm** in every scene: no hands, props or text there. All the action is in y 690-1690 and x 144-1296.
- **Scene 6 source line** is at y 1515-1585 (below 62%). "DIDN'T NOTICE" stamps if the line contains a word starting with "notic".
- **Scene 5 gauge** moved to the left edge (x 165-360): nothing sits near the like/comment rail. It no longer repeats scene 2's "50%". It drains to about two thirds at 3 AM (5 h half-life: 0.5^(3/5) ≈ 0.66), with a "HALF / 5 AM" mark, so it adds the "5 hours to drop by half" idea. No percentage is printed.
- **Scene 3**: the brain is now a character (small, sleepy, with Z's) and says "I'M TIRED" in a big speech bubble. A caffeine orb plugs the signal, and on "stops" a red X crosses it out and the Z's stop. The prop is on the left and the liver is on the right.
- **Scene 7 differs from scene 2**: a bright sunrise instead of dim dawn, a wide shot of the liver flattened (sq 0.84) instead of a close-up, and a phone alarm screen (7:00 AM, SNOOZE) that buzzes on "alarm" instead of the clock. "2 HRS" moves to the top left.
- **Seamless loop**: scene 1 and the end of scene 8 are drawn by one function (`midnight_frame`) on scene 1's clock (`tt = A.t - A.dur` in scene 8). The can comes down on "another", hangs, then drops for 0.8 s and lands on the last frame. The pose blends to scene 1's frame-0 pose (shock, left arm up, right hand on the can, looking up at it). Checked: **scene 8 at A.t = dur is pixel-identical to scene 1 at A.t = 0** (max difference 0) for dur 0.9, 2.5, 3.5 and 6 s, and with "another" missing, early or late. The impact (scene 1's t = 0 "impact" cue) lands on the first frame of the replay.

### New characters (`vd_new_characters.jpg`)
- `knuckle()` for Short #2: a finger segment (nail on top, knuckle creases at the joint), warm subsurface shading (`sss`). It takes the same parameters as `liver()`, plus `bubble` (a gas bubble in the joint) and `pop` (it bursts: the crack).
- `brain()` for Short #3: gyri folds, a cerebellum and a brain stem behind. Same parameters, plus `zzz` (floating Z's).
- All three share one rig, `toon(cv, SPEC, ...)`, so expressions, arms, squash, sweat and grades work the same way. The new expressions are `strain` and `drowsy`.

### Robustness
- Scenes read words only through `A.w("word")`, which defaults to the line's hit word. `has_word()` gates the optional stamp. Nothing else is hard-coded.
- I rendered 864 frames with no errors: every scene at A.t = -0.6, -0.2, 0, 0.33, mid, dur-0.05, dur, dur+0.3 and dur+0.6, for dur 0.9, 2.5 and 6 s, with and without word timings, and with and without a hit.
- `python3 draw_scenes.py` regenerates the stills in `art/` (untracked).

## Remaining issues (for the debate)
1. **Camera move at the loop (renderer, not the art).** Line 8 has `"move": "in"` and ends zoomed in, while line 1 starts at its first zoom. The art loops exactly, but the camera will jump unless line 8 ends at line 1's starting framing: give line 8 `"move": "out"` or none, or end line 1's move where line 8's starts. The top hook text also pops in on the replay. Showrunner and hook specialist to decide.
2. **Scene 8 needs about 0.8 s after "another"** for the drop to read. The default `--tail 0.8` gives this. If the writer ends on "another", keep the tail.
3. **I have not checked a full render with the burned captions and badges**: no narration exists yet (`audio/takes` is empty). I checked layout against guide lines on the contact sheet instead. Once the voice is in, do a `--draft` render and look at the cuts.
4. **Fact check**: "HALF / 5 AM" and the about-two-thirds level at 3 AM assume the average half-life of about 5 h. The fact editor should confirm the picture is OK given the hedged "about".
5. **The front-arm shoulder ball** reads slightly as a lump at full size. It is fine at feed size.
6. **Knuckle**: it reads as a finger, which is right for "cracking your knuckles". From the outside, the joint bubble is a stylisation, and the pop is subtle. Make it bigger in #2's crack beat. The brain stem can read as a tongue in some poses.
7. **Scene 3's brain** is small (0.56) next to the liver, by design. If the writer cuts the "I'm tired" signal, drop it.
