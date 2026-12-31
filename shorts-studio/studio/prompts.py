"""Turn a story into exact generation requests for the Kling connector.

Python cannot reach Kling itself: Claude reads each planned request, sends it with the matching
connector tool, and records the result. Keeping the request here makes every paid call reviewable
beforehand and repeatable afterwards.
"""
from __future__ import annotations

from . import story as st

VIDEO, IMAGE = "kling-video-v4_5_preview", "kling-image-v4_0"
SHEET_SKILL = "kling-45-preview-multi-image-ref-video-m-kling"
# Third-party figures and they disagree, so these are deliberately on the high side. Real charges replace them once recorded.
CREDITS = {"image": 12, "480p": 10, "1080p": 35}
SHEET = ("REFERENCE SHEET. The first frame is not part of the film: it is a reference sheet. The sheet is silent and is not shown: the film begins on the "
         "very next frame with a hard cut to shot 1, full frame, and never shows the sheet or its panels again. The panels are design reference only. "
         "All timings count from the cut.")
CLEAN = "No text, no captions, no logos, no watermark."


def _args(**kw) -> list[dict]:
    return [dict(name=k, value=str(v)) for k, v in kw.items()]


def character_sheet(story: dict, name: str) -> dict:
    c = story["cast"][name]
    prompt = (f"{story['style']}\nCharacter design sheet on a plain warm grey background, one character only: {c['look']}. "
              f"Left half: full body, front view, neutral pose. Right half, stacked: large face close-up with a calm expression; the same face {c.get('emotion', 'close to tears')}. "
              f"Identical face, hair, clothes and proportions in every view. {CLEAN}")
    return dict(tool="text_to_image", model=IMAGE, inputs=[], arguments=_args(prompt=prompt, aspect_ratio="1:1", img_resolution="2k", imageCount=1))


def place_plate(story: dict, name: str) -> dict:
    return dict(tool="text_to_image", model=IMAGE, inputs=[], arguments=_args(
        prompt=f"{story['style']}\nEmpty environment, no people: {story['places'][name]}. Vertical composition with the subject in the middle third. {CLEAN}",
        aspect_ratio="9:16", img_resolution="2k", imageCount=1))


def film_prompt(story: dict, panels: list[tuple[str, str]]) -> str:
    """Director's script for one continuous multi-shot pass with native sound."""
    where = "; ".join(f"{pos} is {what}" for what, pos in panels)
    out = [SHEET, f"Panel map: {where}.", f"Look: {story['style']}", f"Vertical 9:16 film, {st.duration(story):g} seconds, {len(story['shots'])} shots joined by hard cuts."]
    if story.get("props"):
        out.append("Props that must stay identical: " + "; ".join(f"{k}: {v}" for k, v in story["props"].items()) + ".")
    for i, s in enumerate(st.timeline(story), 1):
        line = ""
        if ln := s.get("line"):
            who = story["cast"][ln["who"]]
            how = "off screen" if ln.get("offscreen") else "on screen, lips in sync"
            line = f" {ln['who']} speaks Hindi, {how}, {who.get('voice', 'softly')}: \"{ln['text']}\"."
        sfx = f" Sound: {', '.join(s['sfx'])}." if s.get("sfx") else ""
        out.append(f"Shot {i} ({s['start']:.1f}-{s['end']:.1f}s), {s['frame']}, camera {s['camera']}, {story['places'][s['place']].split('.')[0]}: {s['action']}{line}{sfx}")
    out.append(f"Sound overall: natural effects and Hindi speech only, no music and no singing. {CLEAN} No extra characters. Hands have five fingers.")
    return "\n".join(out)


def plan(story: dict) -> list[dict]:
    """Every paid job for one Short, in order, with a cautious credit estimate."""
    dur = max(3, min(45, round(st.duration(story))))
    jobs = [dict(shot=f"cast:{c}", kind="image", request=character_sheet(story, c), credits=CREDITS["image"]) for c, v in story["cast"].items() if v.get("look")]
    seen = {p: sum(s["dur"] for s in story["shots"] if s["place"] == p) for p in story["places"]}
    used = sorted((p for p in seen if seen[p]), key=lambda p: -seen[p])        # design the places that fill most of the film
    jobs += [dict(shot=f"place:{p}", kind="image", request=place_plate(story, p), credits=CREDITS["image"]) for p in used[:3]]
    panels = [(f"the design of {j['shot'].split(':')[1]}" if j["shot"].startswith("cast") else f"the {j['shot'].split(':')[1]} location", f"panel {i + 1} in reading order")
              for i, j in enumerate(jobs)]
    jobs.append(dict(shot="film", kind="draft", credits=CREDITS["480p"] * dur, request=dict(
        tool="image_to_video", model=VIDEO, workflowSource=SHEET_SKILL, inputs=[dict(name="first_image", inputType="URL", url="{{sheet_url}}")],
        arguments=_args(prompt=film_prompt(story, panels), duration=dur, resolution="480p", aspect_ratio="9:16", imageCount=1))))
    jobs.append(dict(shot="film", kind="final", credits=CREDITS["1080p"] * dur,
                     request=dict(tool="draft_to_final_video", model=VIDEO, inputs=[], arguments=_args(source_work="{{draft_work_ref}}"))))
    return jobs
