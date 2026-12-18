"""Render the Abhimanyu motion comic: Ken Burns camera, shake, flashes, embers, grain, letterbox."""
import numpy as np, subprocess, sys, math
from PIL import Image

S = sys.argv[1]; OUT = sys.argv[2]
W, H, FPS = 1920, 1080, 30
rng = np.random.default_rng(3)

# shot: (start, end, zoom0, zoom1, cx0, cy0, cx1, cy1, rot0, rot1, bounce, warm)
shots = [
    (0, 4,   1.30, 1.08, .55, .36, .48, .55, 0, 0, 0, 0),     # aerial descend
    (4, 9,   1.02, 1.18, .45, .45, .42, .36, 0, 0, 0, 0),     # resolve push-in
    (9, 14,  1.18, 1.22, .40, .52, .60, .50, 0, 0, 1, 0),     # charge tracking
    (14, 20, 1.04, 1.22, .55, .48, .70, .40, 0, 0, 0, 1),     # draw, toward arrowheads
    (20, 25, 1.02, 1.40, .70, .50, .80, .42, 0, 0, .6, 1),    # breach push
    (25, 30, 1.22, 1.22, .50, .50, .50, .50, -3, 3, 0, 1),    # surrounded orbit
    (30, 35, 1.04, 1.20, .48, .45, .45, .36, 0, 0, 0, 1),     # bow breaks
    (35, 40, 1.15, 1.25, .38, .55, .55, .52, 0, 0, 0, 1),     # wheel heave
    (40, 46, 1.22, 1.08, .50, .66, .50, .42, 0, 0, 0, 1),     # hero rise
    (46, 50, 1.30, 1.00, .50, .45, .50, .50, 0, 0, 0, 1),     # pull back
]
impacts = [(4.0, .3, .2), (9.0, .3, .2), (19.35, .8, .25), (20.0, 1.0, .6), (20.4, .7, .4),
           (25.0, .4, .25), (30.0, 1.0, .5), (35.2, .6, .35), (37.2, .4, .25), (40.0, .8, .45)]
# (time, flash strength, shake seconds)

imgs = [Image.open(f"{S}/img/s{i:02d}.png").convert("RGB") for i in range(1, 11)]

def ease(u): return 0.5 - 0.5 * math.cos(math.pi * u)

# embers: persistent particles
NE = 160
ep = np.c_[rng.uniform(0, W, NE), rng.uniform(0, H, NE)]
ev = np.c_[rng.uniform(-30, 30, NE), rng.uniform(-90, -25, NE)]
esz = rng.uniform(1.5, 4.5, NE); eph = rng.uniform(0, 6.28, NE)
yy, xx = np.mgrid[0:H, 0:W]
vign = (1 - 0.45 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2) ** 1.2).clip(0.35, 1)[..., None].astype(np.float32)
grain_bank = [rng.normal(0, 6, (H // 2, W // 2, 1)).astype(np.float32) for _ in range(8)]
bar = 70

ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                       "-r", str(FPS), "-i", "-", "-i", f"{S}/soundtrack.wav", "-c:v", "libx264", "-preset", "medium",
                       "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest",
                       "-movflags", "+faststart", OUT], stdin=subprocess.PIPE)

total = 50 * FPS
for f in range(total):
    t = f / FPS
    k = next(i for i, s in enumerate(shots) if s[0] <= t < s[1]) if t < 50 else 9
    s0, s1, z0, z1, cx0, cy0, cx1, cy1, r0, r1, bounce, warm = shots[k]
    u = ease((t - s0) / (s1 - s0))
    z = z0 + (z1 - z0) * u; cx = cx0 + (cx1 - cx0) * u; cy = cy0 + (cy1 - cy0) * u
    rot = r0 + (r1 - r0) * u
    # shake
    sx = sy = 0.0; flash = 0.0
    for (ti, fl, sd) in impacts:
        if ti <= t < ti + sd:
            a = (1 - (t - ti) / sd) ** 2
            sx += a * 28 * math.sin(t * 97); sy += a * 22 * math.cos(t * 83)
        if ti <= t < ti + 0.35:
            flash = max(flash, fl * (1 - (t - ti) / 0.35) ** 2)
    if bounce: sy += bounce * 6 * math.sin(2 * math.pi * 2.4 * t); sx += bounce * 3 * math.sin(2 * math.pi * 1.2 * t)
    img = imgs[k]; iw, ih = img.size
    vw, vh = iw / z, ih / z
    cxp = min(max(cx * iw, vw / 2), iw - vw / 2) + sx; cyp = min(max(cy * ih, vh / 2), ih - vh / 2) + sy
    # affine: output pixel -> input pixel
    sc = vw / W; c, s_ = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    a, b = sc * c, -sc * s_; d, e = sc * s_, sc * c
    cc = cxp - (a * W / 2 + b * H / 2); ff_ = cyp - (d * W / 2 + e * H / 2)
    fr = img.transform((W, H), Image.AFFINE, (a, b, cc, d, e, ff_), resample=Image.BILINEAR)
    x = np.asarray(fr, dtype=np.float32)
    # fire flicker in shot 4 (arrowheads)
    if k == 3: x *= 1 + 0.05 * math.sin(t * 31) * min(1, (t - 15.5) / 1) if t > 15.5 else 1
    # embers / dust
    dt = 1 / FPS
    ep += ev * dt; ep[:, 0] += 12 * np.sin(t * 1.3 + eph) * dt
    out = ep[:, 1] < -10; ep[out, 1] = H + 10; ep[out, 0] = rng.uniform(0, W, out.sum())
    n_vis = 60 if k < 3 else (110 if k < 5 else 160)
    col = np.array([255, 150, 50] if warm else [170, 200, 255], np.float32)
    for i in range(n_vis):
        px, py = int(ep[i, 0]), int(ep[i, 1]); r = int(esz[i])
        if 0 <= px - r and px + r < W and 0 <= py - r and py + r < H:
            br = 0.55 + 0.45 * math.sin(t * 4 + eph[i])
            x[py - r:py + r, px - r:px + r] = x[py - r:py + r, px - r:px + r] * (1 - 0.7 * br) + col * 0.7 * br
    # flash (warm white)
    if flash > 0: x = x + flash * (np.array([255, 230, 190], np.float32) - x) * 0.85
    # vignette + grain
    x = x * vign
    g = grain_bank[f % 8]; x += np.repeat(np.repeat(g, 2, 0), 2, 1)
    # fades: in at start, dip at part break, out at end
    fade = min(1, t / 0.6) * min(1, (50 - t) / 2.0)
    if 24.7 <= t < 25.3: fade *= abs(t - 25.0) / 0.3
    x *= fade
    x[:bar] = 0; x[-bar:] = 0
    ff.stdin.write(np.clip(x, 0, 255).astype(np.uint8).tobytes())
    if f % 150 == 0: print(f"{t:.0f}s", flush=True)
ff.stdin.close(); ff.wait(); print("done", ff.returncode)
