# Round 2: visual director and animator. Making Short #1's picture more watchable

**Files.**
- Before: `council/r2_visual_before.jpg` (the shipped `v01-michael/out/short.mp4`, 2 frames a second).
- After: `council/r2_visual_after.jpg` (my prototype `--draft`, same audio and timing, 2 frames a second).
- Prototype folder: `/tmp/claude-0/s/363911642875/scratchpad/r2_visual/` (`proj/` = a copy of v01-michael with the real `draw_scenes.py`; `organs.py`; `engine/toon_short.py`; the draft at `proj/out/draft_after.mp4`; the baseline draft at `proj/out/draft_before.mp4`).
- No shared file has been edited. No credits were spent. Nothing was committed.

## 1. What I measured

**Method.**
- I pulled 124 frames at 4 frames a second from `v01-michael/out/short.mp4` and read them as 4 contact sheets.
- I measured picture motion as the mean frame-to-frame difference at 10 frames a second, with the caption band masked out. That gives the motion of the picture alone.
- I counted hard cuts with ffmpeg `gt(scene,0.3)`.

| Measure | Before | After (prototype) |
| --- | --- | --- |
| Half-second windows with almost no picture change (motion score under 2.5) | **22 of 62 (about 11 s)** | **7 of 62 (about 3.5 s)** |
| Longest dead stretch | **16.1-19.6 s (3.5 s, line 5)** | 0.5 s each, at 3.6-4.6 s, 16.1, 17.1, 20.6-21.6 and 30.1 |
| Hard cuts (ffmpeg scene score over 0.3) | **0** | **7** (14.1, 14.6, 15.9, 17.9, 19.2, 21.7, 25.7 s) |
| Visual changes (scene score over 0.12) | 5 | 30 (about one every 1.0 s) |
| Time inside blurred transitions | about 3.4 s (4 whips, 3 pushes, 1 dissolve) | about 1.4 s (4 whips, kept for the clock jumps only) |
| Loop seam (frame 0 against the last frame, picture only) | 2.71 mean abs diff (the known 1% zoom gap) | 2.71: unchanged, so the beats don't break the loop |

## 2. Problems found, by timestamp (the shipped Michael cut; line times L1 0.25-5.30, L2 5.60-7.68, L3 8.10-11.52, L4 11.84-15.69, L5 16.05-21.55, L6 21.83-23.52, L7 23.96-27.08, L8 27.44-30.66 s)

### Nothing moves for more than 1 s
| When | What the frame does |
| --- | --- |
| **0.75-2.75 s** | One posed mid shot of a smiling liver holding the can. Only the mouth moves. The hook's 2 s sit on the least-changing frames in the video, which matches the retention researcher's Gap 2. |
| 3.25-5.25 s | The "~50%" stamp has landed and the framing doesn't change again until the line ends. |
| 6.0-7.0 s | Line 2 is the same navy and the same liver at nearly the same size as line 1. |
| 9.75-11.25 s | The earmuffs are on and then nothing happens; only the vessel drifts. |
| **16.1-19.6 s** | **3.5 s of almost zero change** (motion 0.5-0.9) during "One sleep study: a big dose 6 hours before bed". It's the worst dead zone in the Short and sits at 52-63% of the runtime, where viewers sag. |
| 20.6-21.5 s | The stamp is on and the line goes on ("...of sleep"). |
| 21.8-23.5 s | Line 6 uses line 5's set and pose (a grey spotlight, the same liver and framing): 7.5 s of one set. |
| 28.1-30.3 s | The slumped liver; only the arms drift until the can appears at 30.5 s. |

### No clear target for the eye
- Line 4 (12-15.7 s): the work gag (pluck, toss, crush) happens in a hand at the right edge, 1/10 of the frame wide. The eye stays on the face, which does nothing new.
- Line 5: the eye has three small things to choose from: the clipboard, the clock and the face. None is big enough to lead.
- Line 8: nothing is set up for "reach" until the can slides in during the last 0.5 s.

### Too small at phone size (judged on 216 x 384 tiles, about a phone held at arm's length)
- The **"SLEEP STUDY" clipboard**: its text is unreadable.
- The **clock wedge** ("-1 hour" taken off the clock).
- The **"you" inset**: in lines 4 and 6 it is a 120-165 px smudge under the series badge.
- The receipt's "???".
- The orb crushed in the fist (lines 4 and 7).
- The "TILL THE ALARM" sub-line under "2 HRS".
- The "YOUR LIVER" tag: legible, but it overlaps the fading "SLEEP: 0" at 2.0 s.

