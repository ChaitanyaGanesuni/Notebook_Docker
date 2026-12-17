import sys, unicodedata
sys.path.insert(0, ".claude/skills/toon-short/scripts")
from PIL import Image, ImageDraw, ImageFont, features
import importlib.util
spec = importlib.util.spec_from_file_location("ts", ".claude/skills/toon-short/scripts/toon_short.py")
ts = importlib.util.module_from_spec(spec); spec.loader.exec_module(ts)
lines = ["నువ్వు ఎప్పుడైనా ఆలోచించావా?", "శ్రీకృష్ణుడు ద్రౌపది అర్జునుడు", "కర్ణుడు ఎవరి కొడుకు?", "1729 సంవత్సరం"]
for l in lines:
    print(repr(l), "letters:", ts.letters(l), "is_hindi:", ts.is_hindi(l), "norm:", [ts.norm(w) for w in l.split()][:3])
F = "/tmp/claude-0/s/750661260796/scratchpad/fonts/"
fonts = ["NotoSansTelugu", "Ramabhadra", "Mandali", "NTR", "Suranna", "Gidugu"]
W, rowh = 1080, 150
img = Image.new("RGB", (W, rowh * (len(fonts) * 2 + 1)), (20, 22, 30)); d = ImageDraw.Draw(img)
lab = ImageFont.truetype("films/hindi/01-saragarhi/fonts/cond.ttf", 34)
y = 10
for f in fonts:
    for eng, name in [(ImageFont.Layout.RAQM, "raqm"), (ImageFont.Layout.BASIC, "basic")]:
        ft = ImageFont.truetype(F + f + ".ttf", 72, layout_engine=eng)
        d.text((20, y), f"{f} / {name}", font=lab, fill=(255, 210, 60))
        d.text((20, y + 40), lines[1], font=ft, fill=(255, 255, 255), stroke_width=5, stroke_fill=(0, 0, 0))
        y += rowh
img.save(F + "../telugu_shaping.png"); print("saved")
