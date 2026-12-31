"""Import scraped Shorts/Reels, tag them, search them, and measure what goes with breakout performance.

Two rules keep this honest:
  * reach is judged against audience size (views / followers), never raw views alone;
  * comparisons use only the `relevance` sample. Lists sorted by views contain winners by
    construction, so they can suggest ideas but cannot show that a feature works.
"""
from __future__ import annotations

import json
import math
import random
import re
import sqlite3
import statistics
from datetime import datetime, timezone

MIN_FOLLOWERS = 100          # below this, views/followers is mostly noise
BREAKOUT = 10                # "breakout" = views at least 10x the creator's followers

DEITIES = [
    ("shiva", r"shiv|mahadev|mahakal|bhole|shankar|nandi|parvati|markand|nayan+ar|शिव|महादेव|भोले|शंकर|नंदी|पार्वती|महाकाल"),
    ("krishna", r"krishn|kanha|radha|gopal|laddu|कृष्ण|कान्हा|राधा|गोपाल|लड्डू"),
    ("hanuman", r"hanuman|bajrang|हनुमान|बजरंग"),
    ("ram", r"\bram\b|ramayan|sita\b|shabri|राम|सीता|शबरी"),
    ("ganesh", r"ganesh|ganpati|गणेश|गणपति"),
    ("devi", r"\bkali\b|durga|lakshmi|काली|दुर्गा|लक्ष्मी"),
]
THEMES = [                    # first match wins, most specific first
    ("miracle for a devotee", r"devotee|bhakt\b|prayed|faith|miracle|saved|saves|prayer|devotion|blind|भक्त|भक्ति|चमत्कार|श्रद्धा|विश्वास|बचा"),
    ("play and humour", r"funny|cute|baby|naughty|natkhat|comedy|bal |prank|laddu|😂|🤣|नटखट|मज़ेदार|बाल "),
    ("family love or betrayal", r"\bmom|mother|father|\bmaa\b|papa|beti|beta\b|son\b|daughter|wife|husband|girlfriend|brother|bhai|माँ|मां|पिता|बेटी|बेटा|भाई|पत्नी"),
    ("power and battle", r"battle|\bvs\b|attack|anger|warrior|rage|tandav|fight|demon|giant|war\b|क्रोध|युद्ध|तांडव|राक्षस"),
    ("untold why", r"\bwhy\b|secret|real reason|kyu|kyon|kaise|untold|क्यों|रहस्य|कैसे|असली"),
]


def _first(rules, text, default):
    return next((name for name, rx in rules if re.search(rx, text, re.I)), default)


def duration_bucket(s: float | None) -> str | None:
    if not s:
        return None
    for top, name in ((10.5, "1. up to 10s"), (20.5, "2. 11-20s"), (35.5, "3. 21-35s"), (60.5, "4. 36-60s")):
        if s <= top:
            return name
    return "5. over 60s"


def features(row) -> dict[str, str]:
    title = row["title"] or ""
    text = f"{title} {row['description'] or ''}"
    clean = re.sub(r"#\S+", "", title)
    deva = len(re.findall(r"[\u0900-\u097F]", clean))
    out = {
        "deity": _first(DEITIES, text, "none"),
        "theme": _first(THEMES, title if row["platform"] == "youtube" else text, "other"),
        "title_form": "open question or cliffhanger" if re.search(r"\?|\.\.\.|…|then this|what happen|phir ", clean, re.I) else "statement",
        "title_script": "Devanagari" if deva > 5 else "Latin",
        "spoken": "has speech" if row["transcript"] else "unknown",
    }
    if b := duration_bucket(row["duration_s"]):
        out["duration"] = b
    return out


def _date(v):
    return (v or "")[:10] or None


