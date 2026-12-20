#!/usr/bin/env python3
"""Phase 1: collect Shorts metadata from niche channels + search queries.

Two backends, same output (data/videos_raw.json):
  python3 scripts/scrape_viral_data.py [--per-channel 50]
      yt-dlp per-video extraction (needs a non-datacenter IP: YouTube answers
      "Sign in to confirm you're not a bot" to cloud servers).
  python3 scripts/scrape_viral_data.py --import-apify data/apify_*.json
      normalises Apify dataset exports (streamers/youtube-shorts-scraper for the
      channel list, streamers/youtube-scraper for search queries) - the route
      used for the committed dataset.
"""
import json, os, sys, time, statistics, argparse
import yt_dlp

CHANNELS = {  # 3D/2D visual explainer Shorts in the niche
    "Zack D. Films": "https://www.youtube.com/@zackdfilms/shorts",
    "Dr. Paulien Moyaert": "https://www.youtube.com/channel/UCAFloV5cA8Pcrq454yVHqjA/shorts",
    "ArmadaHub": "https://www.youtube.com/channel/UCcUvWgSKjs1BLWMbIgN5SfA/shorts",
    "Awesome3D": "https://www.youtube.com/channel/UC-nmVUu6HFXG2Xhx7ejNmFw/shorts",
    "No User Serviceable Parts": "https://www.youtube.com/channel/UCvqtOQC0yjjTxlzciM9tw3A/shorts",
    "Amerra Medical": "https://www.youtube.com/channel/UCX_qXJIrDNJ6bt75eCEIF2w/shorts",
    "aqurate.": "https://www.youtube.com/channel/UCtGcqjvPwnr2ALPKFBSdhrA/shorts",
    "Peelwick": "https://www.youtube.com/@peelwick/shorts",
}
QUERIES = [
    "how it works 3d animation #shorts",
    "3d explainer facts #shorts",
    "how farming works animation #shorts",
    "geography map animation #shorts",
]
OUT = "data/videos_raw.json"
KEEP = ["id", "channel", "channel_id", "title", "upload_date", "duration", "view_count",
        "like_count", "comment_count", "tags", "description", "channel_follower_count"]

def flat(url, n):
    with yt_dlp.YoutubeDL({"extract_flat": True, "quiet": True, "playlistend": n}) as y:
        return [e["id"] for e in (y.extract_info(url, download=False).get("entries") or []) if e]

def search(q, n=25):
    with yt_dlp.YoutubeDL({"extract_flat": True, "quiet": True}) as y:
        es = y.extract_info(f"ytsearch{n}:{q}", download=False)["entries"]
    return [e["id"] for e in es if e and (e.get("duration") or 999) <= 90]

def hms(d):
    if isinstance(d, (int, float)): return d
    if not d: return None
    sec = 0
    for part in str(d).split(":"): sec = sec * 60 + float(part)
    return sec

def num(x):
    try: return int(float(x))
    except (TypeError, ValueError): return None

def import_apify(files, V):
    for f in files:
        for x in json.load(open(f)):
            if not x.get("id") or x.get("error"): continue
            search = "shorts" not in (x.get("fromYTUrl") or "") or x.get("input") and "youtube.com" not in str(x.get("input"))
            V[x["id"]] = {
                "video_id": x["id"], "channel": x.get("channelName"), "channel_id": x.get("channelId"),
                "title": x.get("title"), "upload_date": (x.get("date") or "")[:10],
                "duration_sec": hms(x.get("duration")), "view_count": num(x.get("viewCount")),
                "like_count": num(x.get("likes")), "comment_count": num(x.get("commentsCount")),
                "tags": x.get("hashtags") or [], "description": (x.get("text") or "")[:600],
                "channel_follower_count": num(x.get("numberOfSubscribers")),
                "source": "search" if search else "channel",
                "source_label": x.get("input") if search else x.get("inputChannelUrl"),
            }

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--per-channel", type=int, default=50)
    ap.add_argument("--import-apify", nargs="*")
    a = ap.parse_args()
    db = json.load(open(OUT)) if os.path.exists(OUT) else {"videos": {}}
    V = db["videos"]
    if a.import_apify:
        import_apify(a.import_apify, V); finalize(db); return
    jobs = []
    for name, url in CHANNELS.items():
        try: ids = flat(url, a.per_channel)
        except Exception as e: print("channel fail", name, e); ids = []
        print(f"{name}: {len(ids)} shorts listed"); jobs += [(i, "channel", name) for i in ids]
        time.sleep(2)
    for q in QUERIES:
        try: ids = search(q)
        except Exception as e: print("search fail", q, e); ids = []
        print(f"search '{q}': {len(ids)}"); jobs += [(i, "search", q) for i in ids]
        time.sleep(2)
    opts = {"quiet": True, "skip_download": True, "noplaylist": True, "no_warnings": True}
    with yt_dlp.YoutubeDL(opts) as y:
        for k, (vid, src, label) in enumerate(jobs):
            if vid in V: continue
            try: info = y.extract_info(f"https://www.youtube.com/shorts/{vid}", download=False)
            except Exception as e: print("skip", vid, str(e)[:80]); continue
            r = {k2: info.get(k2) for k2 in KEEP}
            r["video_id"] = r.pop("id"); r["duration_sec"] = r.pop("duration")
            r["description"] = (r["description"] or "")[:600]
            r["source"], r["source_label"] = src, label
            V[vid] = r
            if k % 10 == 0:
                json.dump(db, open(OUT, "w")); print(f"[{len(V)}] {r['channel']} {r['view_count']} {r['title'][:50]}")
            time.sleep(1.2)  # rate limit
    finalize(db)

def finalize(db):
    V = db["videos"]
    # derived metrics
    by = {}
    for r in V.values():
        if r["source"] == "channel": by.setdefault(r["channel"], []).append(r["view_count"] or 0)
    med = {c: statistics.median(v) for c, v in by.items()}
    for r in V.values():
        vw = r["view_count"] or 0
        m = med.get(r["channel"])
        r["channel_median_views"] = m
        r["outlier_score"] = round(vw / m, 3) if m else None
        r["like_view"] = round((r["like_count"] or 0) / vw, 5) if vw else None
        r["comment_view"] = round((r["comment_count"] or 0) / vw, 6) if vw else None
    db["channel_medians"] = med
    json.dump(db, open(OUT, "w"), indent=1)
    # selections: top 50 outliers / bottom 20 underperformers (channel-sourced, >=4 videos in channel)
    # skip videos < 7 days old (views still climbing) and non-Shorts (> 3 min)
    import datetime
    cutoff = (datetime.date.today() - datetime.timedelta(days=7)).isoformat()
    ch = [r for r in V.values() if r["outlier_score"] is not None and len(by[r["channel"]]) >= 4
          and r["view_count"] and (r["upload_date"] or "9") <= cutoff and (r["duration_sec"] or 0) <= 180]
    top = sorted(ch, key=lambda r: (r["outlier_score"], r["view_count"]), reverse=True)[:50]
    bottom = sorted([r for r in ch if r["outlier_score"] < 0.5], key=lambda r: r["outlier_score"])[:20]
    db["top50"] = [r["video_id"] for r in top]
    db["bottom20"] = [r["video_id"] for r in bottom]
    json.dump(db, open(OUT, "w"), indent=1)
    print("total", len(V), "medians", med, "top", len(top), "bottom", len(bottom))

if __name__ == "__main__":
    main()
