"""Collect a public-metadata dataset of fitness / body / "30 days of X" Shorts, plus our own channel.

    python3 collect.py            # writes data/viral_shorts_dataset.json and .csv

Sources (public pages only, no sign-in, no video downloads):
  1. YouTube search result pages with the Shorts filter, and channel Shorts tabs: id, title.
  2. Each Short's public watch page: likes, publish date, description, hashtags, keywords, channel subscribers.
NOT collected: transcripts and frames (YouTube asks this environment to sign in), duration (not on Shorts pages; watch
pages are rate-limited), descriptions (a Shorts page can carry the next Short's description).
"""
import csv, datetime, json, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request, pathlib
OUT = pathlib.Path(__file__).resolve().parent / "data"; OUT.mkdir(exist_ok=True)
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
SHORTS = "EgIQCQ%253D%253D"   # YouTube's "Type: Shorts" search filter
QUERIES = [
    "what happens if you do push ups every day for 30 days", "30 days of squats", "30 day challenge before and after shorts",
    "what happens to your body if you walk every day", "dead hang every day", "plank every day for 30 days",
    "3d anatomy muscle shorts", "muscle anatomy animation shorts", "what happens to your body when you stop eating sugar",
    "what happens if you drink water every day", "cold shower every day what happens", "what happens if you sleep 8 hours",
    "xray body animation shorts", "3d animation what happens inside your body", "100 push ups a day for 30 days",
    "100 squats a day", "abs workout anatomy 3d", "belly fat what happens", "gym myths debunked shorts",
    "exercise mistakes anatomy", "what happens if you run every day", "fitness 3d animation", "body transformation 30 days",
    "what happens if you stop drinking alcohol for 30 days", "grip strength lifespan", "posture fix anatomy shorts",
    "what happens when you do jumping jacks every day", "level 1 to level 100 push ups", "hidden muscle you never train",
    "zack d films body", "inside the body 3d short", "30 days no phone what happens",
]

def get(url, tries=5):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", "Cookie": "CONSENT=YES+1; SOCS=CAI"})
            return urllib.request.urlopen(req, timeout=30).read().decode("utf8", "ignore")
        except urllib.error.HTTPError as e:
            if e.code == 429 and k < tries - 1: time.sleep(30 * 2 ** k); continue    # back off: 30, 60, 120, 240 s
            raise

def shorts_list(url):
    """Shorts (id, title) from a search or channel page's ytInitialData."""
    h = get(url); m = re.search(r"var ytInitialData = (\{.*?\});</script>", h, re.S)
    if not m: return []
    out = []
    def walk(o):
        if isinstance(o, dict):
            if "shortsLockupViewModel" in o:
                v = o["shortsLockupViewModel"]; vid = v.get("onTap", {}).get("innertubeCommand", {}).get("reelWatchEndpoint", {}).get("videoId")
                if vid: out.append((vid, v.get("overlayMetadata", {}).get("primaryText", {}).get("content")))
            if "reelItemRenderer" in o:
                v = o["reelItemRenderer"]; out.append((v.get("videoId"), v.get("headline", {}).get("simpleText")))
            for x in o.values(): walk(x)
        elif isinstance(o, list):
            for x in o: walk(x)
    walk(json.loads(m.group(1))); return out

CHANNELS = ["zackdfilms", "GravityTransformation", "MuscleandMotion", "BrightSideShorts", "WhatIfShorts", "kurzgesagt", "AnatomyLab",
            "FitnessAnatomy3D", "Fitonomy"]

