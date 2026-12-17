"""Channel banner (2560x1440, logo + name inside the 1546x423 safe area) and the Short's cover, from rendered frames.
    python3 make_banner.py split_frame.png hero_frame.png ../01-pushups/packaging/cover.jpg
"""
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
F = '../fonts/cond.ttf'; split, hero, cover_out = sys.argv[1:4]
NAVY = (20, 26, 51); YEL = (255, 210, 63); WHITE = (255, 255, 255); INK = (8, 10, 24)
def txt(d, xy, s, size, fill, anchor='lm', sw=10):
    d.text(xy, s, font=ImageFont.truetype(F, size), fill=fill, anchor=anchor, stroke_width=sw, stroke_fill=INK)
# ---- banner ----
B = Image.new('RGB', (2560, 1440), NAVY)
h = Image.open(hero).convert('RGB')
g = Image.open(sys.argv[4]).convert('RGB') if len(sys.argv) > 4 else h
bg = g.crop((0, 760, 1080, 1368)).resize((2560, 1440)).filter(ImageFilter.GaussianBlur(10))   # the gym wall, no text
bg = ImageEnhance.Brightness(bg).enhance(0.4); B.paste(bg, (0, 0))
fig = h.crop((300, 440, 860, 1900))                        # the athlete, below the top text
fig = fig.resize((int(fig.width * 760 / fig.height), 760))
mask = Image.new('L', fig.size, 0); md = ImageDraw.Draw(mask); md.rectangle([0, 0, fig.width, fig.height], fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(0))
fade = Image.linear_gradient('L').rotate(90).resize(fig.size)   # soften the left edge into the background
B.paste(fig, (1700, 340), Image.composite(mask, Image.new('L', fig.size, 0), fade.point(lambda v: min(255, v * 3))))
logo = Image.open('logo_800.png').resize((300, 300)); B.paste(logo, (560, 570), logo)
d = ImageDraw.Draw(B)
txt(d, (900, 660), 'DAY 30 CLUB', 190, WHITE, sw=12)
txt(d, (906, 790), 'WHAT 30 DAYS DOES TO YOUR BODY', 64, YEL, sw=6)
txt(d, (906, 860), 'NEW SHORTS MON · WED · FRI', 48, WHITE, sw=5)
B.save('banner_2560x1440.jpg', quality=92)
# ---- cover (1080x1920): the Day 1 vs Day 30 frame + "WORTH IT?" ----
c = Image.open(split).convert('RGB'); d = ImageDraw.Draw(c)
txt(d, (540, 1720), 'WORTH IT?', 210, YEL, anchor='mm', sw=16)
c.save(cover_out, quality=92)
print('banner + cover written')
