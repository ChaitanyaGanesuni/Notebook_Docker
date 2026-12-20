#!/usr/bin/env python3
"""Phase 2 stats: viral top-50 vs bottom-20 (metadata + transcripts + visual metrics).

Usage: python3 scripts/analyze_patterns.py > data/patterns.json
"""
import json, os, re, statistics as st, collections

db = json.load(open("data/videos_raw.json"))
V = db["videos"]
T = {f[:-5]: json.load(open("data/transcripts/" + f)) for f in os.listdir("data/transcripts")}
M = json.load(open("data/samples_metrics.json")) if os.path.exists("data/samples_metrics.json") else {}

EMOJI = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF]")
FILLER = re.compile(r"\[(music|applause|laughter)\]", re.I)


def words(t):
    return [w for w in FILLER.sub(" ", t or "").split() if w.strip()]


def hook(vid, n=12):
    tr = T.get(vid)
    return " ".join(words(tr["text"])[:n]) if tr else None


def first_speech(vid):
    tr = T.get(vid)
    if not tr or not tr.get("segments"):
        return None
    segs = [s for s in tr["segments"] if words(s["text"])]
    return round(float(segs[0]["start"]), 2) if segs else None


def wpm(vid):
    tr, r = T.get(vid), V[vid]
    if not tr or not r["duration_sec"]:
        return None
    return round(len(words(tr["text"])) / r["duration_sec"] * 60)


def med(xs):
    xs = [x for x in xs if x is not None]
    return round(st.median(xs), 4) if xs else None


def title_feats(t):
    return dict(emoji=bool(EMOJI.search(t)), how=t.lower().startswith(("how", "why", "what")),
                vs=" vs" in t.lower(), question="?" in t, hashtag="#" in t, words=len(t.split()),
                story=bool(re.match(r"^(the|a|an)\b", t.lower())))


def group(ids):
    rs = [V[i] for i in ids]
    tf = [title_feats(r["title"]) for r in rs]
    return dict(
        n=len(rs),
        median_views=med([r["view_count"] for r in rs]),
        median_outlier=med([r["outlier_score"] for r in rs]),
        median_duration=med([r["duration_sec"] for r in rs]),
        like_view=med([r["like_view"] for r in rs]),
        comment_view=med([r["comment_view"] for r in rs]),
        wpm=med([wpm(i) for i in ids]),
        first_speech_sec=med([first_speech(i) for i in ids]),
        transcripts=sum(1 for i in ids if i in T),
        title_emoji=round(sum(f["emoji"] for f in tf) / len(tf), 2),
        title_how_why=round(sum(f["how"] for f in tf) / len(tf), 2),
        title_vs=round(sum(f["vs"] for f in tf) / len(tf), 2),
        title_story=round(sum(f["story"] for f in tf) / len(tf), 2),
        title_hashtag=round(sum(f["hashtag"] for f in tf) / len(tf), 2),
        title_words=med([f["words"] for f in tf]),
    )


chan = [r for r in V.values() if r["source"] == "channel" and r["outlier_score"] is not None and r["view_count"]]
# duration buckets vs outlier (all channel videos, per-channel normalised)
buckets = collections.OrderedDict([("<15s", (0, 15)), ("15-30s", (15, 30)), ("30-45s", (30, 45)),
                                   ("45-60s", (45, 60.5)), (">60s", (60.5, 999))])
dur = {}
for k, (a, b) in buckets.items():
    xs = [r["outlier_score"] for r in chan if a <= (r["duration_sec"] or 0) < b]
    dur[k] = dict(n=len(xs), median_outlier=med(xs), share_over_2x=round(sum(x >= 2 for x in xs) / len(xs), 2) if xs else None)

# Zack D. Films only (n=150, cleanest single-format sample): emoji in title vs outlier
zack = [r for r in chan if r["channel"] == "Zack D. Films"]
emo = collections.defaultdict(list)
for r in zack:
    e = EMOJI.findall(r["title"])
    emo[e[-1] if e else "none"].append(r["outlier_score"])
emoji_tbl = {k: dict(n=len(v), median_outlier=med(v)) for k, v in sorted(emo.items(), key=lambda kv: -len(kv[1])) if len(v) >= 4}

out = dict(
    top50=group(db["top50"]), bottom20=group(db["bottom20"]),
    duration_buckets=dur, zack_emoji=emoji_tbl,
    hooks_top=[dict(id=i, channel=V[i]["channel"], views=V[i]["view_count"], outlier=V[i]["outlier_score"],
                    title=V[i]["title"], hook=hook(i), first_speech=first_speech(i), wpm=wpm(i)) for i in db["top50"]],
    hooks_bottom=[dict(id=i, channel=V[i]["channel"], views=V[i]["view_count"], outlier=V[i]["outlier_score"],
                       title=V[i]["title"], hook=hook(i), first_speech=first_speech(i), wpm=wpm(i)) for i in db["bottom20"]],
    samples={k: dict(title=V[k]["title"] if k in V else k, **v) for k, v in M.items()},
    search_top=[dict(channel=r["channel"], views=r["view_count"], dur=r["duration_sec"], title=r["title"])
                for r in sorted([r for r in V.values() if r["source"] == "search"], key=lambda r: -(r["view_count"] or 0))[:15]],
)
print(json.dumps(out, indent=1, ensure_ascii=False))
