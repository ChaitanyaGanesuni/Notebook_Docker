"""Decides exactly which frame each scene and each shot starts on.

Scenes follow the narration; the shots inside a scene are quick cuts. A crossfade, when enabled, lies over the extra
footage at the end of the outgoing shot, so lengths always add up to the requested duration and never exceed it.
"""

import math

from src.config import NarrationSettings, VideoSettings
from src.errors import NarrationTooLongError
from src.models import Cut, NarrationSegment, Scene, ScenePlan, Timeline, TimelineEntry

ENDING_HOLD_SECONDS = 0.6
MIN_SHOT_SECONDS = 1.0
SNAP_SECONDS = 0.5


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


def shot_lengths(frames: int, shots: int, fps: int, sentence_starts: tuple[float, ...] = ()) -> list[int]:
    """Divide a scene between its shots, giving the main shot a little longer and cutting where a sentence starts."""
    weights = [1.25] + [1.0] * (shots - 1)
    marks = [0]
    for index in range(1, shots):
        ideal = frames * sum(weights[:index]) / sum(weights)
        near = min((s * fps for s in sentence_starts if abs(s * fps - ideal) <= SNAP_SECONDS * fps), key=lambda s: abs(s - ideal),
                   default=ideal)
        marks.append(round(near))
    marks.append(frames)
    lengths = [b - a for a, b in zip(marks, marks[1:], strict=False)]
    if min(lengths) < MIN_SHOT_SECONDS * fps and sentence_starts:
        return shot_lengths(frames, shots, fps)
    return lengths


def clip_frames(plan: ScenePlan, video: VideoSettings) -> list[int]:
    """Footage to render for every shot: its slot, a crossfade, and a handle so the cut can still move."""
    extra = crossfade_frames(video) + round(video.handle_seconds * video.fps)
    return [length + extra for scene, frames in zip(plan.scenes, planned_frames(plan, video.fps), strict=True)
            for length in shot_lengths(frames, len(scene.shots), video.fps)]


def _cuts(scene: Scene, entry: TimelineEntry, fps: int, fade: bool) -> list[Cut]:
    offset = entry.narration_start - entry.start_frame / fps
    starts = tuple(segment.start + offset for segment in entry.segments[1:])
    cuts, start = [], entry.start_frame
    for shot, length in zip(scene.shots, shot_lengths(entry.frames, len(scene.shots), fps, starts), strict=True):
        cuts.append(Cut(shot_id=shot.scene_id, start_frame=start, frames=length))
        start += length
    cuts[-1].fade_out = fade
    return cuts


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

    fade = crossfade_frames(video)
    entries, cuts, start = [], [], 0
    for scene, count in zip(plan.scenes, frames, strict=True):
        seconds, segments = speech[scene.scene_id]
        entries.append(TimelineEntry(scene_id=scene.scene_id, start_frame=start, frames=count,
                                     narration_start=start / fps + narration.lead_seconds,
                                     narration_duration=seconds, segments=segments))
        cuts += _cuts(scene, entries[-1], fps, bool(fade) and scene is not plan.scenes[-1])
        start += count
    return Timeline(fps=fps, total_frames=total, crossfade_frames=fade, entries=entries, cuts=cuts)
