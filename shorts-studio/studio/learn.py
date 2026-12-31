"""Choose what to try next from our own results.

Each finished video gets a score: its average rank among our videos on views, watch-through, shares
per view and subscribers per view. Every creative choice keeps a running tally of videos that beat
our midpoint, and the next video is drawn from those tallies (Thompson sampling), which favours what
works while still testing what is uncertain. With few videos the draw is mostly exploration, and the
report says so instead of naming winners.
"""
from __future__ import annotations

import json
import random

from .metrics import latest
from .story import LEVERS

ENOUGH = 8                    # videos per choice before we call it a finding


def scores(con) -> dict[str, float]:
    rows = [r for r in latest(con) if (r["views"] or 0) > 0]
    metric = {"views": lambda r: r["views"], "watch": lambda r: r["avg_view_pct"], "shares": lambda r: r["shares"] / r["views"] if r["shares"] is not None else None,
              "subs": lambda r: r["subs_gained"] / r["views"] if r["subs_gained"] is not None else None}
    ranks: dict[str, list[float]] = {r["slug"]: [] for r in rows}
    for f in metric.values():
        have = [(f(r), r["slug"]) for r in rows if f(r) is not None]
        for v, slug in have:
            if len(have) > 1:
                ranks[slug].append((sum(x < v for x, _ in have) + .5 * (sum(x == v for x, _ in have) - 1)) / (len(have) - 1))
    return {s: round(sum(v) / len(v), 3) for s, v in ranks.items() if v}


def tallies(con) -> dict[str, dict[str, list[int]]]:
    sc, t = scores(con), {k: {v: [0, 0] for v in vs} for k, vs in LEVERS.items()}
    for r in latest(con):
        if r["slug"] in sc:
            for k, v in json.loads(r["levers"]).items():
                if v in t.get(k, {}):
                    t[k][v][0 if sc[r["slug"]] > .5 else 1] += 1
    return t


def propose(con, seed: int | None = None, keep: dict | None = None, change: int = 2) -> dict:
    """Levers for the next video. Starts from our best video and changes at most `change` things, so results stay readable."""
    r, t, sc = random.Random(seed), tallies(con), scores(con)
    rows = {x["slug"]: json.loads(x["levers"]) for x in latest(con)}
    base = dict(rows[max(sc, key=sc.get)]) if sc else {k: r.choice(v) for k, v in LEVERS.items()}
    draw = {k: {v: r.betavariate(1 + w, 1 + l) for v, (w, l) in vs.items()} for k, vs in t.items()}
    gain = sorted(((max(d.values()) - d.get(base.get(k), 0), k) for k, d in draw.items() if k not in (keep or {})), reverse=True)
    out = {**base, **(keep or {})}
    for g, k in gain[:change if sc else 0]:
        if g > 0:
            out[k] = max(draw[k], key=draw[k].get)
    return dict(levers=out, changed=[k for k in out if out[k] != base.get(k)], based_on=max(sc, key=sc.get) if sc else None)


def report(con) -> list[dict]:
    out = []
    for k, vs in tallies(con).items():
        for v, (w, l) in vs.items():
            if w + l:
                out.append(dict(lever=k, value=v, videos=w + l, above_midpoint=w, reading="too few videos to say" if w + l < ENOUGH else f"{w / (w + l):.0%} beat our midpoint"))
    return sorted(out, key=lambda d: -d["videos"])
