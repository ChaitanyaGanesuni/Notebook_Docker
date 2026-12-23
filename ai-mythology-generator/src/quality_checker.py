"""Checks the finished video and records what it was really made from."""

import json
import logging
import re
from datetime import UTC, datetime
from pathlib import Path

import cv2
import numpy as np
from pydantic import BaseModel

from src.assets import AssetStore
from src.config import Settings
from src.errors import MediaError
from src.ffmpeg_utils import decode_errors, probe, read_audio
from src.models import Asset, AssetKind, Job, ScenePlan, Timeline

logger = logging.getLogger(__name__)

BLACK_LEVEL = 14  # mean brightness (0-255) below which a frame counts as black
SCENE_MATCH = 0.55  # minimum correlation between a finished frame and the clip it should show


class Check(BaseModel):
    name: str
    passed: bool
    detail: str


class QualityReport(BaseModel):
    job_id: str
    created_at: str
    passed: bool
    video: str
    checks: list[Check]
    media: dict
    provenance: dict

    @property
    def failures(self) -> list[Check]:
        return [c for c in self.checks if not c.passed]


def _grab(path: Path, frame_numbers: list[int]) -> dict[int, np.ndarray]:
    """Read selected frames in one forward pass (seeking in H.264 is not frame-exact)."""
    wanted, frames = set(frame_numbers), {}
    capture = cv2.VideoCapture(str(path))
    try:
        index = 0
        while wanted and capture.grab():
            if index in wanted:
                ok, frame = capture.retrieve()
                if ok:
                    frames[index] = frame
                wanted.discard(index)
            index += 1
    finally:
        capture.release()
    return frames


def _signature(frame: np.ndarray) -> np.ndarray:
    """The middle band of a frame, which titles and subtitles never cover, reduced to a small patch."""
    height = frame.shape[0]
    band = cv2.cvtColor(frame[int(height * 0.36):int(height * 0.64)], cv2.COLOR_BGR2GRAY)
    patch = cv2.resize(band, (36, 18), interpolation=cv2.INTER_AREA).astype(np.float32)
    return (patch - patch.mean()) / (patch.std() + 1e-6)