def page(vid):
    """Public Shorts page: views, likes, comments, publish date, channel, description (duration isn't on Shorts pages)."""
    h = get(f"https://www.youtube.com/shorts/{vid}")
    d = {}
    def num(x):
        x = x.replace(",", "").strip()
        return int(float(x[:-1]) * (1e3 if x[-1] == "K" else 1e6 if x[-1] == "M" else 1e9)) if x and x[-1] in "KMB" else int(float(x))
    v = re.findall(r'"views":\{"simpleText":"([\d,]+) views?"', h) or re.findall(r'"accessibilityText":"([\d,]+) views?"', h)
    if v: d["views"] = num(v[0])
    pd = re.findall(r'"publishDate":\{"simpleText":"([^"]+)"', h)
    if pd:
        try: d["publish_date"] = datetime.datetime.strptime(pd[0], "%b %d, %Y").date().isoformat()
        except Exception: d["publish_date_text"] = pd[0]
    ch = re.findall(r'"channel":\{"simpleText":"([^"]+)"', h)
    if ch: d["channel"] = ch[0]
    lk = re.findall(r'"accessibilityText":"([\d,.KMB]+) likes?"', h)
    if lk: d["likes"] = num(lk[0])
    else:
        lk = re.findall(r'like this video along with ([\d,]+) other people', h)
        if lk: d["likes"] = num(lk[0]) + 1
    cm = re.findall(r'"commentCount":\{"simpleText":"([\d,.KMB]+)"', h) or re.findall(r'"contextualInfo":\{"runs":\[\{"text":"([\d,.KMB]+)"\}\]', h)
    if cm: d["comments"] = num(cm[0])
    # descriptions are not collected: a Shorts page sometimes carries the NEXT Short's description, so it can't be trusted
    return d

def main():
    rows = {}
    def add(lst, src, q):
        n = 0
        for vid, title in lst:
            if vid and vid not in rows: rows[vid] = dict(video_id=vid, title=title, source=src, query=q); n += 1
        return n
    for q in QUERIES:
        try: n = add(shorts_list("https://www.youtube.com/results?search_query=" + urllib.parse.quote(q) + "&sp=" + SHORTS), "search", q)
        except Exception as ex: n = f"error {ex}"
        print(f"search {q!r}: +{n}", file=sys.stderr); time.sleep(1.5)
    for c in CHANNELS:
        try: n = add(shorts_list(f"https://www.youtube.com/@{c}/shorts"), "channel", "@" + c)
        except Exception as ex: n = f"error {ex}"
        print(f"channel @{c}: +{n}", file=sys.stderr); time.sleep(1.5)
    ours = shorts_list("https://www.youtube.com/@30daysclub/shorts")
    for vid, title in ours: rows[vid] = dict(video_id=vid, title=title, source="ours", query="@30daysclub")
    print(f"{len(rows)} Shorts listed; reading their pages", file=sys.stderr)
    for i, (vid, r) in enumerate(rows.items()):
        try:
            p = page(vid)
            for k, v in p.items():
                if v not in (None, "", []): r[k] = v
        except Exception as ex:
            r["page_error"] = str(ex)[:120]
        r["hashtags"] = re.findall(r"#\w+", (r.get("title") or "") + " " + (r.get("description") or ""))
        v = r.get("views") or 0
        r["like_to_view_ratio"] = round(r["likes"] / v, 5) if v and r.get("likes") is not None else None
        r["comment_to_view_ratio"] = round(r["comments"] / v, 6) if v and r.get("comments") is not None else None
        r["transcript"] = None; r["first_3_sec_text"] = None; r["last_3_sec_text"] = None   # not available without sign-in
        if i % 25 == 0: print(f"  {i}/{len(rows)}", file=sys.stderr)
        time.sleep(1.2)
        if i % 50 == 49: json.dump(list(rows.values()), open(OUT / 'partial.json', 'w'))
    data = list(rows.values())
    json.dump(data, open(OUT / "viral_shorts_dataset.json", "w"), indent=1, ensure_ascii=False)
    cols = ["channel", "video_id", "title", "views", "likes", "comments", "like_to_view_ratio", "comment_to_view_ratio", "duration_sec",
            "publish_date", "hashtags", "description", "transcript", "first_3_sec_text", "last_3_sec_text", "channel_subscribers_text", "query", "source"]
    with open(OUT / "viral_shorts_dataset.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore"); w.writeheader()
        for r in data: w.writerow({**r, "hashtags": " ".join(r.get("hashtags") or []), "description": (r.get("description") or "").replace("\n", " ")[:500]})
    print(f"wrote {len(data)} rows", file=sys.stderr)

if __name__ == "__main__":
    main()
