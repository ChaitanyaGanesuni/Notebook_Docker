"""Decides exactly which frame each scene starts on.

Scenes overlap by one crossfade: scene n+1 fades in over the extra footage at the end of scene n, so the scene
lengths always add up to the requested duration and never exceed it.
"""

import math

from src.config import NarrationSettings, VideoSettings
from src.errors import NarrationTooLongError
from src.models import NarrationSegment, ScenePlan, Timeline, TimelineEntry

ENDING_HOLD_SECONDS = 0.6


def crossfade_frames(video: VideoSettings) -> int:
    return round(video.crossfade_seconds * video.fps)


def planned_frames(plan: ScenePlan, fps: int) -> list[int]:
    """Scene lengths in whole frames that sum to the whole video."""
    edges = [0.0]
    for scene in plan.scenes:
        edges.append(edges[-1] + scene.duration)
    marks = [round(edge * fps) for edge in edges]
    marks[-1] = round(plan.total_duration * fps)
    return [b - a for a, b in zip(marks, marks[1:], strict=False)]


def clip_frames(planned: int, video: VideoSettings) -> int:
    """Footage to render for a scene: its slot, the crossfade, and a handle so the cut can still move."""
    return planned + crossfade_frames(video) + round(video.handle_seconds * video.fps)


def build_timeline(plan: ScenePlan, speech: dict[str, tuple[float, list[NarrationSegment]]], video: VideoSettings,
                   narration: NarrationSettings) -> Timeline:
    """Fit scene lengths to the real narration, moving time from scenes that have spare to those that need it."""
    fps = video.fps
    planned = planned_frames(plan, fps)
    pads = narration.lead_seconds + narration.tail_seconds
    needs = [math.ceil((speech[s.scene_id][0] + pads) * fps) for s in plan.scenes]
    needs[-1] += round(ENDING_HOLD_SECONDS * fps)
    total = sum(planned)
    if sum(needs) > total:
        raise NarrationTooLongError(
            f"The narration needs {sum(needs) / fps:.1f} s but the video is {total / fps:.0f} s long.")
    deficit = sum(max(0, need - have) for need, have in zip(needs, planned, strict=True))
    surplus = sum(max(0, have - need) for need, have in zip(needs, planned, strict=True))
    frames = [need if have <= need else have - math.ceil((have - need) * deficit / surplus)
              for need, have in zip(needs, planned, strict=True)]
    frames[-1] += total - sum(frames)  # rounding leftovers

    entries, start = [], 0
    for scene, count in zip(plan.scenes, frames, strict=True):
        seconds, segments = speech[scene.scene_id]
        entries.append(TimelineEntry(scene_id=scene.scene_id, start_frame=start, frames=count,
                                     narration_start=start / fps + narration.lead_seconds,
                                     narration_duration=seconds, segments=segments))
        start += count
    return Timeline(fps=fps, total_frames=total, crossfade_frames=crossfade_frames(video), entries=entries)