### Colour and composition repeat
- **Navy appears three times** (lines 1, 2 and 8). Grey spotlight is used twice in a row (lines 5 and 6).
- **Every shot is the same composition**: the liver centred at y 30-62%, about 85% of the frame wide, face-on, mid shot. There's no close-up after line 1, no insert, no wide and no low angle, so the only real change is the background colour, about 5 times.
- The empty band under the liver (62-68%) is unused in every shot.

### Weak transitions
- Pushes from line 1 to line 2 and from line 5 to line 6 blend two near-identical frames. They read as a stutter, not a cut.
- The dissolve into line 8 is soft and slow (0.6 s) at the moment that should feel like a "snap back to midnight".
- 13% of the runtime is motion blur, and there are 0 hard cuts.

### Character
- **Shut eyes are drawn as solid red discs**: the lid is the body colour with no lash line. Seen at 2.0, 6.5, 17.25, 22.0 and 28.0 s. At phone size they look like empty sockets (the auditor's "creepy").
- **"~50%" on a yellow card at the can reads as a price tag** (the auditor).

## 3. Research: what makes animated Shorts feel high-energy, and what this engine can do

Sources: retention-editing guides (Opus, Kapwing, faceless.so, AIR Media-Tech), the Disney 12 principles (Wikipedia, Adobe and university lecture notes), and creator breakdowns of Zack D. Films-style Shorts.

**What the sources say.**
- They agree on **constant camera motion with a visual change every 1-3 s inside a beat**, on punch-ins used for emphasis (about 10%), and on varying the rhythm rather than zooming on every word.
- One source warns that a punch and a whoosh on every sentence tire viewers.
- The animation principles that matter at feed size:
  - **anticipation** (a wind-up before the action);
  - **squash and stretch** with volume kept;
  - **follow-through** (parts keep moving after the body stops);
  - **secondary action**;
  - **exaggeration**.

**This is guidance, not a study.** Most of the sources are vendor or creator blogs, so I treat them as craft advice, not proof.

| Technique | Can the engine do it? | Where it goes |
| --- | --- | --- |
| Shot changes within a line (punch-in, alternate framing, insert) | **No: one move and one punch per line. I added it (`beats`).** | Renderer |
| Hard cuts | Yes (`"in": {"type": "cut"}`) but not used | script.json |
| Squash and stretch | Yes (`sq`, used for the body) | organs.py |
| Anticipation and impact on stamps | **No: stamps just scale in. I added it.** | draw_scenes.py |
| Emoji-style reaction pops (!, ?, sweat, shock lines) | **No. I added `pop()`.** | organs.py |
| Kinetic typography | Captions are word-by-word yellow already; stamps are the kinetic type | (stamps) |
| Visual gags | Yes, per scene (the clock spinning back 6 hours, the dose dropping into the sleeper) | draw_scenes.py |
| Secondary motion | Partly (receipt sway, fizz, Z's) | draw_scenes.py |

## 4. Ranked improvements (by effect per hour of work)

1. **Beats: 2-5 hard re-framings inside every line, on words.**
   - Punch-in on the face for emotion, an insert on the prop when it is named, a wide when a stamp lands.
   - It turns 8 shots into about 30 framings, kills the posed opening, and gives every line a target for the eye. A prop that was too small becomes the subject of its own insert (the clipboard, the clock, the phone, the fist, the sleeper).
   - Cost: about 15 lines in the renderer and a `beats` list per line.
2. **Hard cuts, a new set for line 6, and pacing for line 5.**
   - Lines 2, 5 and 6 come in on a `cut` (from `push`), and line 8 on a whip (from a dissolve).
   - Line 6 gets its own 3 AM violet set: the sleeper at r 360 fills the frame and "DIDN'T NOTICE" slams over the bed.
   - Line 5 gets a new event every 0.6-0.9 s:
     - "study": the clipboard is thrust at the lens, with a dip first.
     - "dose": a giant caffeine orb drops and lands with a squash.
     - "6 hours": the clock grows and its hands sweep back 6 hours.
     - "bed": the sleeper pops in and the orb arcs into them.
     - "cut" and "hour": as before.
   - This covers the retention researcher's Gaps 2, 3 and 5.
3. **Animation polish: stamps with anticipation and impact, reaction pops, and readable shut eyes.**
   - Stamps get a landing shadow 0.12 s before, fall from 1.6x scale, squash on impact, and burst 12 impact lines.
   - `pop()` reactions: a "?" on "cost" and on "notice", a sweat drop on "wiped".
   - Shut eyes get a lash arc (∪) instead of a red disc.
   - "~50%" becomes "~HALF" (no longer a price tag, and it's the D7/D9 cover word).
   - The "YOUR LIVER" tag waits until the hook text is fully gone (2.3 s).

All three are in the prototype. Things I did not build, ranked next:
- **(4)** Frame 0 mid-crack. The retention researcher wants the tab already cracking at 0.00. `midnight_frame()` is shared with scene 8's last frame, so shifting the crack phase (for example `tab` and `fizz` computed from `tt + 0.06`) keeps the loop pixel-exact.
- **(5)** Real word timings. Kokoro gives none, so `p.W()` estimates word times from letter counts, and beats and stamps can land up to about 0.2 s off. Write faster-whisper word times into `timing.json` and read them in `Project.words()`. Owner: the showrunner or the engine.
- **(6)** One low or side angle (a mirrored or tilted liver) for line 7, to break the face-on sameness.

## 5. Before and after (see the two sheets)

| t | Before | After |
| --- | --- | --- |
| 1.3 s "drink?" | Posed mid shot | Insert: the can and the face, close |
| 1.75 s "By 5 AM" | The same mid shot | Face close-up (hard re-frame) |
| 2.9 s "half" | "~50%" price tag | A wide; "~HALF" falls toward the lens, squashes and bursts impact lines |
| 5.5 s line 2 | A push blur into a twin frame | A hard cut; at "liver" a face close-up; at "cost" a wide, a bigger receipt, a "?" pop |
| 9.6 s "blocks" | The pan continues | A punch-in on the brain with earmuffs ("hold" move, so the bubble stays in frame) |
| 14.3 / 14.8 s | The same mid shot | The hard hat close-up, then an insert on the crushing fist |
| 16.8-19.8 s | **3.5 s frozen** | The clipboard thrust at the lens, the dose drops, the clock insert sweeps back 6 h, the sleeper pops in and swallows the dose |
| 21.8 s line 6 | A push to the same grey set | A hard cut to a new violet set: the sleeper fills the frame, the liver small, pointing |
| 25.0 / 26.5 s | The phone is mid-size | Insert on the ringing phone; a wide for "2 HRS"; an insert on the fist on "still" |
| 28.0 s "wiped" | Red-disc eyes | A face close-up, shut eyes drawn as lash arcs, a sweat-drop pop; a "?" on "notice" |

**Checked in the after draft.**
- **Captions:** the band at 68-78% is clear in every frame. I fixed 3 collisions found on the first pass:
  - the receipt reaching the caption band;
  - the source line pushed into the captions by a zoom, now moved to a screen-space overlay;
  - "2 HRS" cropped by the alarm insert.
- **Screen edges:** a punch-in crops the "YOUR LIVER" tag; no beat in line 1 now pushes it off-screen after 2.3 s.
- **Sharpness:** the beat zooms are kept at 1.3 or less, so the total zoom stays under about 1.5 and the full-res render doesn't soften (scenes are drawn at 1440 px for a 1080 px frame).

**Still open in the prototype.**
- In line 6 the small liver slightly overlaps the source credit.
- The "you" silhouette is still simple: a head on a pillow and a duvet. Big, it reads as "someone asleep", but it has no face by design.
- Line 1, 0-1.2 s, is still one framing (fix 4 above).

## 6. Exact changes proposed

### script.json (all three v01-* copies and `01-energy-drink`)
Add `beats` and `source`, and change `in` and `move` as below. Fields not shown are unchanged. A beat is `{word | t, zoom, x, y, offset}`: from that word on, the framing changes with a hard re-frame. `zoom` multiplies the line's move. `x` and `y` (-1..1) shift the crop across the room the zoom leaves. The last beat of line 8 must be `zoom 1.0, x 0, y 0`, to keep the loop seam.

```json
1: {"beats": [{"word":"drink","zoom":1.25,"x":0.9,"y":-0.7},{"word":"By","zoom":1.22,"x":-0.3,"y":-0.35},{"word":"half","zoom":1.0},{"word":"blood","zoom":1.1,"y":-0.3}]}
2: {"in": {"type":"cut"}, "beats": [{"word":"liver","zoom":1.25,"y":-0.2},{"word":"cost","zoom":1.0}]}
3: {"move": "hold", "beats": [{"word":"blocks","zoom":1.22,"y":-0.4},{"word":"tired","zoom":1.0}]}
4: {"beats": [{"word":"shift","zoom":1.22,"x":-0.5,"y":-0.6},{"word":"breaking","zoom":1.28,"x":0.3}]}
5: {"in": {"type":"cut"}, "source": "Drake et al., J Clin Sleep Med, 2013",
    "beats": [{"word":"study","zoom":1.28,"x":0.9},{"word":"dose","zoom":1.0},{"word":"6","zoom":1.3,"x":1.0,"y":-0.5},{"word":"bed","zoom":1.0},{"word":"cut","zoom":1.15,"y":-0.4}]}
6: {"in": {"type":"cut"}, "source": "Drake et al., J Clin Sleep Med, 2013",
    "beats": [{"word":"people","zoom":1.15,"y":-0.3},{"word":"notice","zoom":1.0}]}
7: {"beats": [{"word":"Alarm","zoom":1.25,"x":0.9,"y":-0.6},{"word":"hours","zoom":1.0},{"word":"still","zoom":1.2,"x":-0.8}]}
8: {"in": {"type":"whip","dir":"right"}, "beats": [{"word":"wiped","zoom":1.22,"y":-0.3},{"word":"notice","zoom":1.0,"x":-0.4},{"word":"reach","zoom":1.0}]}
```

**Sound.** The sound designer should add cues on the new events:
- a `drop` or `impact` on line 5's "dose";
- `ticks` on "6";
- a `pop` on line 6's cut;
- a soft `click` on each beat that has no cue. Optional, and at most one hit per moment (D8).

### Renderer: `.claude/skills/toon-short/scripts/toon_short.py`
The first part of the patch below.
- **`beats`:** applied in `shot_frame`, passed to `Picture.frame` as `fx` and `fy`.
- **`source`:** a per-line source credit drawn by `Overlay` at 62.5% in screen space, so zooms can't push it into the captions.

It is backward-compatible: lines without `beats` or `source` render exactly as before. SKILL.md needs two bullets under "script.json → each line has" to document them.

### Art: `organs.py` and `01-energy-drink/draw_scenes.py`
The rest of the patch:
- `eye()`: a lash arc when shut.
- `pop()`: reactions.
- `impact_lines()`.
- `stamp_in()`: anticipation, a fall to the lens, squash and impact lines.
- s01: "~HALF" and the tag delay.
- s02: a bigger receipt, a bigger "???" and a "?" pop.
- s05: the four new events. The in-picture source line is removed (now in the overlay).
- s06: a new set.
- s08: the pops.

The whole patch applies with `patch -p0` from `films/insideyou/` for the two art files. The renderer hunk path is relative to the repo root. The full prototype files are in the scratch folder.

## Appendix: the patch (prototype, against the shared files as of 16 Dec 09:50)

```diff
--- organs.py
+++ organs.py
@@ -156,6 +156,14 @@
         c.drawOval(skia.Rect.MakeLTRB(x - r * 1.3, top, x + r * 1.3, y + r * 2.2), paint(lc))
     c.restore()
     c.drawOval(rect, paint((50, 8, 20), 0.95, stroke=r * 0.065))
+    if lid > 0.9:     # a shut eye reads as a lash line, not a blank disc of body colour
+        k = min(1.0, (lid - 0.9) / 0.1)
+        ln = skia.Path()
+        ln.moveTo(x - r * 0.82, y + r * 0.02)
+        ln.quadTo(x, y + r * 0.5, x + r * 0.82, y + r * 0.02)
+        lp = paint((40, 6, 16), k, stroke=r * 0.15)
+        lp.setStrokeCap(skia.Paint.kRound_Cap)
+        c.drawPath(ln, lp)
 
 
 def brow(cv, x, y, r, ang, lift=0.0, rgb=(80, 20, 20)):
@@ -1004,6 +1012,62 @@
     cv.c.drawString(s, W / 2 - w / 2, y, f, paint((255, 255, 255), 0.92 * a))
 
 
+def pop(cv, x, y, s, kind="!", age=0.0, life=1.1, rgb=None):
+    """An emoji-style reaction that pops in at age 0 with squash and stretch, wobbles, and pops out at `life`.
+    kind: "!" (alarm), "?" (puzzled), "lines" (shock lines round a point), "drop" (a big sweat drop)."""
+    if age < 0 or age > life:
+        return
+    c = cv.c
+    k_in = out_back(ease(age / 0.18), 2.6)
+    k_out = 1 - ease((age - life + 0.15) / 0.15)
+    k = k_in * k_out
+    if k <= 0.01:
+        return
+    wob = math.sin(age * 26) * math.exp(-age / 0.18)          # squash and stretch on landing
+    sx, sy = k * (1 + 0.22 * wob), k * (1 - 0.22 * wob)
+    c.save()
+    c.translate(x, y - 18 * s * math.sin(min(1.0, age / 0.25) * math.pi))
+    c.rotate(10 * math.sin(age * 7) * math.exp(-age / 0.5))
+    c.scale(sx, sy)
+    if kind in ("!", "?"):
+        col = rgb or ((240, 50, 60) if kind == "!" else (70, 150, 255))
+        r = 78 * s
+        c.drawCircle(6 * s, 10 * s, r, blurred((10, 0, 20), 0.4, 10 * s))
+        tail = skia.Path()
+        tail.moveTo(-r * 0.5, r * 0.6)
+        tail.lineTo(-r * 0.95, r * 1.15)
+        tail.lineTo(-r * 0.05, r * 0.85)
+        tail.close()
+        c.drawPath(tail, paint(col))
+        c.drawCircle(0, 0, r, rad(-r * 0.3, -r * 0.4, r * 1.4, [light(col, 0.35), col, dark(col, 0.3)], [0, 0.6, 1]))
+        c.drawCircle(0, 0, r, paint((255, 255, 255), 1, stroke=7 * s))
+        text(cv, 0, r * 0.42, kind, int(120 * s), rgb=(255, 255, 255), font=FONT)
+    elif kind == "lines":
+        for j in range(10):
+            ang = j * math.pi / 5 + 0.3
+            r0, r1 = 120 * s, (120 + 90 * min(1.0, age / 0.12)) * s
+            lp = paint(rgb or (255, 255, 255), 0.9, stroke=12 * s)
+            lp.setStrokeCap(skia.Paint.kRound_Cap)
+            c.drawLine(math.cos(ang) * r0, math.sin(ang) * r0, math.cos(ang) * r1, math.sin(ang) * r1, lp)
+    elif kind == "drop":
+        drop(cv, 0, 0, 46 * s)
+    c.restore()
+
+
+def impact_lines(cv, x, y, w, h, age, rgb=(255, 255, 255)):
+    """Short speed lines bursting out round a rectangle for 0.25 s: the 'slam' of a stamp."""
+    if not 0 <= age < 0.3:
+        return
+    u = age / 0.3
+    lp = paint(rgb, 0.9 * (1 - u), stroke=10)
+    lp.setStrokeCap(skia.Paint.kRound_Cap)
+    for j in range(12):
+        ang = j * math.pi / 6 + 0.26
+        ex, ey = math.cos(ang) * w * 0.62, math.sin(ang) * h * 0.95
+        d0, d1 = 1.0 + 0.25 * u, 1.25 + 0.45 * u
+        cv.c.drawLine(x + ex * d0, y + ey * d0, x + ex * d1, y + ey * d1, lp)
+
+
 def ease(x):
     x = max(0.0, min(1.0, x))
     return x * x * (3 - 2 * x)
--- .claude/skills/toon-short/scripts/toon_short.py
+++ .claude/skills/toon-short/scripts/toon_short.py
@@ -421,15 +421,16 @@
             im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
         self.im = im
 
-    def frame(self, u, extra_zoom, dx, dy, size, A=None):
-        """u: 0..1 through the shot; A: the scene's animation time. Returns the frame as an RGB image of `size`."""
+    def frame(self, u, extra_zoom, dx, dy, size, A=None, fx=0.0, fy=0.0):
+        """u: 0..1 through the shot; A: the scene's animation time; fx, fy: a beat's re-framing (-1..1).
+        Returns the frame as an RGB image of `size`."""
         w, h = size
         im = self.im if self.scenes is None else Image.fromarray(self.scenes.draw(self.line["id"], A, self.scale))
         z0, z1, (x0, y0), (x1, y1) = self.move
         e = smooth(u)
         z = (z0 + (z1 - z0) * e) * extra_zoom
-        px = x0 + (x1 - x0) * e + self.focus[0]
-        py = y0 + (y1 - y0) * e + self.focus[1]
+        px = x0 + (x1 - x0) * e + self.focus[0] + fx
+        py = y0 + (y1 - y0) * e + self.focus[1] + fy
         iw, ih = im.size
         ch = min(ih, iw * h / w) / z
         cw = ch * w / h
@@ -483,6 +484,8 @@
             part[-1]["t1"] = p.E(l["id"]) + 0.25
             self.caps += part
         self.years = [(t0, l.get("year")) for l, t0, _ in p.shots()]
+        # a source credit in screen space (so beats and zooms never push it into the captions)
+        self.sources = [(t0, t1, l.get("source")) for l, t0, t1 in p.shots()]
         self.key, self.layer = None, None
 
     def font(self, text, role, shrink=1.0):
@@ -511,13 +514,17 @@
         for t0, y in self.years:
             if t >= t0:
                 year = y
-        return cap, top, year
+        src = None
+        for t0, t1, s_ in self.sources:
+            if t0 <= t < t1 and s_:
+                src = s_
+        return cap, top, year, src
 
     def draw(self, t, size):
-        cap, top, year = self.state(t)
-        if (cap, top, year) == self.key:
+        cap, top, year, src = self.state(t)
+        if (cap, top, year, src) == self.key:
             return self.layer
-        self.key = (cap, top, year)
+        self.key = (cap, top, year, src)
         w, h = size
         s = self.s
         im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
@@ -550,6 +557,12 @@
                 else:
                     d.text((x - l, y), line, font=f_top, fill=WHITE + (a,), stroke_width=round(7 * s), stroke_fill=(0, 0, 0, int(0.8 * a)))
                 y += (b - tt) + 44 * s
+        if src:
+            f_s = self.font(src, "small")
+            l, tt, r, b = d.textbbox((0, 0), src, font=f_s)
+            x0, y0 = (w - (r - l)) / 2, round(h * 0.625)
+            d.rounded_rectangle((x0 - 16 * s, y0 - 10 * s, x0 + (r - l) + 16 * s, y0 + (b - tt) + 10 * s), radius=round(10 * s), fill=(20, 10, 20, 150))
+            d.text((x0 - l, y0 - tt), src, font=f_s, fill=(255, 255, 255, 235))
         if cap is not None:
             c = self.caps[cap[0]]
             words = [x.upper() for x, _ in c["words"]]
@@ -613,13 +626,22 @@
                 dec = math.exp(-x / 0.22) * line["shake"]
                 dx = dec * 14 * math.sin(x * 83.0)
                 dy = dec * 10 * math.sin(x * 61.0 + 1.3)
+    # beats: hard re-framings inside one line (a punch-in, a wide, an insert), each landing on a word
+    fx = fy = 0.0
+    tb, bz = None, 1.0
+    for b in line.get("beats") or []:
+        tw = p.W(line, b["word"]) + b.get("offset", 0.0) if "word" in b else t0 + b["t"]
+        if t >= tw:
+            tb, bz, fx, fy = tw, b.get("zoom", 1.0), b.get("x", 0.0), b.get("y", 0.0)
+    if tb is not None:
+        ez *= bz * (1 + 0.035 * (1 - smooth((t - tb) / 0.22)))   # each new framing lands with a small settle
     A = None
     if pics[k].scenes is not None:
         words = {}
         for w_, wt in reversed(p.words(line)):
             words[norm(w_)] = wt - t0
         A = pics[k].scenes.Anim(t - t0, t1 - t0, (p.W(line, hit) - t0) if hit else None, words)
-    return np.asarray(pics[k].frame(u, ez, dx, dy, size, A), np.float32)
+    return np.asarray(pics[k].frame(u, ez, dx, dy, size, A, fx, fy), np.float32)
 
 
 def blur_axis(f, L, axis):
--- 01-energy-drink/draw_scenes.py
+++ 01-energy-drink/draw_scenes.py
@@ -29,7 +29,7 @@
 HERE = pathlib.Path(__file__).resolve().parent
 sys.path.insert(0, str(HERE.parent))
 from organs import *  # noqa: E402,F401
-from organs import ease, out_back, lerp_arms, hand  # noqa: E402
+from organs import ease, out_back, lerp_arms, hand, pop, impact_lines  # noqa: E402
 
 ANIMATED = True
 ART = HERE / "art"
@@ -67,14 +67,24 @@
 
 def stamp_in(cv, A, t_hit, x, y, label, sub=None, k_scale=1.0, **kw):
     """A stamp that slams in on t_hit (overshoot), drawn from then on."""
-    if A.t <= t_hit - 0.06:
+    if A.t <= t_hit - 0.16:
         return
-    k = out_back(ease((A.t - t_hit + 0.06) / 0.22), 2.3)
+    size = kw.get("size", 200)
+    if A.t < t_hit - 0.04:      # anticipation: the shadow of the card darkens where it will land
+        u = ease((A.t - t_hit + 0.16) / 0.12)
+        cv.c.drawOval(skia.Rect.MakeXYWH(x - size * 1.6 * k_scale, y - size * 0.6, size * 3.2 * k_scale, size * 1.0),
+                      blurred((0, 0, 10), 0.35 * u, 30))
+        return
+    age = A.t - t_hit + 0.04
+    k = out_back(ease(age / 0.16), 2.6)
+    wob = math.sin(age * 30) * math.exp(-age / 0.12)           # squash on impact, then stretch back
+    sc = (1.6 - 0.6 * k) * k_scale                              # it falls toward the lens: big, then slams down to size
     cv.c.save()
     cv.c.translate(x, y)
-    cv.c.scale((0.25 + 0.75 * k) * k_scale, (0.25 + 0.75 * k) * k_scale)
+    cv.c.scale(sc * (1 + 0.16 * wob), sc * (1 - 0.16 * wob))
     stamp(cv, 0, 0, 1.0, label, sub, **kw)
     cv.c.restore()
+    impact_lines(cv, x, y - size * 0.3, size * 0.55 * len(label) * k_scale, size * 0.6, age - 0.1)
 
 
 # ------------------------------------------------------------------ scene 1 / scene 8: the loop frame
@@ -130,8 +140,8 @@
     if half > 0:   # the flinch on "half"
         pose["sq"] *= 1 - 0.08 * math.sin(math.pi * min(1, max(0, (A.t - h + 0.08) / 0.3)))
     midnight_frame(cv, tt, pose, talk=talking(A) and tt > 0.25, blink=A.blink(1.1) and 0.5 < tt < h - 0.3,
-                   tag_a=A.ramp(TOP_UNTIL, TOP_UNTIL + 0.25))
-    stamp_in(cv, A, h, NX + CAN_U[0] * NS - 10, 1060, "~50%", ang=-8, size=150)
+                   tag_a=A.ramp(TOP_UNTIL + 0.3, TOP_UNTIL + 0.55))
+    stamp_in(cv, A, h, NX + CAN_U[0] * NS - 10, 1060, "~HALF", ang=-8, size=170)
 
 
 def s08(cv, A):
@@ -156,6 +166,8 @@
         pose["expr"] = "shock"         # the yawn: mouth wide, eyes squeezed
     midnight_frame(cv, tt, pose, talk=talking(A) and yawn < 0.5, blink=(A.blink(0.9) or yawn > 0.5) and tt < -0.5,
                    can_dx=can_dx, tag_a=0.0)
+    pop(cv, 1060, 880, 1.2, "drop", A.t - wt(A, "wiped"), life=0.9)
+    pop(cv, 330, 860, 1.3, "?", A.t - wt(A, "notic"), life=min(0.9, rc - wt(A, "notic") - 0.1))
 
 
 # ------------------------------------------------------------------ 2: "what did it cost you?"
@@ -187,7 +199,7 @@
         yy += 34
         k += 1
     if L > 160:
-        text(cv, x, y + L - 22, "???", 64, rgb=(200, 30, 40), font=FONT, a=a)
+        text(cv, x, y + L - 22, "???", 96, rgb=(200, 30, 40), font=FONT, a=a)
     c.restore()
 
 
@@ -204,8 +216,9 @@
     liver(cv, x, y, s, t=A.t, expr="smug" if squint < 0.5 else "worried", talk=talking(A), blink=A.blink(2.2),
           look=(0, 0) if squint < 0.5 else (0.8, 0.5), arms=(left, right))
     if unroll > 0:
-        receipt(cv, hx, hy + 30, 190, 620 * unroll, t=A.t)
+        receipt(cv, hx, hy + 30, 240, 560 * unroll, t=A.t)
         hand(cv, hx, hy, s, -90, grip=True)
+    pop(cv, 330, 860, 1.3, "?", A.t - co - 0.05, life=1.6)
 
 
 # ------------------------------------------------------------------ 3: it blocks the "I'm tired" signal
@@ -382,32 +395,70 @@
     body_bg(cv, A.t, grade="turn", seed=13)
     cu = wt(A, "cut")
     hr = wt(A, "hour")
+    st_, do_, six, bed = wt(A, "study"), wt(A, "dose"), wt(A, "6"), wt(A, "bed")
     drop = A.ramp(cu - 0.1, cu + 0.12)
     x, y, s = 620, 1230, 1.05
     cb = (950, 1190 + 40 * drop)
     liver(cv, x, y, s, t=A.t, expr="shock" if drop > 0.5 else "busy", talk=talking(A) and drop < 0.5, blink=A.blink(1.9) and drop < 0.1,
           arms=("down", U(cb[0] - 40, cb[1] + 90, s, x, y) + (True, True)), look=(0.9, 0.5) if drop < 0.5 else (0, -0.2),
           sq=1 + 0.07 * math.exp(-((A.t - cu) / 0.12) ** 2) if drop > 0 else 0.99)
+    # "study": the clipboard is thrust up at the lens (dip first: anticipation), then settles
+    up = out_back(ease((A.t - st_ + 0.05) / 0.3), 2.2) - 0.12 * math.sin(math.pi * min(1, max(0, (A.t - st_ + 0.25) / 0.2)))
+    cs = 1.0 + 0.35 * max(0.0, up) * (1 - A.ramp(do_ - 0.1, do_ + 0.2))
+    cv.c.save()
+    cv.c.translate(cb[0], cb[1])
+    cv.c.scale(cs, cs)
+    cv.c.translate(-cb[0], -cb[1])
     clipboard(cv, cb[0], cb[1], 230, 300, ang=-12 + 10 * drop)
+    cv.c.restore()
     hand(cv, cb[0] - 40, cb[1] + 90, s, -60, grip=True)
+    # "big dose": a giant caffeine orb drops in and lands with a squash
+    if A.t > do_ - 0.25:
+        fall = ease((A.t - do_ + 0.25) / 0.25)
+        land = A.t - do_
+        sq_ = 1 - 0.3 * math.sin(land * 24) * math.exp(-land / 0.1) if land > 0 else 1.15
+        into = A.ramp(bed, bed + 0.35)                       # "bed": it arcs into the sleeper
+        ox = 720 + (300 - 720) * into
+        oy = -120 + (840 + 120) * fall + (930 - 840) * into - 160 * math.sin(math.pi * into)
+        if into < 1:
+            cv.c.save()
+            cv.c.translate(ox, oy)
+            cv.c.scale((2 - sq_) * (1 - 0.7 * into), sq_ * (1 - 0.7 * into))
+            orb(cv, 0, 0, 82)
+            cv.c.restore()
+    # "bed": the sleeper pops in, left
+    if A.t > bed - 0.15:
+        k = out_back(ease((A.t - bed + 0.15) / 0.25), 2.0) * (1 - A.ramp(cu + 0.2, cu + 0.45))
+        if k > 0.02:
+            you_inset(cv, 300, 930, 135 * k, t=A.t, awake=into >= 1 and A.t > bed + 0.4, a=1.0)
+    # "6 hours": the clock grows and its hands spin back 6 hours, then forward to bedtime
+    spin = A.ramp(six - 0.05, bed)
+    big = math.sin(math.pi * spin) * 0.45
+    hh = 11 - 6 * math.sin(math.pi * spin) if spin < 1 else 11
     wedge = ease((A.t - cu) / 0.9) if A.t > cu else 0.0
-    clock_prop(cv, 1110, 965, 100, 11, 0, t=A.t, wedge=wedge)
+    cv.c.save()
+    cv.c.translate(1110, 965)
+    cv.c.scale(1 + big, 1 + big)
+    cv.c.translate(-1110, -965)
+    clock_prop(cv, 1110, 965, 100, int(hh) % 12, int((hh % 1) * 60), t=A.t, wedge=wedge, ring=0.6 * big)
+    cv.c.restore()
     stamp_in(cv, A, hr, 720, 760, "-1 HOUR", "OF SLEEP", rgb=(255, 80, 90), ink=(255, 255, 255), ang=-5, size=210)
-    source_line(cv, SRC, a=A.ramp(0.3, 0.7), y=SRC_Y)
+
 
 
 # ------------------------------------------------------------------ 6: and people didn't even notice
 def s06(cv, A):
-    body_bg(cv, A.t, grade="turn", seed=13)
+    """Its own set (round 2): the sleeper is the subject, big and centred, in 3 AM violet; the liver is small,
+    bottom left, pointing up at them; "DIDN'T NOTICE" slams over the bed on "notice"."""
+    body_bg(cv, A.t, grade="3am", seed=21)
     no = wt(A, "notice")
-    point = A.ramp(0.15, 0.55)
-    x, y, s = 560, 1230, 1.05
-    you_inset(cv, 1065, 960, 165, t=A.t, awake=False)
+    k_in = out_back(ease((A.t + 0.1) / 0.3), 1.8)            # the inset pops in on the cut
+    you_inset(cv, 760, 1080, 360 * max(0.05, k_in), t=A.t, awake=False)
+    point = A.ramp(0.1, 0.4)
+    x, y, s = 430, 1440, 0.62
     liver(cv, x, y, s, t=A.t, expr="worried" if A.t < no - 0.1 else "neutral", talk=talking(A), blink=A.blink(2.9),
-          arms=lerp_arms(("down", "down"), ("down", (330, -250)), point),
-          look=(0.9, -0.5) if A.t < no - 0.3 else (0, 0.1))
-    stamp_in(cv, A, no, 720, 740, "DIDN'T NOTICE", rgb=(255, 255, 255), ink=(30, 30, 40), ang=-4, size=150)
-    source_line(cv, SRC, y=SRC_Y)
+          arms=lerp_arms(("down", "down"), ("down", (300, -330)), point), look=(0.8, -0.8) if A.t < no - 0.3 else (0.2, 0.0))
+    stamp_in(cv, A, no, 760, 700, "DIDN'T NOTICE", rgb=(255, 255, 255), ink=(30, 30, 40), ang=-4, size=170)
 
 
 # ------------------------------------------------------------------ 7: 5 AM, the alarm in 2 hours
```
