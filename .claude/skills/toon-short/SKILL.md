---
name: toon-short
description: >-
  Makes a narrated cartoon Short (9:16, 45-75 s) from a script: one cartoon
  picture per line (stick figures drawn in code for free, still or animated with
  motion that carries across the cuts, or AI pictures kept on-model with a
  character reference sheet), whip, tilt, push and flash transitions, camera
  moves timed to the narrator's words, burned word-by-word captions, a year tag,
  synthesized sound effects, score and ambience. Use for "make a cartoon short",
  "stickman video", "animated history short", "toon explainer", "faceless
  cartoon channel", or turning a true story into a vertical illustrated video.
---

# toon-short

A Short in this style is one picture per narration line, held and moved. Motion comes from the
camera: a push in, a pan, a punch-in on the hit word, a shake on a slam, a white flash on a date
jump. With AI pictures a 60-second Short costs about 15 images and one voice take. Pictures drawn
in code cost nothing and can also animate: characters walk, salute, look up and hand things over,
and that motion carries through whip pans and pushes into the next shot.

Built for SecondPersonStories episode 2 ("You Kept Fighting World War II Until 1974"). The rules
below come from what went wrong while making it.

## Tools

| Step | Command | Writes |
| --- | --- | --- |
| Picture prompts | `toon_short.py prompts --project P` | `art/prompts.json`, and flags any real name left in a prompt |
| Voice | `toon_short.py voice --project P` | `audio/lines/segNN.wav`, `audio/timing.json`, `audio/narration.m4a` |
| Sound | `toon_short.py audio --project P` | `sfx_cues.json`, `audio/score.wav`, `audio/mix_final.m4a` (about -15 LUFS) |
| Word times (optional) | `audio/words.json` from speech recognition (e.g. `films/insideyou/tools/words_json.py`) | captions, punch-ins, scene actions and effects then land on the real words, not a letter-count estimate |
| Check | `toon_short.py stills --project P` | `out/stills.jpg`: every shot at its hit word |
| Draft | `toon_short.py render --project P --draft` | 540x960 fast render |
| Final | `toon_short.py render --project P` | `out/short.mp4`, 1080x1920, 30 fps |

The voice and audio steps call scripts from the `cinematic-film` skill (`split_takes.py`,
`build_narration.py`, `build_sfx.py`, `mix_soundtrack.py`), so keep that skill installed. You need
Python 3.9+, numpy, pillow and ffmpeg, plus a condensed font at `P/fonts/cond.ttf` (Bebas Neue,
OFL). A missing picture renders as a labelled card, so you can cut the draft before the art exists.

## Workflow

1. **Story.** Research first. Write 12-16 lines of about 150-190 words, each line one picture.
   Keep the fact notes and sources in `script.json`. The first line is the hook: score options
   with `../yt-script/hookscore.py` and keep the winner.
2. **Character sheet.** Generate one wide sheet with every recurring character side by side,
   numbered 1, 2, 3 and so on, in the final art style. Look at it before you go on. Every scene
   is generated with this sheet as its reference image, and that is what keeps faces and clothes
   the same from shot to shot.
3. **Scene prompts.** `prompts` swaps each `ONODA_YOUNG`-style token for its `ref` text
   ("the young lieutenant (character 1 on the reference sheet)"). Real names never go into an
   image prompt: the model then draws a real person, or puts lettering in the frame.
