#!/usr/bin/env python3
"""Three thumbnails for YouTube's Test & Compare, each three words or fewer and none repeating the title
("You Reached the South Pole 34 Days Late"). 1280x720 JPEGs in out/thumbs/.

  python3 packaging/make_thumbnails.py        (from the project folder)

A  11 MILES SHORT   the Polar Party photograph as a print, text on the right
B  NONE CAME HOME   the five faces full-bleed, Scott circled as YOU
C  YOUR LAST WORDS  Scott's last journal page, the last line highlighted
"""
import pathlib

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

HERE = pathlib.Path(__file__).resolve().parent.parent
PH = HERE / "assets" / "prep" / "photos"
OUT = HERE / "out" / "thumbs"
COND = str(HERE / "fonts" / "cond.ttf")
W, H = 1280, 720
YELLOW, RED, WHITE, INK = (244, 196, 48), (196, 34, 28), (246, 242, 234), (20, 18, 16)


def font(size):
    return ImageFont.truetype(COND, size)


def board():
    """Dark warm board with a vignette, like the film's wall."""
    im = Image.new("RGB", (W, H), (34, 27, 22))
    g = Image.radial_gradient("L").resize((W * 2, H * 2)).crop((W // 2, H // 2, W // 2 + W, H // 2 + H))
    dark = Image.new("RGB", (W, H), (8, 6, 5))
    return Image.composite(dark, im, g.point(lambda v: min(255, int(v * 1.1))))


def print_photo(key, width, rot, border=22, crop=None, contrast=1.15):
    ph = Image.open(PH / f"{key}.jpg").convert("RGB")
    if crop:
        w, h = ph.size
        ph = ph.crop((int(crop[0] * w), int(crop[1] * h), int(crop[2] * w), int(crop[3] * h)))
    ph = ImageEnhance.Contrast(ph).enhance(contrast)
    h = int(width * ph.size[1] / ph.size[0])
    ph = ph.resize((width, h), Image.LANCZOS)
    card = Image.new("RGBA", (width + 2 * border, h + 2 * border), (238, 232, 218, 255))
    card.paste(ph, (border, border))
    return card.rotate(rot, Image.BICUBIC, expand=True)


def paste_shadowed(base, card, xy, blur=18, off=(10, 16)):
    sh = Image.new("RGBA", card.size, (0, 0, 0, 0))
    sh.paste((0, 0, 0, 170), (0, 0), card)
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    base.paste(sh, (xy[0] + off[0], xy[1] + off[1]), sh)
    base.paste(card, xy, card)


def text(d, x, y, s, size, fill, anchor="la"):
    d.text((x, y), s, font=font(size), fill=fill, anchor=anchor)


def bar_text(d, x, y, s, size, bg=YELLOW, fg=INK, pad=18):
    f = font(size)
    l, t, r, b = d.textbbox((x, y), s, font=f)
    d.rectangle((l - pad, t - pad * 0.7, r + pad, b + pad * 0.7), fill=bg)
    d.text((x, y), s, font=f, fill=fg)


def label(d, x, y, s, size=34):
    bar_text(d, x, y, s, size, bg=RED, fg=WHITE, pad=12)


def stack(d, lines, x0, x1, size=200, gap=22):
    """Three words, one per line, right column [x0, x1], vertically centred; the last on a yellow bar.
    Each line is shrunk to fit the column."""
    fits = []
    for k, s in enumerate(lines):
        sz = size
        while sz > 60:
            l, t, r, b = d.textbbox((0, 0), s, font=font(sz))
            if r - l <= (x1 - x0) - (36 if k == len(lines) - 1 else 0):
                break
            sz -= 4
        fits.append((s, sz, r - l, b - t, t))
    total = sum(h for _, _, _, h, _ in fits) + gap * (len(fits) - 1) + 30
    y = (H - total) / 2
    for k, (s, sz, w, h, t) in enumerate(fits):
        x = x1 - w - (18 if k == len(fits) - 1 else 0)
        if k == len(fits) - 1:
            y += 18
            bar_text(d, x, y - t, s, sz)
        else:
            text(d, x, y - t, s, sz, WHITE)
        y += h + gap


def thumb_a():
    im = board().convert("RGBA")
    card = print_photo("P16", 720, 3.0)
    paste_shadowed(im, card, (28, 120))
    d = ImageDraw.Draw(im)
    label(d, 70, 600, "SOUTH POLE · JAN 1912")
    stack(d, ["11", "MILES", "SHORT"], 810, 1245, size=210)
    return im.convert("RGB")


def thumb_b():
    im = board().convert("RGBA")
    ph = Image.open(PH / "P16.jpg").convert("RGB")
    ph = ImageEnhance.Contrast(ph).enhance(1.2)
    pw = int(H * ph.size[0] / ph.size[1])
    ph = ph.resize((pw, H), Image.LANCZOS)
    x0 = -40
    fade = Image.new("L", (pw, H), 255)
    fd = ImageDraw.Draw(fade)
    for x in range(pw):
        if x0 + x > 840:
            fd.line((x, 0, x, H), fill=max(0, 255 - int((x0 + x - 840) * 2.2)))
    im.paste(ph, (x0, 0), fade)
    d = ImageDraw.Draw(im)
    sx, sy = x0 + 0.555 * pw, 0.205 * H                       # Scott, standing in the centre
    for k in range(5):
        d.ellipse((sx - 62 - k, sy - 74 - k, sx + 62 + k, sy + 74 + k), outline=RED)
    label(d, int(sx) - 40, int(sy) + 96, "YOU", 40)
    stack(d, ["NONE", "CAME", "HOME"], 900, 1245, size=200)
    return im.convert("RGB")


def thumb_c():
    im = board().convert("RGBA")
    # the last two handwritten lines of the facsimile, highlighted as in the film (fractions of the image)
    ph = Image.open(PH / "P18.jpg").convert("RGB")
    w, h = ph.size
    ph = ImageEnhance.Contrast(ph).enhance(1.25)
    hl = Image.new("RGBA", ph.size, (0, 0, 0, 0))
    hd = ImageDraw.Draw(hl)
    for fx0, fx1, fy in [(0.18, 0.95, 0.815), (0.20, 0.76, 0.893)]:
        hd.rectangle((fx0 * w, (fy - 0.03) * h, fx1 * w, (fy + 0.03) * h), fill=(244, 196, 48, 120))
    ph = Image.alpha_composite(ph.convert("RGBA"), hl).convert("RGB")
    ph = ph.crop((0, int(0.40 * h), w, h))                 # the end of the page: signature and last words
    pw = 600
    ph = ph.resize((pw, int(pw * ph.size[1] / ph.size[0])), Image.LANCZOS)
    card = Image.new("RGBA", (pw + 36, ph.size[1] + 36), (238, 232, 218, 255))
    card.paste(ph, (18, 18))
    card = card.rotate(-3.0, Image.BICUBIC, expand=True)
    paste_shadowed(im, card, (40, max(20, (H - card.size[1]) // 2)))
    d = ImageDraw.Draw(im)
    label(d, 70, 640, "MARCH 29, 1912")
    stack(d, ["YOUR", "LAST", "WORDS"], 760, 1245, size=200)
    return im.convert("RGB")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, fn in [("A_11_miles_short", thumb_a), ("B_none_came_home", thumb_b), ("C_your_last_words", thumb_c)]:
        p = OUT / f"thumb_{name}.jpg"
        fn().save(p, quality=92)
        print(p)
