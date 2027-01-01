"""Automatic checks on a finished file. They catch technical faults, not whether it is moving."""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

import numpy as np

from . import assemble, reference
from . import story as st


def _detect(path: Path) -> tuple[list[float], list[float]]:
    err = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-vf", "scale=270:-2,blackdetect=d=0.2:pix_th=0.06,freezedetect=n=0.0005:d=2.5",
                          "-an", "-f", "null", "-"], capture_output=True, text=True).stderr
    return [float(x) for x in re.findall(r"black_start:([\d.]+)", err)], [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", err)]


def check(path: Path, story: dict, animatic: bool = False) -> dict:
    info, loud, total = reference.probe(path), reference.loudness(path), st.duration(story)
    black, frozen = _detect(path)
    cuts = reference.shots(path)
    first, last = reference.frame_at(path, 0), reference.frame_at(path, info["video_duration"] - .1)
    rows = []
    add = lambda name, ok, detail, hard=True: rows.append(dict(check=name, ok=bool(ok), detail=detail, blocks=hard))
    add("9:16 at 1080x1920", (info["width"], info["height"]) == (1080, 1920), f"{info['width']}x{info['height']}")
    add("Length matches the story", abs(info["video_duration"] - total) < .4, f"{info['video_duration']:.1f}s for a {total:g}s story")
    add("Has sound", info["has_audio"], "yes" if info["has_audio"] else "no audio track")
    add("Loudness near -14 LUFS", loud["lufs"] is not None and abs(loud["lufs"] + 14) <= 1.5, f"{loud['lufs']} LUFS")
    add("No clipping", (loud["true_peak"] or 0) <= -.5, f"true peak {loud['true_peak']} dB")
    add("No black gaps", not black, "none" if not black else f"at {black}")
    add("Opening frame is visible", first is not None and first.mean() > 12, f"brightness {0 if first is None else first.mean():.0f}/255")
    add("Nothing frozen for 2.5s", not frozen, "none" if not frozen else f"at {frozen}", hard=not animatic)
    add("Cuts match the plan", abs(len(cuts) - len(story["shots"])) <= max(2, len(story["shots"]) // 4), f"{len(cuts)} shots found, {len(story['shots'])} planned", hard=False)
    for l in st.lines(story):
        x0, y0, x1, y1 = assemble.caption(l["text"], l.get("en"))[1]
        s = assemble.SAFE
        if not (x0 >= s["side"] * 1080 - 6 and x1 <= (1 - s["side"]) * 1080 + 6 and y1 <= (1 - s["bottom"]) * 1920 + 2 and y0 >= s["top"] * 1920):
            add(f"Caption {l['shot']} in the safe area", False, l["text"])
    if story["levers"].get("ending") == "loop" and first is not None and last is not None:
        k = reference.similarity(first, last)
        add("End flows into the start", k > .6, f"similarity {k}", hard=False)
    return dict(ok=all(r["ok"] or not r["blocks"] for r in rows), rows=rows)


def heard(path: Path, story: dict, model: str = "small") -> list[dict]:
    """Transcribe the finished film and compare with the script. A machine check; still listen to it."""
    import difflib

    from faster_whisper import WhisperModel

    from . import voice
    a = voice.read(path, 16000)
    m, out = WhisperModel(model, device="cpu", compute_type="int8"), []
    norm = lambda t: re.sub(r"[^\u0900-\u0963\u0966-\u097Fa-z ]", "", t.lower().replace("ँ", "ं")).strip()
    alike = lambda x, y: round(difflib.SequenceMatcher(None, norm(x).replace(" ", ""), norm(y).replace(" ", "")).ratio(), 2)
    script = " ".join(l["text"] for l in st.lines(story))               # the whole film first: single short lines are often misheard
    got = "".join(s.text for s in m.transcribe(a, language="hi", condition_on_previous_text=False)[0]).strip()
    out.append(dict(shot="whole film", script=script, heard=got, match=alike(script, got)))
    for l in st.lines(story):
        seg = a[int(max(0, l["start"] - .2) * 16000):int((l["end"] + .4) * 16000)]
        got = "".join(s.text for s in m.transcribe(np.pad(seg, 8000), language="hi")[0]).strip()
        out.append(dict(shot=l["shot"], script=l["text"], heard=got, match=alike(l["text"], got)))
    return out
