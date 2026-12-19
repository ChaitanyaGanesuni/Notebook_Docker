"""Fetch real-world reference photos (Wikimedia Commons) for the Polaroid proof cards, with attribution.

Usage: python3 scripts/fetch-photos.py
Output: public/3d/photos/<key>.jpg and src/data3d/photos.json ({key: {file, credit, license, page}})
Only freely licensed files are accepted (CC0 / CC BY / CC BY-SA / public domain); the credit line is shown on screen.
"""
import html
import json
import os
import re
import ssl
import time
import urllib.parse
import urllib.error
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "public", "3d", "photos")
DATA = os.path.join(ROOT, "src", "data3d", "photos.json")
UA = "biogas-short-video-pipeline/1.0 (educational explainer; contact via repository)"
ctx = ssl.create_default_context(cafile=os.environ.get("SSL_CERT_FILE") or None)

# key -> (preferred file title, fallback search query)
WANT = {
    "plant": ("File:Samuchit Household Biogas Plant - Rural.jpg", "household biogas plant india"),
    "gobar": ("File:Gobar Gas Plant - panoramio.jpg", "gobar gas plant"),
    "digester": ("File:Building the digester.jpg", "biogas digester construction dome"),
    "flame": (None, "biogas stove flame"),
    "cows": (None, "zebu cows india"),
    "slurry": (None, "biogas slurry"),
}
OK = re.compile(r"^(cc0|cc[- ]by(-sa)?[- ]?[0-9.]*|public domain|pd.*)$", re.I)


def fetch(url):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), context=ctx) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 5:
                raise
            time.sleep(10 * (attempt + 1))  # polite backoff on rate limiting


def api(params):
    q = urllib.parse.urlencode({**params, "format": "json"})
    return json.loads(fetch(f"https://commons.wikimedia.org/w/api.php?{q}"))


def info(title):
    d = api({"action": "query", "titles": title, "prop": "imageinfo", "iiprop": "url|extmetadata|mime", "iiurlwidth": 800})
    page = next(iter(d["query"]["pages"].values()))
    if "imageinfo" not in page:
        return None
    ii = page["imageinfo"][0]
    if ii.get("mime") != "image/jpeg":
        return None
    meta = ii.get("extmetadata", {})
    lic = meta.get("LicenseShortName", {}).get("value", "")
    if not OK.match(lic.strip()):
        return None
    artist = html.unescape(re.sub("<[^>]+>", "", meta.get("Artist", {}).get("value", "Unknown"))).strip()
    return {"url": ii["thumburl"], "license": lic, "artist": artist[:60], "page": ii["descriptionurl"], "title": title}


def search(q):
    d = api({"action": "query", "list": "search", "srnamespace": 6, "srsearch": q, "srlimit": 15})
    if "query" not in d:  # search backend busy: fall back to the pinned titles only
        print(f"  search unavailable for {q!r}: {d.get('error', {}).get('code')}")
        return []
    return [x["title"] for x in d["query"]["search"] if x["title"].lower().endswith((".jpg", ".jpeg"))]


os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.dirname(DATA), exist_ok=True)
result = json.load(open(DATA)) if os.path.exists(DATA) else {}
for key, (title, q) in WANT.items():
    if key in result and os.path.exists(os.path.join(ROOT, "public", result[key]["file"])):
        print(f"  {key}: cached")
        continue
    try:
        cands = ([title] if title else []) + search(q)
    except Exception as e:  # noqa: BLE001  (rate limited: keep what we have, try again next run)
        print(f"  {key}: search failed ({e})")
        cands = [title] if title else []
    for t in cands:
        try:
            i = info(t)
            time.sleep(1.0)
            if not i:
                continue
            open(os.path.join(OUT, f"{key}.jpg"), "wb").write(fetch(i["url"]))
        except Exception as e:  # noqa: BLE001
            print("  skip", t, e)
            continue
        result[key] = {"file": f"3d/photos/{key}.jpg", "credit": f"Photo: {i['artist']} · {i['license']} · Wikimedia Commons", "page": i["page"], "title": i["title"]}
        print(f"  {key}: {i['title']}  [{i['license']}]  {i['artist']}")
        json.dump(result, open(DATA, "w"), indent=1, ensure_ascii=False)
        break
    else:
        print(f"  {key}: no freely licensed JPEG found")
json.dump(result, open(DATA, "w"), indent=1, ensure_ascii=False)
