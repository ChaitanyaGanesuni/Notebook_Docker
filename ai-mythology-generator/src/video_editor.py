"""Joins clips, soundtrack and subtitles into the finished MP4."""

import logging
from pathlib import Path

from src.assets import AssetStore, fingerprint
from src.config import Settings
from src.ffmpeg_utils import filter_path, run_ffmpeg
from src.models import Asset, AssetKind, JobConfig, Timeline
from src.style import StyleGuide

logger = logging.getLogger(__name__)


class VideoEditor:
    def __init__(self, settings: Settings, store: AssetStore, style: StyleGuide):
        self.settings = settings
        self.store = store
        self.style = style

    def assemble(self, job_id: str, timeline: Timeline, clips: list[Asset], mix: Asset, subtitles: Asset,
                 config: JobConfig) -> tuple[Asset, bool]:
        """Return (video, whether it was rendered now)."""
        video = self.settings.video
        profile = video.profiles[config.render_profile]
        grade = self.style.visual_styles[config.visual_style]["grade"]
        key = fingerprint(timeline.model_dump(), [(c.fingerprint, c.size) for c in clips], (mix.fingerprint, mix.size),
                          (subtitles.fingerprint, subtitles.size), profile.model_dump(), video.crf, video.preset, grade)
        reusable = self.store.reusable(job_id, AssetKind.VIDEO, "", key)
        if reusable:
            return reusable, False
        path = self.store.directory("final", job_id) / f"{job_id}_{config.render_profile}.mp4"
        partial = path.with_suffix(".part.mp4")
        inputs = [arg for clip in clips for arg in ("-i", self.store.absolute(clip))]
        graph = self.filter_graph(timeline, grade, self.store.absolute(subtitles))
        run_ffmpeg([
            *inputs, "-i", self.store.absolute(mix), "-filter_complex", graph, "-map", "[out]", "-map", f"{len(clips)}:a",
            "-frames:v", timeline.total_frames, "-r", timeline.fps,
            "-c:v", "libx264", "-profile:v", "high", "-crf", video.crf, "-preset", video.preset, "-pix_fmt", "yuv420p",
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
            "-c:a", "aac", "-b:a", video.audio_bitrate, "-ar", self.settings.audio.sample_rate, "-ac", 2,
            "-t", f"{timeline.duration:.6f}", "-movflags", "+faststart", partial])
        partial.replace(path)
        return self.store.register(job_id, AssetKind.VIDEO, path, key, "ffmpeg",
                                   is_placeholder=any(c.is_placeholder for c in clips),
                                   meta={"profile": config.render_profile, "duration": timeline.duration}), True

    def filter_graph(self, timeline: Timeline, grade: str, subtitles: Path) -> str:
        fade = timeline.crossfade_frames
        parts = []
        last = len(timeline.entries) - 1
        for i, entry in enumerate(timeline.entries):
            length = entry.frames + (fade if i < last else 0)
            parts.append(f"[{i}:v]trim=end_frame={length},setpts=PTS-STARTPTS,settb=1/{timeline.fps},format=yuv420p[v{i}]")
        joined = "v0"
        for i, entry in enumerate(timeline.entries[1:], 1):
            if fade:
                parts.append(f"[{joined}][v{i}]xfade=transition=fade:duration={fade / timeline.fps:.6f}:"
                             f"offset={entry.start_frame / timeline.fps:.6f}[x{i}]")
            else:
                parts.append(f"[{joined}][v{i}]concat=n=2:v=1:a=0[x{i}]")
            joined = f"x{i}"
        fonts = filter_path(self.settings.font_path.parent)
        parts.append(f"[{joined}]{grade},ass=filename={filter_path(subtitles)}:fontsdir={fonts},format=yuv420p[out]")
        return ";".join(parts)