def import_rows(con: sqlite3.Connection, platform: str, rows: list[dict], sample: str, fetched_at: str | None = None) -> int:
    """Insert scraper rows. A richer copy (with followers) replaces a poorer one; nothing is lost."""
    fetched_at = fetched_at or datetime.now(timezone.utc).isoformat(timespec="seconds")
    n = 0
    for r in rows:
        if platform == "youtube":
            if not r.get("id") or r.get("viewCount") is None:
                continue
            v = dict(id=r["id"], url=f"https://www.youtube.com/shorts/{r['id']}", title=r.get("title"), description=r.get("text"),
                     transcript=r.get("transcript"), creator=r.get("channelName"), creator_url=r.get("channelUrl"),
                     followers=r.get("numberOfSubscribers"), country=r.get("channelLocation"), creator_videos=r.get("channelTotalVideos"),
                     creator_views=r.get("channelTotalViews"), creator_joined=_date(r.get("channelJoinedDate")), views=r["viewCount"],
                     likes=r.get("likes") or None, comments=r.get("commentsCount"), duration_s=r.get("durationSeconds"),
                     published_at=_date(r.get("date")), audio_title=None, query=r.get("input"))
        else:
            m = re.search(r"/reel/([^/]+)", r.get("reelUrl") or "")
            if not m or r.get("plays") is None:
                continue
            cap = (r.get("caption") or "").strip()
            v = dict(id=m[1], url=r["reelUrl"], title=cap.split("\n")[0][:140], description=cap, transcript=r.get("transcript"),
                     creator=r.get("authorUsername"), creator_url=f"https://www.instagram.com/{r.get('authorUsername')}/",
                     followers=r.get("authorFollowers"), country=None, creator_videos=None, creator_views=None, creator_joined=None,
                     views=r["plays"], likes=r.get("likes"), comments=r.get("comments"), duration_s=r.get("durationSeconds"),
                     published_at=_date(r.get("postedAt")), audio_title=r.get("audioTitle"), query=r.get("keyword") or r.get("inputUrl"))
        old = con.execute("SELECT * FROM videos WHERE platform=? AND id=?", (platform, v["id"])).fetchone()
        if old:                                    # keep what we knew; keep the first sample label (it decides eligibility)
            v = {k: (v[k] if v[k] not in (None, "") else old[k]) for k in v}
            smp = "relevance" if "relevance" in (old["sample"], sample) else old["sample"]
        else:
            smp, n = sample, n + 1
        v.update(platform=platform, sample=smp, fetched_at=fetched_at)
        con.execute(f"INSERT OR REPLACE INTO videos ({','.join(v)}) VALUES ({','.join(':' + k for k in v)})", v)
    con.commit()
    return n


def reindex(con: sqlite3.Connection) -> None:
    con.execute("DELETE FROM video_search")
    con.execute("DELETE FROM tags")
    for r in con.execute("SELECT * FROM videos").fetchall():
        con.execute("INSERT INTO video_search VALUES (?,?,?,?,?,?)", (r["platform"], r["id"], r["title"], r["description"], r["transcript"], r["creator"]))
        con.executemany("INSERT INTO tags VALUES (?,?,?,?)", [(r["platform"], r["id"], f, v) for f, v in features(r).items()])
    con.commit()


def search(con, text: str = "", platform: str | None = None, max_followers: int | None = None, min_views: int = 0, sort: str = "outlier", limit: int = 20):
    order = {"outlier": "outlier DESC", "views": "v.views DESC", "likes": "like_rate DESC", "new": "v.published_at DESC"}[sort]
    sql = f"""SELECT v.*, v.views*1.0/MAX(v.followers,{MIN_FOLLOWERS}) AS outlier, 100.0*v.likes/NULLIF(v.views,0) AS like_rate FROM videos v"""
    where, args = ["v.views >= ?"], [min_views]
    if text:
        sql += " JOIN video_search s ON s.platform=v.platform AND s.id=v.id"
        where.append("video_search MATCH ?")
        args.append(" ".join('"' + w.replace('"', "") + '"' for w in text.split()))
    if platform:
        where.append("v.platform=?"); args.append(platform)
    if max_followers:
        where.append("v.followers BETWEEN 1 AND ?"); args.append(max_followers)
    return con.execute(f"{sql} WHERE {' AND '.join(where)} ORDER BY {order} LIMIT ?", (*args, limit)).fetchall()


def _fisher(a: int, n1: int, b: int, n2: int) -> float:
    """Two-sided Fisher exact test for a/n1 versus b/n2."""
    k, n = a + b, n1 + n2
    total = math.comb(n, k)
    p = [math.comb(n1, i) * math.comb(n2, k - i) / total for i in range(max(0, k - n2), min(k, n1) + 1)]
    obs = math.comb(n1, a) * math.comb(n2, b) / total
    return min(1.0, sum(x for x in p if x <= obs * (1 + 1e-9)))


def _wilson(k: int, n: int) -> list[float]:
    z, ph = 1.96, k / n
    c, w = ph + z * z / (2 * n), z * math.sqrt(ph * (1 - ph) / n + z * z / (4 * n * n))
    d = 1 + z * z / n
    return [round((c - w) / d, 3), round((c + w) / d, 3)]


