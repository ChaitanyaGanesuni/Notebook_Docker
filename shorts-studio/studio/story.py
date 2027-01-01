"""A story is one JSON file. `check` reads it before any money is spent.

Errors stop production. Warnings are places where the story departs from what the research
suggests, which can be a good idea: that is how new things get tested.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from . import paths

BEATS = ["hook", "want", "struggle", "low point", "turn", "miracle", "meaning", "close"]
LEVERS = {                                   # creative choices the learning loop compares; one value each per video
    "hero": ["shiva", "hanuman", "krishna", "ram", "ganesh", "devi", "human"],
    "hook": ["object mystery", "impossible obstacle", "direct plea", "surprising act", "question"],
    "tone": ["tears", "tender humour", "awe"],
    "speech": ["sparse hindi", "narrated hindi", "sparse english", "no words"],
    "length": ["under 20s", "20-35s", "36-60s"],
    "ending": ["loop", "touch", "wide", "last-line twist"],
    "title": ["outcome gap", "question", "name and legend"],
}
WORDS_PER_SECOND = 2.3                       # unhurried spoken Hindi


def load(slug: str) -> dict:
    return json.loads((paths.project(slug) / "story.json").read_text(encoding="utf-8"))


def timeline(story: dict) -> list[dict]:
    """Shots with start times. Dialogue may begin part-way through its shot (`line.at`)."""
    t, out = 0.0, []
    for s in story["shots"]:
        out.append({**s, "start": round(t, 3), "end": round(t + s["dur"], 3)})
        t += s["dur"]
    return out


def duration(story: dict) -> float:
    return round(sum(s["dur"] for s in story["shots"]), 3)


def lines(story: dict) -> list[dict]:
    return [dict(shot=s["id"], start=s["start"] + s["line"].get("at", .15), end=s["end"], **{k: v for k, v in s["line"].items() if k != "at"})
            for s in timeline(story) if s.get("line")]


def _grams(t: str, n: int = 5) -> set[str]:
    w = re.findall(r"[\w\u0900-\u097F]+", t.lower())
    return {" ".join(w[i:i + n]) for i in range(len(w) - n + 1)}


def overlap(story: dict, con) -> list[dict]:
    """Researched videos that share a five-word phrase with our script or title: a sign we copied."""
    ours = _grams(" . ".join([story["title"], *(l[k] for l in lines(story) for k in ("text", "en") if l.get(k))]))
    hits = []
    for r in con.execute("SELECT platform, id, url, title, transcript FROM videos"):
        if common := ours & _grams(f"{r['title'] or ''} . {r['transcript'] or ''}"):
            hits.append(dict(url=r["url"], title=r["title"], shared=sorted(common)[:3]))
    return hits


def check(story: dict, con=None) -> dict:
    err, warn = [], []
    need = lambda ok, msg, to=err: None if ok else to.append(msg)
    for k in ("title", "logline", "style", "cast", "places", "shots", "levers", "publish"):
        need(story.get(k), f"Missing: {k}")
    if err:
        return dict(ok=False, errors=err, warnings=warn, duration=0)
    shots, total = timeline(story), duration(story)
    for k, allowed in LEVERS.items():
        need(story["levers"].get(k) in allowed, f"levers.{k} must be one of: {', '.join(allowed)}")
    ids = [s["id"] for s in shots]
    need(len(set(ids)) == len(ids), "Two shots share an id")
    for s in shots:
        need(s.get("beat") in BEATS, f"Shot {s['id']}: beat must be one of {', '.join(BEATS)}")
        need(s.get("action"), f"Shot {s['id']}: describe what happens")
        need(s.get("place") in story["places"], f"Shot {s['id']}: unknown place {s.get('place')!r}")
        for c in s.get("cast", []):
            need(c in story["cast"], f"Shot {s['id']}: unknown character {c!r}")
        if ln := s.get("line"):
            need(ln.get("who") in story["cast"], f"Shot {s['id']}: unknown speaker {ln.get('who')!r}")
            need(ln.get("en"), f"Shot {s['id']}: add an English translation of the line")
            room, want = s["dur"] - ln.get("at", .15), len(ln["text"].split()) / WORDS_PER_SECOND
            need(want <= room + .25, f"Shot {s['id']}: the line needs about {want:.1f}s but has {room:.1f}s")
    beats = [s["beat"] for s in shots]
    for b in ("hook", "struggle", "low point", "miracle"):
        need(b in beats, f"No shot carries the beat '{b}'")
    order = [BEATS.index(b) for b in beats if b in BEATS]
    need(order == sorted(order), "Beats run out of order", warn)
    need(15 <= total <= 60, f"Length is {total}s; keep it between 15 and 60", err)
    need(20 <= total <= 35, f"Length is {total}s; the reference films run 30-44s and 20-35s had the best like rate on Instagram", warn)
    need(shots[0]["dur"] <= 2, "The first shot is longer than 2s; the references open on 1.3-1.6s shots", warn)
    mean = total / len(shots)
    need(1.3 <= mean <= 3.2, f"Average shot is {mean:.1f}s; the references average 1.5-2.9s", warn)
    need(any(s.get("frame") in ("close-up", "extreme close-up") and .35 * total <= s["start"] <= .8 * total for s in shots),
         "No face close-up in the emotional middle", warn)
    words = sum(len(l["text"].split()) for l in lines(story))
    if story["levers"].get("speech", "").startswith("sparse"):
        need(words <= 35, f"{words} spoken words is not sparse; the references use 10-25", warn)
    meta = story["publish"]
    need(0 < len(meta.get("title", "")) <= 100, "publish.title must be 1-100 characters")
    need(not re.search(r"[<>]", meta.get("title", "") + meta.get("description", "")), "YouTube refuses < and > in titles and descriptions")
    need(len(meta.get("description", "").encode()) <= 5000, "The description is over 5,000 bytes")
    need(meta.get("synthetic") is True, "publish.synthetic must be true: the AI-content disclosure is always sent")
    if con is not None:
        for h in overlap(story, con):
            err.append(f"Script shares a phrase with {h['url']}: {h['shared'][0]!r}. Rewrite it")
    return dict(ok=not err, errors=err, warnings=warn, duration=total, shots=len(shots), mean_shot=round(mean, 2), words=words)


def new(slug: str) -> Path:
    p = paths.project(slug)
    if (p / "story.json").exists():
        raise FileExistsError(f"{slug} already exists")
    p.mkdir(parents=True)
    shot = lambda i, beat, dur, **k: dict(id=f"{i:02}", beat=beat, dur=dur, place="main", frame="medium", camera="locked", cast=[], action="", sfx=[], **k)
    from . import canva                                        # imported here because canva itself reads stories
    (p / "story.json").write_text(json.dumps(dict(
        title="", logline="", style=canva.STYLE, levers={k: v[0] for k, v in LEVERS.items()}, cast=canva.CAST, props={}, places={"main": ""},
        shots=[shot(i + 1, b, 3.0) for i, b in enumerate(BEATS)],
        publish=dict(title="", description="", hashtags=[], instagram_caption="", synthetic=True)), ensure_ascii=False, indent=1), encoding="utf-8")
    return p / "story.json"