class QualityChecker:
    def __init__(self, settings: Settings, store: AssetStore):
        self.settings = settings
        self.store = store

    def check(self, job: Job, plan: ScenePlan, timeline: Timeline) -> tuple[QualityReport, Asset]:
        checks: list[Check] = []

        def record(name: str, passed: bool, detail: str) -> bool:
            checks.append(Check(name=name, passed=bool(passed), detail=detail))
            return bool(passed)

        video = self.store.get(job.job_id, AssetKind.VIDEO)
        path = self.store.absolute(video) if video else None
        media: dict = {}
        if record("file_exists", path is not None, path.name if path else "The video file is missing") and \
                record("file_not_empty", path.stat().st_size > 10_000, f"{path.stat().st_size / 1e6:.1f} MB"):
            self._check_streams(path, job, timeline, record, media)
            self._check_picture(path, job, timeline, record)
        self._check_scenes(job, plan, timeline, record)
        self._check_subtitles(job, timeline, record)

        report = QualityReport(
            job_id=job.job_id, created_at=datetime.now(UTC).isoformat(), passed=all(c.passed for c in checks),
            video=video.path if video else "", checks=checks, media=media, provenance=self.provenance(job))
        payload = json.dumps(report.model_dump(), ensure_ascii=False, indent=2)
        self.settings.reports_dir.mkdir(parents=True, exist_ok=True)
        (self.settings.reports_dir / "video_quality_report.json").write_text(payload, encoding="utf-8")  # latest run
        target = self.settings.reports_dir / f"{job.job_id}.json"
        target.write_text(payload, encoding="utf-8")
        return report, self.store.register(job.job_id, AssetKind.REPORT, target, "", "quality", meta={"passed": report.passed})

    def _check_streams(self, path: Path, job: Job, timeline: Timeline, record, media: dict) -> None:
        profile = self.settings.video.profiles[job.config.render_profile]
        try:
            info = probe(path)
        except MediaError as exc:
            record("playable", False, str(exc))
            return
        media.update(info.model_dump())
        errors = decode_errors(path)
        record("playable", not errors, errors[:300] or "Every frame decodes")
        record("dimensions", (info.width, info.height) == (profile.width, profile.height), f"{info.width}x{info.height}")
        ratio = (info.width or 0) / (info.height or 1)
        record("aspect_ratio", abs(ratio - 9 / 16) < 0.005, f"{ratio:.4f} (9:16 is 0.5625)")
        record("frame_rate", abs((info.fps or 0) - timeline.fps) < 0.01, f"{info.fps} FPS")
        wanted = job.config.duration_seconds
        record("duration", wanted - 0.25 <= info.duration <= wanted + 0.001, f"{info.duration:.3f} s of {wanted} s requested")
        record("video_codec", info.video_codec == "h264" and info.pixel_format == "yuv420p",
               f"{info.video_codec} {info.pixel_format}")
        if not record("audio_stream", info.audio_codec == "aac", info.audio_codec or "No audio stream"):
            return
        samples = read_audio(path, 48000, 2)
        level = 20 * np.log10(np.sqrt(np.mean(samples**2)) + 1e-9)
        peak = 20 * np.log10(np.abs(samples).max() + 1e-9)
        media.update(audio_rms_db=round(float(level), 1), audio_peak_db=round(float(peak), 1))
        record("audio_not_silent", level > -45, f"average {level:.1f} dBFS")
        record("audio_not_clipping", peak < -0.1, f"peak {peak:.1f} dBFS")

    def _check_picture(self, path: Path, job: Job, timeline: Timeline, record) -> None:
        middles = {c.shot_id: c.start_frame + c.frames // 2 for c in timeline.cuts}
        samples = sorted({*range(0, timeline.total_frames, max(1, timeline.fps // 4)), timeline.total_frames - 1, *middles.values()})
        frames = _grab(path, samples)
        missing = len(samples) - len(frames)
        dark = [i for i, f in frames.items() if f.mean() < BLACK_LEVEL]
        record("no_black_frames", not dark and not missing,
               f"{len(frames)} frames sampled" + (f", {missing} unreadable" if missing else "")
               + (f", black at {', '.join(f'{i / timeline.fps:.1f} s' for i in dark[:5])}" if dark else ""))
        wrong = []
        for cut in timeline.cuts:
            clip = self.store.get(job.job_id, AssetKind.CLIP, cut.shot_id)
            shown = frames.get(middles[cut.shot_id])
            source = _grab(self.store.absolute(clip), [cut.frames // 2]).get(cut.frames // 2) if clip else None
            if shown is None or source is None:
                wrong.append(cut.shot_id)
                continue
            match = float(np.mean(_signature(shown) * _signature(source)))
            if match < SCENE_MATCH:
                wrong.append(f"{cut.shot_id} (match {match:.2f})")
        record("all_scenes_present", not wrong,
               f"All {len(timeline.cuts)} shots appear at their time" if not wrong else "Problem: " + ", ".join(wrong))

    def _check_scenes(self, job: Job, plan: ScenePlan, timeline: Timeline, record) -> None:
        planned = [s.scene_id for s in plan.shots]
        record("timeline_complete", planned == [c.shot_id for c in timeline.cuts], f"{len(plan.scenes)} scenes, {len(planned)} shots")
        damaged = []
        for shot_id in planned:
            clip = self.store.get(job.job_id, AssetKind.CLIP, shot_id)
            if clip is None or decode_errors(self.store.absolute(clip)):
                damaged.append(shot_id)
        record("clips_intact", not damaged, "All clips decode" if not damaged else "Damaged: " + ", ".join(damaged))

    def _check_subtitles(self, job: Job, timeline: Timeline, record) -> None:
        asset = self.store.get(job.job_id, AssetKind.SUBTITLES_SRT)
        if not record("subtitles_exist", asset is not None, asset.path if asset else "The SRT file is missing"):
            return
        text = self.store.absolute(asset).read_text(encoding="utf-8")
        times = [int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000
                 for h, m, s, ms in re.findall(r"(\d+):(\d+):(\d+),(\d+)", text)]
        ordered = bool(times) and all(a <= b + 0.002 for a, b in zip(times, times[1:], strict=False))
        record("subtitles_timed", ordered and times[-1] <= timeline.duration + 0.01, f"{len(times) // 2} subtitles")

    def provenance(self, job: Job) -> dict:
        """What was actually used, so mock output is never mistaken for AI output."""
        def used(kind: AssetKind) -> dict:
            assets = self.store.db.list_assets(job.job_id, kind)
            return {"by_scene": {a.scene_id: a.provider for a in assets}, "placeholder": any(a.is_placeholder for a in assets),
                    "providers": sorted({a.provider for a in assets})}

        images, clips, voices = used(AssetKind.IMAGE), used(AssetKind.CLIP), used(AssetKind.VOICE)
        mix = self.store.db.get_asset(job.job_id, AssetKind.MIX)
        notes = []
        if "mock" in images["providers"]:
            some = "Some images" if len(images["providers"]) > 1 else "Images"
            notes.append(f"{some} are drawn placeholders, not AI-generated.")
        if "blender" in {*images["providers"], *clips["providers"]}:
            notes.append("Pictures are 3D scenes rendered by Blender, not made by an AI image model.")
        if voices["placeholder"]:
            notes.append("Narration is a placeholder guide tone, not speech.")
        return {
            "story": job.story.provider if job.story else "", "images": images, "animation": clips, "narration": voices,
            "audio_tracks": mix.meta.get("tracks", []) if mix else [],
            "3d_images": sum(p == "blender" for p in images["by_scene"].values()),
            "3d_clips": sum(p == "blender" for p in clips["by_scene"].values()),
            "ai_generated_images": sum(p == "comfyui" for p in images["by_scene"].values()),
            "ai_generated_clips": sum(p == "wan" for p in clips["by_scene"].values()), "notes": notes,
        }