def evidence(con, platform: str, deity: str | None = None, min_group: int = 15, seed: int = 7) -> list[dict]:
    """Which features go with stronger results, inside one platform's `relevance` sample.

    Outcomes: `reach` = top third of the sample by views/followers; `likes` = top third by likes/view.
    Creators are capped at 3 videos. Exact tests, corrected for the number of comparisons
    (Benjamini-Hochberg); anything above q=0.10 is reported as "no clear difference".
    This is association in search results, not proof that a feature causes reach.
    """
    rows = con.execute("SELECT * FROM videos WHERE platform=? AND sample='relevance' AND followers>=? AND views>=100",
                       (platform, MIN_FOLLOWERS)).fetchall()
    random.Random(seed).shuffle(rows)
    seen: dict = {}
    kept = []
    for r in rows:
        seen[r["creator"]] = seen.get(r["creator"], 0) + 1
        f = features(r)
        if seen[r["creator"]] <= 3 and (not deity or f["deity"] == deity):
            kept.append((r, f))
    out = []
    for outcome, value in (("reach", lambda r: r["views"] / r["followers"]), ("likes", lambda r: r["likes"] / r["views"] if r["likes"] else None)):
        pool = [(value(r), f) for r, f in kept if value(r) is not None]
        if len(pool) < 3 * min_group:
            continue
        cut = sorted(v for v, _ in pool)[int(len(pool) * 2 / 3)]
        for feat in ("duration", "deity", "theme", "title_form", "title_script"):
            for val in sorted({f.get(feat) for _, f in pool} - {None}):
                g = [v for v, f in pool if f.get(feat) == val]
                rest = [v for v, f in pool if f.get(feat) not in (val, None)]
                if min(len(g), len(rest)) < min_group:
                    continue
                a, b = sum(v >= cut for v in g), sum(v >= cut for v in rest)
                out.append(dict(platform=platform, outcome=outcome, feature=feat, value=val, n=len(g), top_rate=round(a / len(g), 3),
                                ci=_wilson(a, len(g)), rest_rate=round(b / len(rest), 3), median=round(statistics.median(g), 4),
                                p=_fisher(a, len(g), b, len(rest))))
    out.sort(key=lambda d: d["p"])
    q = 1.0
    for i in range(len(out) - 1, -1, -1):
        q = min(q, out[i]["p"] * len(out) / (i + 1))
        d = out[i]
        d["q"], d["p"] = round(q, 4), round(d["p"], 4)
        d["verdict"] = "no clear difference" if q > .10 else "stronger" if d["top_rate"] > d["rest_rate"] else "weaker"
    return out


def repeat_winners(con, min_videos: int = 5) -> list[dict]:
    """Creators whose *typical* video beats their audience size: a repeatable formula, not one lucky hit."""
    by: dict = {}
    for r in con.execute(f"SELECT * FROM videos WHERE followers>={MIN_FOLLOWERS}"):
        by.setdefault((r["platform"], r["creator"]), []).append(r)
    out = []
    for (p, c), rs in by.items():
        if len(rs) < min_videos:
            continue
        m = [r["views"] / r["followers"] for r in rs]
        out.append(dict(platform=p, creator=c, url=rs[0]["creator_url"], followers=rs[0]["followers"], videos=len(rs),
                        median_views=int(statistics.median(r["views"] for r in rs)), best_views=max(r["views"] for r in rs),
                        median_multiple=round(statistics.median(m), 1), hit_share=round(sum(x >= BREAKOUT for x in m) / len(m), 2),
                        median_duration=statistics.median([r["duration_s"] for r in rs if r["duration_s"]] or [0])))
    return sorted(out, key=lambda d: -d["median_multiple"])


def summary(con) -> dict:
    g = lambda q: con.execute(q).fetchone()[0]
    return dict(videos=g("SELECT COUNT(*) FROM videos"), youtube=g("SELECT COUNT(*) FROM videos WHERE platform='youtube'"),
                instagram=g("SELECT COUNT(*) FROM videos WHERE platform='instagram'"),
                creators=g("SELECT COUNT(DISTINCT platform||creator) FROM videos WHERE creator IS NOT NULL"),
                with_followers=g("SELECT COUNT(*) FROM videos WHERE followers IS NOT NULL"),
                comparable=g(f"SELECT COUNT(*) FROM videos WHERE sample='relevance' AND followers>={MIN_FOLLOWERS}"),
                first=g("SELECT MIN(published_at) FROM videos"), last=g("SELECT MAX(published_at) FROM videos"))
