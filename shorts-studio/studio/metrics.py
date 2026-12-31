"""Bring results home and read them against the storyboard."""
from __future__ import annotations

import json
from datetime import date, datetime

from . import story as st

FIELDS = dict(views="views", engagedViews="engaged_views", averageViewPercentage="avg_view_pct", likes="likes", shares="shares", comments="comments", subscribersGained="subs_gained")


def record(con, slug: str, day: str | None = None, **values) -> None:
    """Store one day's totals. Also used to type in Instagram Insights by hand."""
    day = day or date.today().isoformat()
    bad = set(values) - {"views", "engaged_views", "avg_view_pct", "hook_hold", "likes", "shares", "comments", "subs_gained", "retention"}
    if bad:
        raise ValueError(f"Unknown measurements: {', '.join(sorted(bad))}")
    con.execute("INSERT OR IGNORE INTO results (slug, day) VALUES (?,?)", (slug, day))
    for k, v in values.items():
        con.execute(f"UPDATE results SET {k}=? WHERE slug=? AND day=?", (v, slug, day))
    con.commit()


def hold_at(curve: list[list[float]], seconds: float, total: float) -> float | None:
    """Share of viewers still watching at a given second."""
    near = [w for r, w in curve if r * total >= seconds]
    return round(near[0], 3) if near else None


def fetch(con, analytics, today: str | None = None) -> list[dict]:
    today, out = today or date.today().isoformat(), []
    for r in con.execute("SELECT * FROM productions WHERE platform_id IS NOT NULL").fetchall():
        start = (r["publish_at"] or r["approved_at"])[:10]
        if start > today:
            continue
        q = lambda **k: analytics.reports().query(ids="channel==MINE", startDate=start, endDate=today, filters=f"video=={r['platform_id']}", **k).execute()
        rep = q(metrics=",".join(FIELDS))
        if not rep.get("rows"):
            continue
        vals = {FIELDS[h["name"]]: v for h, v in zip(rep["columnHeaders"], rep["rows"][0]) if h["name"] in FIELDS}
        curve = q(metrics="audienceWatchRatio", dimensions="elapsedVideoTimeRatio").get("rows") or []
        if curve:
            vals.update(retention=json.dumps(curve), hook_hold=hold_at(curve, 3, st.duration(st.load(r["slug"]))))
        record(con, r["slug"], today, **vals)
        out.append(dict(slug=r["slug"], **{k: v for k, v in vals.items() if k != "retention"}))
    return out


def drops(story: dict, curve: list[list[float]], worst: int = 3) -> list[dict]:
    """The shots where the most viewers left, per second, so the next edit fixes the right moment."""
    total, out = st.duration(story), []
    at = lambda t: min(curve, key=lambda p: abs(p[0] * total - t))[1]
    for s in st.timeline(story):
        out.append(dict(shot=s["id"], beat=s["beat"], action=s["action"][:80], lost_per_second=round((at(s["start"]) - at(s["end"])) / s["dur"], 4)))
    return sorted((o for o in out if o["lost_per_second"] > 0), key=lambda o: -o["lost_per_second"])[:worst]


def latest(con) -> list[dict]:
    return [dict(r) for r in con.execute("SELECT r.*, p.levers, p.title FROM results r JOIN productions p USING (slug) WHERE r.day=(SELECT MAX(day) FROM results x WHERE x.slug=r.slug)")]
