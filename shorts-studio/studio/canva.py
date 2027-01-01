"""The Canva route: draw every scene as a picture first, then bring those pictures to life.

Python cannot reach Canva. Claude sends these requests with the Canva connector and saves what comes back.
Three scenes are drawn in one wide picture, because a model keeps a face and an object the same inside a
single picture far better than between pictures, and because Canva allows roughly one picture every five minutes.
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np

from . import assemble, paths
from . import story as st

PER_SHEET, PER_CLIP, CLIP_SECONDS = 3, 5, 15
LIGHT = "Strong orange lamp light against deep teal-blue night, thin orange rim light on figures, crisp flat low-poly facets with hand-painted brush texture."
CLEAN = "Each person has two arms and two hands with five fingers. No text, no captions, no watermark."

# The house look: what the three films the owner chose have in common, described in words. Every new story starts with it.
STYLE = ("Stylised 3D animated film look: faces, bodies and stone built from strongly chiselled flat low-poly facets, softened by hand-painted brush texture, simplified "
         "exaggerated shapes, crisp clean edges, matte surfaces. Strong orange lamp light against deep teal-blue night, thin glowing orange rim light on figures, "
         "uncluttered backgrounds. Not photorealistic.")
CAST = {
    "baba": dict(
        look="the same old devotee: about 75, very thin, terracotta-brown skin, bald on top with short white hair at the sides, large angular ears, long angular nose, big gentle "
             "brown eyes, thick white eyebrows sloping up in the middle, big white moustache, full pointed white beard reaching his chest, three white ash stripes on forehead and "
             "upper arms, one string of brown rudraksha beads, cream-white dhoti to the ankles, cream-white shawl over the left shoulder, barefoot",
        emotion="tears running into the beard", voice="old, thin, breathless, loving voice", draft_voice=dict(voice="hm_psi", speed=.86, pitch=.95)),
    "shiva": dict(
        look="the same Lord Shiva: tall, broad-shouldered, periwinkle violet-blue skin, long narrow angular face, clean-shaven, amber-brown eyes, three white ash stripes with a "
             "closed third eye, long black wavy hair with a tall coiled topknot, ivory crescent moon in the hair, two long strings of brown rudraksha beads, orange tiger-skin "
             "wrap, no weapons",
        emotion="tender, eyes wet, faint smile", voice="deep, very soft, unhurried voice", draft_voice=dict(voice="hm_omega", speed=.78, pitch=.86)),
    "narrator": dict(look="", voice="warm, close, quiet storyteller", draft_voice=dict(voice="hf_alpha", speed=.92, pitch=1.0)),
}


def _groups(items: list, n: int) -> list[list]:
    return [items[i:i + n] for i in range(0, len(items), n)]


def cast_picture(story: dict) -> dict:
    """One picture with everyone who is seen: face and full body side by side, in one shared style."""
    who = [(k, c) for k, c in story["cast"].items() if c.get("look")]
    return dict(save="cast.png", aspectRatio="LANDSCAPE_16_9", references=[], prompt=(
        f"{story['style']}\nCharacter reference sheet on a plain dark teal background. For each character: a large face close-up, and next to it the full body from the front in a "
        "neutral pose. Characters from left to right: " + "; ".join(c["look"] for _, c in who) + f". All in exactly the same style and light. {CLEAN}"))


def scene_pictures(story: dict) -> list[dict]:
    """The wide pictures to ask for, three scenes each. `references` names earlier pictures that keep people and places the same."""
    out, where = [], {}
    for shots in _groups(story["shots"], PER_SHEET):
        ids = [s["id"] for s in shots]
        people = list(dict.fromkeys(c for s in shots for c in s.get("cast", [])))
        names = ["LEFT", "MIDDLE", "RIGHT"][:len(shots)] if len(shots) > 1 else ["THE"]
        props = "; ".join(f"{k}: {v}" for k, v in story.get("props", {}).items())
        places = list(dict.fromkeys(s["place"] for s in shots))
        prompt = [f"{len(shots)} separate vertical film stills from the same animated film as the reference images, side by side in one wide image, each a complete full-height 9:16 "
                  "picture, divided by thin plain black vertical gaps. Use exactly the same characters, clothes, places and objects as the reference images, in exactly the same style.",
                  story["style"]]
        prompt += [f"Character, {c}: {story['cast'][c]['look']}." for c in people if story["cast"][c].get("look")]
        prompt += [f"Object that never changes, {props}."] if props else []
        prompt += [f"{n} STILL: {s['frame']}, in {story['places'][s['place']]}: {s['action']}" for n, s in zip(names, shots)]
        out.append(dict(save=f"sheet-{ids[0]}.png", shots=ids, aspectRatio="LANDSCAPE_16_9", prompt="\n".join([*prompt, LIGHT, CLEAN]),
                        references=list(dict.fromkeys(["cast.png", *(where[p] for p in places if p in where)]))))
        for p in places:
            where.setdefault(p, f"sheet-{ids[0]}.png")
    return out


def panels(im: np.ndarray, n: int = PER_SHEET) -> list[np.ndarray]:
    """Cut a wide picture at its black gaps and trim each part to 9:16."""
    h, w = im.shape[:2]
    dark = im.max(2).astype(float).mean(0)
    edges = [(0, 0)]
    for k in range(1, n):
        lo, hi = int(w * (k / n - .05)), int(w * (k / n + .05))
        col = dark[lo:hi]
        black = np.nonzero(col <= max(12, col.min() + 4))[0]
        runs = np.split(black, np.nonzero(np.diff(black) > 1)[0] + 1)
        run = max(runs, key=len)
        if len(run) < w * .002 or col.min() > 30:
            raise ValueError(f"No black gap between scene {k} and {k + 1}: cut this picture by hand")
        edges.append((lo + int(run[0]), lo + int(run[-1]) + 1))
    edges.append((w, w))
    out = []
    for (_, a), (b, _) in zip(edges, edges[1:]):
        m = round((b - a) * .012)
        p = im[round(h * .006):h - round(h * .006), a + m:b - m]
        want = p.shape[0] * 9 / 16
        if p.shape[1] >= want:
            x = int((p.shape[1] - want) / 2)
            p = p[:, x:x + int(want)]
        else:
            y = int((p.shape[0] - p.shape[1] * 16 / 9) / 2)
            p = p[y:p.shape[0] - y]
        out.append(p)
    return out


def split(slug: str, sheet: Path, ids: list[str]) -> list[Path]:
    """Save the scenes of one wide picture as scenes/<shot>.png."""
    d = paths.project(slug) / "scenes"
    d.mkdir(parents=True, exist_ok=True)
    out = []
    for i, p in zip(ids, panels(cv2.imread(str(sheet)), len(ids))):
        out.append(d / f"{i}.png")
        cv2.imwrite(str(out[-1]), cv2.resize(p, (assemble.W, assemble.H), interpolation=cv2.INTER_LANCZOS4))
    return out


def clip_specs(story: dict, assets: dict[str, str]) -> list[dict]:
    """Canva `create-video` requests: up to five scenes per 15-second clip, each tied to its own picture.

    `assets` maps "cast" and every shot id to a Canva asset id. Scenes run longer than the film needs, so the best part of each can be used.
    """
    cut = lambda t, n: t if len(t) <= n else t[:n - 1].rsplit(" ", 1)[0]
    out = []
    for shots in _groups(story["shots"], PER_CLIP):
        slot = CLIP_SECONDS * 1000 // len(shots)
        refs = [dict(id="cast", role="presenter", subject_kind="fictional", source=dict(kind="canva_asset", asset_id=assets["cast"]),
                     description="Design sheet of every character. For identity only; the sheet itself never appears in the film.",
                     preserve_details=[cut(c["look"], 180) for c in story["cast"].values() if c.get("look")][:12])]
        refs += [dict(id=f"scene{s['id']}", role="scene", subject_kind="fictional", source=dict(kind="canva_asset", asset_id=assets[s["id"]]),
                      description=cut(f"The exact opening picture of shot {s['id']}: {s['action']}", 500),
                      preserve_details=["composition, faces, clothes, objects and light stay as in this picture"]) for s in shots]
        out.append(dict(shots=[s["id"] for s in shots], spec=dict(
            schema_version=1, blueprint=dict(id="generic", selection_reason="A wordless story told in hard cuts, each scene starting from its own finished picture."),
            brief=dict(objective=cut(f"Bring {len(shots)} finished story pictures to life. {story['logline']}", 600), audience="Hindi-speaking viewers of devotional stories on a phone",
                       placement="YouTube Shorts and Instagram Reels, vertical; voice and music are added later", subject="Fictional animated characters from the supplied pictures",
                       verified_claims=[], call_to_action="none"),
            output=dict(engine="h3max", aspect_ratio="9:16", duration_seconds=CLIP_SECONDS, resolution="768p"),
            visual_direction=dict(concept=cut(story["logline"], 1200), setting=cut(" ".join(story["places"][p] + "." for p in dict.fromkeys(s["place"] for s in shots)), 600),
                                  look=cut(story["style"], 600), continuity=cut("Every shot starts as its own scene picture and only adds gentle movement. Faces, clothes, beads, ash "
                                                                              "stripes and light never change. " + "; ".join(f"{k}: {v}" for k, v in story.get("props", {}).items()), 600)),
            storyboard=[dict(id=f"s{s['id']}", start_ms=i * slot, end_ms=(i + 1) * slot, intention=cut(s["beat"], 200), framing=cut(f"{s['frame']}, as in the scene picture", 350),
                             action=cut(s["action"], 600), camera_movement=cut("locked-off" if s["camera"] == "locked" else s["camera"], 250),
                             lighting="As in the scene picture: orange lamps, deep teal-blue night", reference_ids=[f"scene{s['id']}", "cast"], dialogue="", transition="cut")
                        for i, s in enumerate(shots)],
            reference_images=refs, audio=dict(mode="none", music="none", ambience="none"),
            constraints=["No text, captions, logos or watermark", "No extra characters", "Hands have five fingers", "Hard cuts only; never show the design sheet", "Nobody speaks; mouths stay relaxed"],
            assumptions=[])))
    return out


def scenes_in(clip: Path, want: int) -> list[dict]:
    """Where each of a clip's known number of scenes starts. Two night scenes can look alike, so this takes the
    strongest changes at least a second apart instead of judging each cut alone."""
    cap = cv2.VideoCapture(str(clip))
    fps, prev, jump = cap.get(cv2.CAP_PROP_FPS) or 24, None, [0.0]
    while (f := cap.read()[1]) is not None:
        g = cv2.resize(f, (96, 170), interpolation=cv2.INTER_AREA).astype(np.int16)
        if prev is not None:
            jump.append(float(np.abs(g - prev).mean()))
        prev = g
    jump, cuts = np.array(jump), []
    for i in np.argsort(-jump):
        if len(cuts) == want - 1 or jump[i] < max(8, 4 * np.median(jump)):
            break
        if fps <= i <= len(jump) - fps and all(abs(i - c) >= fps for c in cuts):
            cuts.append(int(i))
    edges = [0, *sorted(cuts), len(jump)]
    return [dict(start=a / fps, length=(b - a) / fps) for a, b in zip(edges, edges[1:])]


def slow_frames(path: Path, begin: float, end: float, total: float):
    """A short good stretch played slowly, with the in-between pictures worked out from how things move."""
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS)
    first, last = round(begin * fps), round(end * fps)
    if last - first < 2:
        raise ValueError(f"The stretch {begin:g}-{end:g}s is too short to slow down")
    frames = [f for k in range(last) if (f := cap.read()[1]) is not None and k >= first]
    grey = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY) for f in frames]
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    y, x = np.mgrid[:grey[0].shape[0], :grey[0].shape[1]].astype(np.float32)
    n, at, flow = round(total * assemble.FPS), -1, None
    for k in range(n):
        pos = k / max(1, n - 1) * (len(frames) - 1)
        i = min(int(pos), len(frames) - 2)
        t = pos - i
        if i != at:
            at, flow = i, (dis.calc(grey[i], grey[i + 1], None), dis.calc(grey[i + 1], grey[i], None))
        a = cv2.remap(frames[i], x - t * flow[0][..., 0], y - t * flow[0][..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        b = cv2.remap(frames[i + 1], x - (1 - t) * flow[1][..., 0], y - (1 - t) * flow[1][..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        yield assemble.fit(cv2.addWeighted(a, 1 - t, b, t, 0))


def film_frames(story: dict, clips: list[Path], start: dict[str, float | tuple[float, float]] | None = None):
    """Each scene's best part, at story length. `start` can name where to begin inside a scene (seconds after its cut),
    or a (begin, end) stretch to play in slow motion when only that part is usable."""
    start = start or {}
    for clip, shots in zip(clips, _groups(story["shots"], PER_CLIP), strict=True):
        found = scenes_in(clip, len(shots))
        if len(found) != len(shots):
            at = ", ".join(f"{x['start']:.1f}s" for x in found)
            raise ValueError(f"{Path(clip).name}: expected {len(shots)} scenes but found {len(found)} (at {at})")
        for s, f in zip(shots, found):
            if isinstance(start.get(s["id"]), tuple):
                a, b = start[s["id"]]
                yield from slow_frames(clip, f["start"] + a, f["start"] + min(b, f["length"]), s["dur"])
                continue
            spare = f["length"] - s["dur"]
            if spare < -.05:
                raise ValueError(f"Scene {s['id']} is {f['length']:.1f}s in the clip; the story needs {s['dur']:g}s")
            yield from assemble.clip_frames(clip, s["dur"], f["start"] + min(max(0, spare), start.get(s["id"], min(.3, max(0, spare) / 2))))


def still_frames(story: dict, slug: str):
    """A free preview from the scene pictures alone: each one with a slow camera move."""
    d, W, H = paths.project(slug) / "scenes", assemble.W, assemble.H
    for k, s in enumerate(story["shots"]):
        im = cv2.imread(str(d / f"{s['id']}.png"))
        if im is None:
            raise FileNotFoundError(f"scenes/{s['id']}.png is missing")
        n, cam = round(s["dur"] * assemble.FPS), s["camera"]
        for i in range(n):
            t = i / max(1, n - 1)
            z = 1.14 - .12 * t if "pull" in cam else 1.02 + .12 * t if "push" in cam else 1.03 + .05 * t
            dy = (t - .5) * .10 if "up" in cam else 0              # the picture slides down, so the view travels up
            dx = 0 if "push" in cam or "pull" in cam or "up" in cam else (t - .5) * .018 * (-1) ** k
            z = max(z, 1 + 2 * max(abs(dx), abs(dy)) + .005)
            m = np.float32([[z, 0, W / 2 * (1 - z) - dx * W], [0, z, H / 2 * (1 - z) + dy * H]])
            yield cv2.warpAffine(im, m, (W, H), flags=cv2.INTER_LINEAR)
