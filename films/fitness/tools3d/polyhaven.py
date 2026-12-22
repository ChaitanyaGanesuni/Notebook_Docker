"""Poly Haven (CC0) asset fetcher: search and download HDRIs, textures and 3D models through the public API.

    python3 polyhaven.py search hdris --cat indoor --q kitchen     # list matching asset ids
    python3 polyhaven.py get hdris   brown_photostudio_02 --res 2k --fmt hdr
    python3 polyhaven.py get models  wooden_table_02      --res 1k --fmt gltf    # glTF + bin + textures (three.js / Blender)
    python3 polyhaven.py get textures plastered_wall_04   --res 1k --fmt jpg     # diffuse / normal / rough maps

Files land in ../assets/polyhaven/<id>/ with a LICENSE.txt (CC0, no attribution needed; credit is welcome).
Stdlib only. API docs: https://api.polyhaven.com (please keep request rates modest).
"""
import argparse, json, pathlib, sys, urllib.request
API = "https://api.polyhaven.com"
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "polyhaven"
UA = {"User-Agent": "30daysclub-asset-fetch/1.0"}

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r: return r.read()

def search(kind, cat=None, q=None, n=30):
    url = f"{API}/assets?t={kind}" + (f"&c={cat}" if cat else "")
    assets = json.loads(get(url))
    hits = [(k, v) for k, v in assets.items() if not q or q.lower() in (k + " " + v.get("name", "") + " " + " ".join(v.get("tags", []))).lower()]
    hits.sort(key=lambda kv: -kv[1].get("download_count", 0))
    for k, v in hits[:n]: print(f"{k:40s} {v.get('name','')[:40]:40s} {','.join(v.get('categories', [])[:4])}")
    return hits

def fetch(kind, aid, res="1k", fmt=None):
    files = json.loads(get(f"{API}/files/{aid}"))
    dest = OUT / aid; dest.mkdir(parents=True, exist_ok=True)
    jobs = []
    if kind == "hdris":
        f = files["hdri"][res][fmt or "hdr"]; jobs.append((f["url"], dest / pathlib.Path(f["url"]).name))
    elif kind == "models":
        f = files[fmt or "gltf"][res][fmt or "gltf"]; jobs.append((f["url"], dest / pathlib.Path(f["url"]).name))
        for rel, inc in f.get("include", {}).items(): jobs.append((inc["url"], dest / rel))
    else:  # textures: every map at this resolution
        for mapname, byres in files.items():
            if isinstance(byres, dict) and res in byres and (fmt or "jpg") in byres[res]:
                u = byres[res][fmt or "jpg"]["url"]; jobs.append((u, dest / pathlib.Path(u).name))
    for url, path in jobs:
        path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(get(url)); print("  ", path.relative_to(OUT), f"{path.stat().st_size // 1024} KB")
    (dest / "LICENSE.txt").write_text(f"{aid} from Poly Haven (https://polyhaven.com/a/{aid}), CC0 1.0 public domain. No attribution required.\n")
    return dest

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("search"); s.add_argument("kind", choices=["hdris", "textures", "models"]); s.add_argument("--cat"); s.add_argument("--q")
    g = sub.add_parser("get"); g.add_argument("kind", choices=["hdris", "textures", "models"]); g.add_argument("id"); g.add_argument("--res", default="1k"); g.add_argument("--fmt")
    a = ap.parse_args()
    if a.cmd == "search": search(a.kind, a.cat, a.q)
    else: print("saved to", fetch(a.kind, a.id, a.res, a.fmt))