4. **Pictures.** Draw them in code, still or animated (next two sections), or generate one per
   line at 9:16 into `art/NN.png`. In ElevenLabs creative flows, connect the sheet's node to every scene node (`connect_from`), and use
   bytedance-seedream-5.5 at `{"aspect_ratio":"9:16","resolution":"2K"}`. Price the run with
   `estimate_only` first. Check every picture: a side character drawn to look like a sheet
   character is the usual failure. Fix the prompt (for example "clearly older and NOT one of the
   characters on the reference sheet") and generate that scene again.
5. **Voice.** Record the whole script as one take (`audio/takes/T01.wav`), with numbers written
   as words in `spoken`. `voice` cuts it into lines and caps inner pauses at 0.26 s. Expect about
   170 words a minute.
6. **Sound.** `audio` puts a whoosh on every cut and each line's `cues` on their words, then
   builds the score from `score` and mixes, ducked under the voice and limited.
7. **Look.** `stills` and a `--draft` render. Look at every frame: captions over a busy part of
   the picture, the hook text, the year tags, and for animated scenes the frames across each cut.
8. **Final.** Full render, then the yt-package and yt-seo skills for title, description and labels.

## Pictures drawn in code (free)

`scripts/stickdraw.py` draws stick-figure scenes with no image service at all. A project keeps a
`draw_scenes.py` with one function per line that writes `art/NN.png` (see
`films/onoda-short/draw_scenes.py`, 15 scenes):

```python
from stickdraw import *
cv = Canvas()                                   # 1440x2560
sky(cv, [(108, 176, 228), (214, 236, 244)])
sea(cv, 1000, 1470); sand(cv, 1460, 2560); foam(cv, 1470); palm(cv, 140, 1760, 1180)
Figure(cv, x=720, ground=1700, h=960, kind="soldier", pose="walk", dir=-1, rifle="slung", sword=True).draw()
cv.save("art/02.png", tint=(255, 200, 140), tint_amt=0.1)
```

- **Kinds** (the outfit): soldier, soldier_old, officer, traveller, suit, villager, official. You
  can override any part, for example `torso=(r, g, b)`.
- **Poses:** stand, attention, walk, salute, kneel_aim, sit, wave, point_up, hold_out, read,
  camera_up, hold_upright, reach, lantern, hold_paper, hold_photo, hands_counter.
  - `grab=(x, y)` sends the far hand to a point, such as a hand on someone's shoulder.
- **Look and face:**
  - `dir`: 1 faces right, -1 faces left.
  - `face`: where the eyes look; it can differ from `dir`, to look back over a shoulder.
  - `expr`: neutral, stern, squint, happy, sad, worried, surprised, suspicious, speak.
  - `look_up`, `tilt`: raise the eyes or tilt the head.
  - `back=True`: draws the figure from behind.
  - `shake=True`: adds head-shake marks.
- **Props on the figure:** `rifle` (slung, aim, upright, knees), `sword` (True, or "held"), `hold`
  (paper, leaflet, photo, camera, camera_strap, lantern).
- **Backgrounds:** sky, sun, moon, stars, ridge, canopy, trunks, vines, leaf_fan, palm, hut, smoke,
  shafts, rain, sea, sand, foam, grass, terraces, band (mist).
- **Props in the scene:** fire, plane, leaflet, boat, lamp, lantern, parrot, books, book_stack,
  ammo_box, paper, camera.
- **Placement:** keep figures' feet near 65% of the height and heads below 30%, so the
  captions and the year tag stay clear. Keep the action inside the middle 80% of the width,
  because the camera crops up to 20%.
- **Review:** look at a contact sheet of all the scenes before rendering. The usual fixes are
  props that cross a body, a figure off its ground, and small items lost at phone size.

## Animated scenes and motion across cuts

The characters can move, and the motion can run on through the cut into the next shot. Set
`ANIMATED = True` in `draw_scenes.py`. The renderer then calls the scene for every frame instead
of reading `art/NN.png`; `--static` goes back to the PNGs. The Onoda file is the worked example.

```python
ANIMATED = True
def animated(i): return i in SCENES
def draw(i, A=None, scale=1.0):              # uint8 RGB array, 1440x2560 at scale 1
    cv = Canvas(scale=scale); SCENES[i](cv, A or Anim())
    return cv.finish(*TINT.get(i, (None, 0.0)), seed=7)

def s02(cv, A):                              # A.t: seconds into the shot
    sea(cv, 1000, 1470, t=A.t); foam(cv, 1470, t=A.t)
    x, pose = walker(A, 1130, 160, -0.3, A.dur + 0.5, 960)   # walks left, out of shot
    Figure(cv, x=x, ground=1700, h=960, pose=pose, dir=-1, blink=A.blink(1.1)).draw()
```

- **`Anim` (A):** `t` and `dur`; `w("word")` gives the time a word is spoken. `ramp(a, b)` eases
  from 0 to 1. `osc(period)` gives sway. `blink(seed)` and `talk(t0, t1)` drive the eyes and mouth.
- **Motion helpers:**
  - `walker()`: a walk with no foot slide, because the step follows the distance covered.
  - `walk_pose(phase)`: one walk frame.
  - `blend(pose_a, pose_b, k)`: moves between any two poses.
- **Moving scenery:** sky, sea, foam, rain, smoke, fire and stars take `t=`. `palm(sway=)` and
  `parrot(flap=)` animate. `flash()` draws a camera flash.
- **`A.t` runs past both ends of the shot.** It is negative during the incoming transition and
  greater than `dur` during the outgoing one. Write every scene so it still draws then: that is
  how the motion carries through the cut.
- **Transitions:** add `"in": {"type": ..., "dir": ..., "dur": ...}` to a line in script.json.
  - `whip` with `dir` left or right: a fast pan with motion blur.
  - `tilt` with `dir` up or down: the same, vertical.
  - `push`: a zoom crossfade.
  - `dissolve`: a slow crossfade.
  - `flash`: through white.
  - `cut`: the default.
- **Continuity:**
  - **Screen direction:** whip the way the action moves. A figure who exits left enters the next
    shot from the right.
  - **Match on action:** start a move at the end of one shot and finish it in the next. Examples:
    a hand that reaches out lands on the shoulder; a leaflet that falls lands in the hands; a
    camera flash becomes the white flash.
  - **Eyeline:** a character who looks up leads into a tilt up.
- **Checking:** render frames across every cut, not only mid-shot. The usual fixes are a prop
  hidden behind scenery drawn later, an action too fast to read before the whip, and a pose that
  jumps between the end of one shot and the start of the next.
- **Speed:** about 0.1 s per full-size frame per core. `--jobs` sets the number of processes;
  the default is one per CPU.

## Hindi (and other Devanagari) Shorts

Worked example: `films/hindi/` (Saragarhi, Dashrath Manjhi, Ramanujan).

- Put a Devanagari font at `<project>/fonts/hindi.ttf`; Mukta ExtraBold (OFL) from google/fonts works. Captions,
  top text and year tags written in Devanagari use it automatically, at 0.8 of the Latin size. PIL needs raqm
  (`PIL.features.check("raqm")`) to join the letters properly.
- Write `text` with digits ("1897") and `spoken` with words ("अठारह सौ सत्तानवे"); end sentences with "।".
  `hit` words and `A.w("...")` take the Devanagari word as written in `text` (nuktas and matras kept).
- Line lengths are counted in letters plus combining marks, so Hindi splits and word times line up.
- stickdraw has Indian figures: `sikh`, `sikh_signal` (turban, beard), `manjhi`, `manjhi_old` (kurta, dhoti,
  gamchha), `falguni` (sari, bun), `dehati`, `dehati2`, `ramanujan`, `ramanujan_uk`, `hardy`, `student`,
  `student2`. Any kind takes `skin=`, `beard=`, `turban=`, `cap="turban"|"gamchha"`, `hair="bun"`, `long=True`.
  New holds: `hammer`, `chisel`, `hammer_chisel`, `slate`, `letter`, `pot`, `pot_head`. Props: `fort`,
  `crowd`, `heliograph`, `medal`, `rockface` (with a `cut`), `chips`, `steamship`, `taxi`, `bed`, `gopuram`,
  `spires`, `snow`, `matka`, `envelope`, `slate`, `hammer`.
- `text()` draws Latin text and digits on the canvas (no Devanagari shaping there): keep Hindi in the captions.
- ElevenLabs `eleven_v4` reads Hindi well; one take per Short, lines separated by `[pause]`.
- `htext(cv, x, y, s, size, font)` draws shaped Devanagari on the canvas (through PIL and raqm): stamps, name lists.

## Telugu Shorts

Worked example: `films/telugu-mythology/01-gajendra/` (channel "Katha Sagaram").

- Put a Telugu font at `<project>/fonts/telugu.ttf`; Noto Sans Telugu ExtraBold (OFL, weight 800 from Google Fonts)
  works. Captions, top text and badges in Telugu use it at 0.7 of the Latin size (badges and labels at full size).
  raqm is required: without it Telugu conjuncts and vowel signs fall apart.
- Timing counts Telugu in aksharas (spoken syllables), not code points: నువ్వు is 6 code points but 2 syllables.
  `letters()` here and `n_letters()` in `split_takes.py` both do this; Hindi and English counts are unchanged.
- Telugu captions hold at most two Telugu words (words are long). Write `text` with digits and `spoken` with words.
- ElevenLabs: only `eleven_v3` and `eleven_v4` speak Telugu. A 50-55 s Telugu script is about 800-1,000 characters.

## Pace and punch (script.json "score", voice options)

- `voice --target 53 --gap 0.2`: speeds the read (pitch kept, at most 15%) and tightens gaps to land on a length.
- `"drums": [{"from": 4, "to": 11, "beat": [0.34, 0.19], "gain": 0.7}]`: a synthesised dhol rhythm that speeds up
  from one beat length to the other across the lines.
- `"hush": [{"line": 6, "word": "नहीं", "dur": 0.5}]`: the music and ambience drop to silence for `dur` before the
  word, and a big drum lands on it. Pair it with `punch`, `shake` and a hard `"in": {"type": "cut"}` on the next
  line, so an on-screen stamp is not blurred by a whip.

## script.json

Top level: `title`, `format`, `label` (corner tag, default `ILLUSTRATION`), `top_until` (seconds
the hook text stays, default 2.2), `facts`, `sources`, `style`, `characters`, `takes`, `score`.

- `style`: `prompt_head` and `prompt_tail` wrap every scene prompt. Ask for "no text, no letters,
  no numbers" and for a simple top sixth and bottom third, because that is where the year tag and
  captions go.
- `characters`: `TOKEN: {ref, names, sheet}`. `ref` replaces the token in prompts, `names` are
  checked for leaks, and `sheet` describes the character for the reference sheet.
- `takes: [{take, lines: [...]}]`. Each line has:
  - `id`, plus `text` (on-screen, digits) and `spoken` (numbers as words).
  - `picture`: the scene, using character tokens.
  - `hit`: the word that gets the punch-in (and the still for `stills`). `punch` sets the size,
    default 0.05. `shake` sets the strength, 0-1.
  - `move`: one of in, out, up, down, left, right, hold. If you leave it out, moves follow a cycle.
  - `year`: the year tag, which changes on the cut. A line starting with a month, a year or
    "N days later" gets a white flash; set `flash` to override.
  - `cues`: `{type, word | t, gain, offset, dur}`, using any `build_sfx.py` kind (boom, impact,
    stamp, pop, click, riser, heartbeat, ticks, shimmer, drop and more).
  - `gap_after`: the pause after the line, about 0.3 s.
  - `top`: on line 1 only, the 2-second hook text as a list of lines. The last line gets the
    yellow box.
- `score`:
  - `sections`: `{from: line, chord: ["A1","E2",...], gain}`
  - `pulse`: `{from, to, period, note, gain}` for a heartbeat-like low thump
  - `ambience`: `{kind: jungle|rain|wind, from, to, gain}`

## Rules

1. **Labelled as illustration.** Every frame carries the `ILLUSTRATION` tag. The pictures are a
   retelling, never evidence: no cartoon is passed off as a photo of a real event.
2. **One picture per line, one move per picture.** The cut lands on the line, and the punch lands
   on the hit word, not on the line start.
3. **No violence on screen.** Say what happened; show the place, the aftermath or the faces.
4. **Captions up to three words**, with the current word in yellow, at 68% of the height. Keep
   pictures calm there.
5. **Hook in the first two seconds**: spoken line and top text, using different words.
6. **Contested facts get a hedge in the script** ("Islanders later say..."), and the note goes in
   `facts`.

## Cost and limits (December 2026)

- **ElevenLabs:** a voice take of about 75 s cost about 1,200 credits. Each 2K seedream image
  cost about 100-130 credits. The free plan also has a small daily image cap
  (`free_tier_image_limit_reached`). When you hit it, stop and ask the user: upgrade, use another
  provider, or wait for the next day. Never re-send a generation to get around a limit.
- **Higgsfield:** seedream_5_5 costs about 1 credit per image. There is no free allowance.
- **Canva `generate-image`:** you can only fetch a small preview here, so it is not usable for
  final art.
