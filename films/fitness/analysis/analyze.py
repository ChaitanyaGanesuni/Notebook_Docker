"""Pattern analysis of data/viral_shorts_dataset.json (public metadata) -> data/stats.json and stats.md.
Tiers: viral >= 500K views, mid 5K-500K, low < 5K, plus ours (@30daysclub)."""
import json, re, statistics as st, pathlib, datetime, collections
P = pathlib.Path(__file__).resolve().parent
import sys
D = json.load(open(sys.argv[1] if len(sys.argv) > 1 else P / "data" / "viral_shorts_dataset.json"))
rows = [r for r in D if r.get("views")]
EMOJI = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF]")
FORMATS = {
    "what_happens": r"what (happens|would happen|actually happens|does)|does to your body|happens to your body",
    "i_did_challenge": r"\bi (did|tried|ate|stopped|quit|walked|drank)\b",
    "n_days_challenge": r"\b\d+\s*days?\b|\bday \d+\b|\beveryday\b|\bevery day\b|\ba day\b",
    "mistake_stop": r"\bstop\b|\bmistake|\bwrong\b|\bnever\b|\bdon'?t\b",
    "vs_level": r"\bvs\.?\b|\blevel\b|\b\d+ ?vs ?\d+\b",
    "secret_hidden": r"secret|hidden|nobody|no one|they don'?t",
    "myth": r"\bmyth|\blie\b|\bfake\b|\btruth\b",
    "before_after": r"before|after|transformation|results",
    "what_if": r"\bwhat if\b",
    "how_to": r"\bhow to\b|\bbest\b|\btips?\b",
    "question_title": r"\?",
}
TOPICS = {"push-ups": r"push.?ups?|pushups?", "squats": r"squats?", "plank": r"plank", "walking/steps": r"walk|steps", "running": r"\brun",
          "sugar": r"sugar", "water": r"water", "sleep": r"sleep", "cold shower": r"cold (shower|plunge|water)", "alcohol": r"alcohol|beer|drink(ing)? (alcohol|beer)",
          "abs/belly": r"\babs\b|belly|six.?pack", "dead hang/grip": r"hang|grip", "posture": r"posture", "jumping jacks": r"jumping jack",
          "pull-ups": r"pull.?ups?", "phone": r"phone|screen"}

def tier(r):
    if r.get("source") == "ours": return "ours"
    v = r["views"]; return "viral" if v >= 500_000 else "mid" if v >= 5_000 else "low"

def med(x):
    x = [v for v in x if v is not None]; return round(st.median(x), 4) if x else None

def feats(r):
    t = r.get("title") or ""; d = r.get("description") or ""; tl = t.lower()
    words = t.split(); caps = [w for w in words if len(w) > 2 and w.isupper()]
    f = dict(title_chars=len(t), title_words=len(words), has_number=bool(re.search(r"\d", t)), has_emoji=bool(EMOJI.search(t)),
             caps_share=len(caps) / max(1, len(words)), has_question=t.strip().endswith("?") or "?" in t,
             hashtags=len(set(h.lower() for h in r.get("hashtags") or [])), has_shorts_tag="#shorts" in (t + " " + d).lower(),
             desc_chars=len(d), cta_subscribe=bool(re.search(r"subscribe|follow", d.lower())), cta_comment=bool(re.search(r"comment", d.lower())),
             series=bool(re.search(r"\bpart \d|\bpt\.? ?\d|\bday \d+\b|\bep(isode)? ?\d", tl)))
    for k, rx in FORMATS.items(): f["fmt_" + k] = bool(re.search(rx, tl))
    for k, rx in TOPICS.items(): f["top_" + k] = bool(re.search(rx, tl))
    try:
        pd = datetime.date.fromisoformat((r.get("publish_date") or "")[:10]); age = max(1, (datetime.date(2026, 12, 20) - pd).days)
        f["age_days"] = age; f["views_per_day"] = r["views"] / age
    except Exception: f["age_days"] = None; f["views_per_day"] = None
    return f

