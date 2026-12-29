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
                 config: JobConfig, hits: dict[str, float] | None = None) -> tuple[Asset, bool]:
        """Return (video, whether it was rendered now). `hits` are the shots that begin with a blow, and how hard it is (0..1)."""
        video = self.settings.video
        profile = video.profiles[config.render_profile]
        grade = self.style.visual_styles[config.visual_style]["grade"]
        key = fingerprint(timeline.model_dump(), [(c.fingerprint, c.size) for c in clips], (mix.fingerprint, mix.size),
                          (subtitles.fingerprint, subtitles.size), profile.model_dump(), video.crf, video.preset, grade, hits or {})
        reusable = self.store.reusable(job_id, AssetKind.VIDEO, "", key)
        if reusable:
            return reusable, False
        path = self.store.directory("final", job_id) / f"{job_id}_{config.render_profile}.mp4"
        partial = path.with_suffix(".part.mp4")
        inputs = [arg for clip in clips for arg in ("-i", self.store.absolute(clip))]
        graph = self.filter_graph(timeline, grade, self.store.absolute(subtitles), (profile.width, profile.height), hits)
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

    @staticmethod
    def _hit(strength: float, width: int, height: int) -> str:
        """The camera shakes and the picture flashes for a moment, as if the blow had reached the viewer."""
        zoom = 1 + 0.04 * strength
        return (f",scale={2 * round(width * zoom / 2)}:{2 * round(height * zoom / 2)}:flags=bicubic,crop={width}:{height}:"
                f"x='(iw-ow)/2*(1+exp(-n/7)*sin(n*2.3))':y='(ih-oh)/2*(1+exp(-n/7)*cos(n*2.9))',"
                f"eq=brightness='{0.30 * strength:.3f}*exp(-n/1.8)':eval=frame")

    def filter_graph(self, timeline: Timeline, grade: str, subtitles: Path, size: tuple[int, int], hits: dict[str, float] | None = None) -> str:
        hits = hits or {}
        parts = [f"[{i}:v]trim=end_frame={timeline.footage(cut)},setpts=PTS-STARTPTS,settb=1/{timeline.fps}"
                 f"{self._hit(hits[cut.shot_id], *size) if cut.shot_id in hits else ''},setsar=1,format=yuv420p[v{i}]"
                 for i, cut in enumerate(timeline.cuts)]
        # Hard cuts are joined in one go; crossfades then overlap the resulting runs.
        runs: list[tuple[int, list[int]]] = [(0, [])]
        for i, cut in enumerate(timeline.cuts):
            runs[-1][1].append(i)
            if cut.fade_out:
                runs.append((timeline.cuts[i + 1].start_frame, []))
        for r, (_, members) in enumerate(runs):
            inputs = "".join(f"[v{i}]" for i in members)
            parts.append(f"{inputs}concat=n={len(members)}:v=1:a=0,settb=1/{timeline.fps}[r{r}]")
        joined = "r0"
        for r, (start, _) in enumerate(runs[1:], 1):
            parts.append(f"[{joined}][r{r}]xfade=transition=fade:duration={timeline.crossfade_frames / timeline.fps:.6f}:"
                         f"offset={start / timeline.fps:.6f}[x{r}]")
            joined = f"x{r}"
        fonts = filter_path(self.settings.font_path.parent)
        parts.append(f"[{joined}]{grade},ass=filename={filter_path(subtitles)}:fontsdir={fonts},format=yuv420p[out]")
        return ";".join(parts)
