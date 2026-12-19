"""Download the CC0 Poly Haven assets used by the 3D (Style B) diorama into public/3d/.

Usage: python3 scripts/fetch-assets.py
Everything fetched is CC0 (https://polyhaven.com/license). A credits list is written to public/3d/CREDITS.txt.
"""
import json
import os
import ssl
import sys
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "public", "3d")
RES = "1k"

TEXTURES = [
    "leafy_grass",            # yard ground
    "excavated_soil_wall",    # soil cutaway faces
    "farm_soil",              # ploughed field
    "stony_dirt_path",        # walking path
    "patterned_clay_plaster", # village house walls
    "clay_roof_tiles",        # house roof
    "thatch_roof_angled",     # cowshed roof
    "brick_wall_001",         # digester / mixing tank bricks
    "bark_brown_02",          # wooden posts
    "brushed_concrete",       # dome cap, slabs
    "brown_mud",              # slurry / dung
]
MODELS = [
    "brass_pot_01", "pot_enamel_01", "wicker_basket_01", "wooden_bucket_01", "small_lpg_tank",
    "shrub_01", "shrub_02", "shrub_04", "island_tree_01", "island_tree_02", "jacaranda_tree",
    "tree_small_02", "grass_medium_01", "rock_moss_set_01", "boulder_01", "wooden_crate_01",
    "rusted_spade_01", "brass_diya_lantern", "tree_stump_01", "wooden_stool_01",
]
HDRIS = ["kloofendal_48d_partly_cloudy_puresky", "farm_sunset"]

ctx = ssl.create_default_context(cafile=os.environ.get("SSL_CERT_FILE") or None)


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "remotion-asset-fetch"}), context=ctx) as r:
        return r.read()


def save(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(url)
    with open(path, "wb") as f:
        f.write(data)
    print(f"  {os.path.relpath(path, ROOT)}  ({len(data) // 1024} KB)", flush=True)


def files(asset):
    return json.loads(get(f"https://api.polyhaven.com/files/{asset}"))


credits = []
for t in TEXTURES:
    fl = files(t)
    maps = {"diff": "Diffuse", "nor": "nor_gl", "rough": "Rough", "arm": "arm"}
    for short, key in maps.items():
        if key in fl and RES in fl[key]:
            fmt = "jpg" if "jpg" in fl[key][RES] else "png"
            save(fl[key][RES][fmt]["url"], os.path.join(OUT, "tex", t, f"{short}.{fmt}"))
    credits.append(f"texture {t}  https://polyhaven.com/a/{t}")

for m in MODELS:
    g = files(m)["gltf"][RES]["gltf"]
    save(g["url"], os.path.join(OUT, "models", m, f"{m}.gltf"))
    for rel, inc in g["include"].items():
        save(inc["url"], os.path.join(OUT, "models", m, rel))
    credits.append(f"model {m}  https://polyhaven.com/a/{m}")

for h in HDRIS:
    save(files(h)["hdri"][RES]["hdr"]["url"], os.path.join(OUT, "hdri", f"{h}.hdr"))
    credits.append(f"hdri {h}  https://polyhaven.com/a/{h}")

with open(os.path.join(OUT, "CREDITS.txt"), "w") as f:
    f.write("All assets CC0 from Poly Haven (https://polyhaven.com/license)\n" + "\n".join(credits) + "\n")
print(f"done: {len(TEXTURES)} textures, {len(MODELS)} models, {len(HDRIS)} HDRIs", file=sys.stderr)