for r in rows: r["tier"] = tier(r); r["f"] = feats(r)
T = collections.defaultdict(list)
for r in rows: T[r["tier"]].append(r)
S = {"n_total_rows": len(D), "n_shorts": len(rows), "tiers": {k: len(v) for k, v in T.items()}}
def block(rs):
    if not rs: return {}
    F = [r["f"] for r in rs]
    b = dict(n=len(rs), median_views=med([r["views"] for r in rs]), median_duration=med([r.get("duration_sec") for r in rs]),
             median_like_rate=med([r.get("like_to_view_ratio") for r in rs]), median_comment_rate=med([r.get("comment_to_view_ratio") for r in rs]),
             median_title_chars=med([f["title_chars"] for f in F]), median_title_words=med([f["title_words"] for f in F]),
             median_hashtags=med([f["hashtags"] for f in F]), median_desc_chars=med([f["desc_chars"] for f in F]))
    for k in ["has_number", "has_emoji", "has_question", "has_shorts_tag", "cta_subscribe", "cta_comment", "series"] + ["fmt_" + k for k in FORMATS]:
        b["pct_" + k] = round(100 * sum(f[k] for f in F) / len(F))
    b["pct_caps_heavy"] = round(100 * sum(f["caps_share"] >= 0.5 for f in F) / len(F))
    return b
S["by_tier"] = {k: block(v) for k, v in T.items()}
for k, v in T.items(): S["by_tier"][k]["median_age_days"] = med([r["f"]["age_days"] for r in v]); S["by_tier"][k]["median_views_per_day"] = med([r["f"]["views_per_day"] for r in v])
ext = [r for r in rows if r["tier"] != "ours"]
# format and topic lift: median views and viral share when present
def lift(key):
    yes = [r for r in ext if r["f"][key]]; no = [r for r in ext if not r["f"][key]]
    return dict(n=len(yes), median_views=med([r["views"] for r in yes]), pct_viral=round(100 * sum(r["tier"] == "viral" for r in yes) / max(1, len(yes))),
                median_like_rate=med([r.get("like_to_view_ratio") for r in yes]), others_median_views=med([r["views"] for r in no]))
S["formats"] = {k: lift("fmt_" + k) for k in FORMATS}
S["topics"] = {k: lift("top_" + k) for k in TOPICS}
for k in ["has_number", "has_emoji", "has_question", "series", "has_shorts_tag"]: S["formats"]["title_" + k] = lift(k)
# like-rate leaders among Shorts with >= 100K views
hi = sorted([r for r in ext if r["views"] >= 100_000 and r.get("like_to_view_ratio")], key=lambda r: -r["like_to_view_ratio"])
S["top_like_rate"] = [dict(title=r["title"], channel=r.get("channel"), views=r["views"], like_rate=r["like_to_view_ratio"], dur=r.get("duration_sec")) for r in hi[:15]]
top = sorted(ext, key=lambda r: -r["views"])
S["top_30"] = [dict(title=r["title"], channel=r.get("channel"), views=r["views"], likes=r.get("likes"), like_rate=r.get("like_to_view_ratio"), dur=r.get("duration_sec"),
                    hashtags=(r.get("hashtags") or [])[:6], query=r.get("query"), age_days=r["f"]["age_days"], views_per_day=round(r["f"]["views_per_day"] or 0)) for r in top[:30]]
S["ours"] = [dict(title=r["title"], views=r["views"], likes=r.get("likes"), like_rate=r.get("like_to_view_ratio"), dur=r.get("duration_sec"), comments=r.get("comments"),
                  hashtags=r.get("hashtags")) for r in T["ours"]]
ch = collections.Counter(r.get("channel") for r in T["viral"]); S["viral_channels"] = ch.most_common(25)
ht = collections.Counter(h.lower() for r in T["viral"] for h in set(r.get("hashtags") or [])); S["viral_hashtags"] = ht.most_common(30)
json.dump(S, open(P / "data" / "stats.json", "w"), indent=1, ensure_ascii=False)
print(json.dumps({k: S[k] for k in ["n_total_rows", "n_shorts", "tiers"]}, indent=1))
