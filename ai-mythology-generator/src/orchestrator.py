"""Runs a job through every stage, saving after each step so it can stop and resume anywhere."""

import json
import logging
import shutil
import threading
import time
import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import TypeVar

from src.animation_engine import AnimationEngine
from src.assets import AssetStore
from src.character_engine import CharacterEngine
from src.config import Settings
from src.database import Database
from src.errors import (
    AppError,
    InputError,
    JobBusyError,
    JobCancelledError,
    MediaError,
    TransientError,
)
from src.image_engine import ImageEngine
from src.metadata_engine import MetadataEngine
from src.models import (
    STAGE_WEIGHTS,
    STAGES,
    Asset,
    AssetKind,
    Job,
    JobConfig,
    JobStatus,
    NarrationSegment,
    Scene,
    ScenePlan,
    Story,
)
from src.music_engine import MusicEngine
from src.quality_checker import QualityChecker
from src.scene_planner import ScenePlanner, save_plan
from src.story_engine import StoryEngine
from src.subtitle_engine import SubtitleEngine
from src.timeline import build_timeline
from src.video_editor import VideoEditor
from src.voice_engine import VoiceEngine, loudness

logger = logging.getLogger(__name__)
T = TypeVar("T")

# Changing one of these after the story exists would need a new story.
STORY_FIELDS = {"topic", "language", "duration_seconds", "scene_count", "category", "audience", "tone", "story_provider", "seed"}


ANIMATION_LABELS = {"ffmpeg": "FFmpeg", "blender": "3D animation", "wan": "Wan 2.1", "film": "Realistic motion"}
BATCH_SHARE = 0.95  # of a stage, when the provider makes all shots together


class Orchestrator:
    def __init__(self, settings: Settings, db: Database, store: AssetStore, stories: StoryEngine, planner: ScenePlanner,
                 characters: CharacterEngine, images: ImageEngine, animation: AnimationEngine, voice: VoiceEngine,
                 music: MusicEngine, subtitles: SubtitleEngine, editor: VideoEditor, quality: QualityChecker,
                 metadata: MetadataEngine):
        self.settings = settings
        self.db = db
        self.store = store
        self.stories = stories
        self.planner = planner
        self.characters = characters
        self.images = images
        self.animation = animation
        self.voice = voice
        self.music = music
        self.subtitles = subtitles
        self.editor = editor
        self.quality = quality
        self.metadata = metadata

    # --- job editing -----------------------------------------------------------------------------------

    def job(self, job_id: str) -> Job:
        job = self.db.get_job(job_id)
        if job is None:
            raise InputError(f"There is no job called '{job_id}'.")
        return job

    def is_running(self, job: Job) -> bool:
        return job.heartbeat is not None and time.time() - job.heartbeat < self.settings.jobs.stale_after_seconds

    def _editable(self, job_id: str) -> Job:
        job = self.job(job_id)
        if self.is_running(job):
            raise JobBusyError("This video is being produced right now. Stop it before making changes.")
        return job

    def _changed(self, job_id: str) -> Job:
        """After an edit the finished video, if any, is out of date. Say so until production runs again."""
        done = STAGE_WEIGHTS[JobStatus.STORY_GENERATION] + STAGE_WEIGHTS[JobStatus.SCENE_PLANNING]
        self.db.update_job(job_id, status=JobStatus.SCENE_PLANNING, progress=float(done), error=None, failed_stage=None,
                           message="Changed. Start production to update the video.")
        return self.job(job_id)

    def create_job(self, config: JobConfig) -> Job:
        if config.render_profile not in self.settings.video.profiles:
            raise InputError(f"Unknown render profile '{config.render_profile}'.")
        if config.visual_style not in self.planner.style.visual_styles:
            raise InputError(f"Unknown visual style '{config.visual_style}'.")
        job = Job(job_id=f"{datetime.now():%Y%m%d-%H%M%S}-{uuid.uuid4().hex[:4]}", config=config)
        self.db.create_job(job)
        self.db.add_event(job.job_id, JobStatus.PENDING, f"Created: {config.topic}")
        return job

    def generate_story(self, job_id: str, template_id: str | None = None, new_version: bool = False) -> Job:
        job = self._editable(job_id)
        config = job.config
        if new_version:
            config = config.model_copy(update={"seed": config.seed + 1})
        self.db.update_job(job_id, status=JobStatus.STORY_GENERATION, config=config, error=None, failed_stage=None)
        story = self.stories.generate(config, template_id)
        self._warn_about_missing_3d(story, config)
        self._store_story(job_id, story)
        self.db.add_event(job_id, JobStatus.STORY_GENERATION, f"Story ready: {story.title} ({story.provider})")
        return self.job(job_id)

    def _warn_about_missing_3d(self, story: Story, config: JobConfig) -> None:
        """Say before approval which characters would be drawings in a 3D video."""
        provider = self.images.provider(config)
        people = {c for beat in story.beats for c in (*beat.character_ids, *(c for i in beat.inserts for c in i.character_ids))}
        flat = sorted(self.characters.get(c).name for c in people if not provider.supports_character(c))
        if flat:
            story.warnings.append(f"There is no 3D model of {', '.join(flat)} yet, so parts of this video would be drawings. "
                                  "The stories of Markandeya and Nandanar are fully 3D.")

    def update_story(self, job_id: str, story: Story) -> Job:
        """Save an edited story. It has to be approved again."""
        job = self._editable(job_id)
        self.stories.check(story, job.config)
        self._store_story(job_id, story)
        return self.job(job_id)

    def _store_story(self, job_id: str, story: Story) -> None:
        self.db.update_job(job_id, story=story, plan=None, timeline=None, approved=False, message="Waiting for approval",
                           status=JobStatus.STORY_GENERATION, progress=float(STAGE_WEIGHTS[JobStatus.STORY_GENERATION]))
        self._write_json(job_id, "story.json", story.model_dump(mode="json"))

    def approve_story(self, job_id: str) -> Job:
        job = self._editable(job_id)
        if job.story is None:
            raise InputError("Generate a story first.")
        self.subtitles.check_text(f"{job.story.title}{job.story.narration}{job.story.call_to_action}")
        self.db.update_job(job_id, approved=True, message="Story approved")
        self.db.add_event(job_id, JobStatus.STORY_GENERATION, "Story approved")
        return self.job(job_id)

    def update_config(self, job_id: str, **changes) -> Job:
        """Change production options (voice, images, music, ...) without touching the story."""
        job = self._editable(job_id)
        blocked = {k for k in STORY_FIELDS & set(changes) if changes[k] != getattr(job.config, k)}
        if blocked and job.story:
            raise InputError(f"Changing {', '.join(sorted(blocked))} needs a new video.")
        config = JobConfig(**{**job.config.model_dump(), **changes})
        plan = job.plan
        if plan and config.visual_style != job.config.visual_style:
            cast = self.characters.all()
            for scene in plan.scenes:
                self.planner.write_prompts(scene, config.visual_style, cast)
        self.db.update_job(job_id, config=config, plan=plan)
        return self._changed(job_id) if plan and config != job.config else self.job(job_id)

    def update_scene(self, job_id: str, scene: Scene, rebuild_prompt: bool = True) -> Job:
        """Save an edited scene. Only the files that depend on the change are made again."""
        job = self._editable(job_id)
        if job.plan is None or job.story is None:
            raise InputError("Generate scenes first.")
        cast = self.characters.all()
        index = [s.scene_id for s in job.plan.scenes].index(scene.scene_id)
        scene = scene.model_copy(deep=True)
        if rebuild_prompt:
            self.planner.write_prompts(scene, job.config.visual_style, cast)
        beat = job.story.beats[index]
        for field in ("narration", "speaker", "inserts", "visual_description", "environment", "character_ids", "camera_angle", "camera_movement",
                      "lighting", "animation_instructions", "sound_effects", "stage"):
            setattr(beat, field, getattr(scene, field))
        self.stories.check(job.story, job.config)
        self.subtitles.check_text(scene.narration)
        job.plan.scenes[index] = scene
        for number, shot in enumerate(scene.shots):  # a cutaway added now needs a seed of its own
            job.plan.seeds.setdefault(shot.scene_id, (job.plan.seeds[scene.scene_id] + 104729 * number) % 2**31)
        self.planner.retime(job.plan, job.story, job.config)
        job.plan.warnings = self.planner.validate(job.plan, job.config, cast)
        self.db.update_job(job_id, story=job.story, plan=job.plan)
        self._save_scenes(job_id, job.plan)
        return self._changed(job_id)

    def regenerate_scene(self, job_id: str, scene_id: str, shot_id: str | None = None) -> Job:
        """Give a scene, or one of its shots, a new image seed; the next run replaces only those pictures and clips."""
        job = self._editable(job_id)
        if job.plan is None:
            raise InputError("Generate scenes first.")
        for shot in job.plan.scene(scene_id).shots:
            if shot_id in (None, shot.scene_id):
                job.plan.seeds[shot.scene_id] = (job.plan.seeds[shot.scene_id] + 7919) % 2**31
                self.images.remove_uploaded(job_id, shot.scene_id)
        self.db.update_job(job_id, plan=job.plan)
        self.db.add_event(job_id, JobStatus.IMAGE_GENERATION, f"New version requested for {scene_id}")
        return self._changed(job_id)

    def use_picture(self, job_id: str, shot_id: str, data: bytes) -> Job:
        """Use the person's own picture for one shot."""
        self._editable(job_id)
        self.images.use_uploaded(job_id, shot_id, data)
        return self._changed(job_id)

    def use_recording(self, job_id: str, scene_id: str, source: Path) -> Job:
        """Use the person's own recording for one scene. Scenes without one keep the generated voice."""
        self._editable(job_id)
        self.voice.import_recording(job_id, scene_id, source)
        return self._changed(job_id)

    def delete_job(self, job_id: str) -> None:
        """Remove a job together with the files it produced."""
        self._editable(job_id)
        for kind in ("scripts", "images", "clips", "audio", "subtitles", "final"):
            shutil.rmtree(self.store.directory(kind, job_id), ignore_errors=True)
        (self.settings.reports_dir / f"{job_id}.json").unlink(missing_ok=True)
        self.db.delete_job(job_id)

    # --- running ----------------------------------------------------------------------------------------

    def cancel(self, job_id: str) -> None:
        self.db.request_cancel(job_id)

    def run(self, job_id: str, until: JobStatus = JobStatus.QUALITY_CHECK) -> Job:
        """Run the remaining stages. Finished work is detected and skipped, so this is also how to resume."""
        job = self.job(job_id)
        worker = uuid.uuid4().hex
        if not self.db.claim_job(job_id, worker, self.settings.jobs.stale_after_seconds):
            raise JobBusyError("This video is already being produced.")
        current = JobStatus.STORY_GENERATION
        with self._heartbeat(job_id, worker):
            try:
                self.db.update_job(job_id, error=None, failed_stage=None)
                if job.story is None:
                    self.db.update_job(job_id, status=current)
                    self._store_story(job_id, self._attempt(job_id, current, lambda: self.stories.generate(job.config)))
                if until != JobStatus.STORY_GENERATION:
                    if not self.job(job_id).approved:
                        raise InputError("Approve the story before starting production.")
                    for current in STAGES[1:STAGES.index(until) + 1]:
                        self._check_cancel(job_id)
                        self._start_stage(job_id, current)
                        getattr(self, f"_stage_{current.lower()}")(self.job(job_id))
                        self._progress(job_id, current, 1.0)
                if until == JobStatus.QUALITY_CHECK:
                    self.db.update_job(job_id, status=JobStatus.COMPLETED, progress=100.0, message="Video ready")
                    self.db.add_event(job_id, JobStatus.COMPLETED, "Video ready")
            except JobCancelledError:
                self.db.update_job(job_id, message="Stopped. Resume to continue from here.")
                self.db.add_event(job_id, current, "Stopped by the user")
            except AppError as exc:
                self._fail(job_id, current, str(exc))
            except Exception as exc:
                logger.exception("Unexpected failure in %s", current)
                self._fail(job_id, current, f"Unexpected error: {type(exc).__name__}: {exc}")
        return self.job(job_id)

    def _fail(self, job_id: str, stage: JobStatus, message: str) -> None:
        logger.error("%s failed in %s: %s", job_id, stage, message)
        self.db.update_job(job_id, status=JobStatus.FAILED, failed_stage=stage, error=message, message="Failed")
        self.db.add_event(job_id, stage, message, "ERROR")

    @contextmanager
    def _heartbeat(self, job_id: str, worker: str) -> Iterator[None]:
        stop = threading.Event()

        def beat() -> None:
            while not stop.wait(self.settings.jobs.heartbeat_seconds):
                self.db.beat(job_id, worker)

        thread = threading.Thread(target=beat, daemon=True)
        thread.start()
        try:
            yield
        finally:
            stop.set()
            thread.join()
            self.db.release_job(job_id, worker)

    def _attempt(self, job_id: str, stage: JobStatus, operation: Callable[[], T]) -> T:
        """Run an operation, retrying only failures that may go away by themselves."""
        retries = self.settings.jobs.max_retries
        for attempt in range(retries + 1):
            self._check_cancel(job_id)
            try:
                return operation()
            except TransientError as exc:
                if attempt == retries:
                    raise
                self.db.add_event(job_id, stage, f"Retry {attempt + 1} of {retries}: {exc}", "WARNING")
                time.sleep(self.settings.jobs.retry_delay_seconds * (attempt + 1))
        raise AssertionError("unreachable")

    def _check_cancel(self, job_id: str) -> None:
        if self.db.cancel_requested(job_id):
            raise JobCancelledError

    def _start_stage(self, job_id: str, stage: JobStatus) -> None:
        label = stage.value.replace("_", " ").capitalize()
        self.db.update_job(job_id, status=stage, message=label)
        self.db.add_event(job_id, stage, "Started")
        logger.info("%s: %s", job_id, label)
        self._progress(job_id, stage, 0.0)

    def _progress(self, job_id: str, stage: JobStatus, share: float, message: str | None = None) -> None:
        before = sum(w for s, w in STAGE_WEIGHTS.items() if STAGES.index(s) < STAGES.index(stage))
        fields = {"progress": before + STAGE_WEIGHTS[stage] * min(1.0, share)}
        if message:
            fields["message"] = message
        self.db.update_job(job_id, **fields)

    def _set_warnings(self, job_id: str, stage: JobStatus, messages: list[str]) -> None:
        """Replace the warnings a stage left on an earlier run."""
        prefix = f"[{stage.value}] "
        kept = [w for w in self.job(job_id).warnings if not w.startswith(prefix)]
        self.db.update_job(job_id, warnings=kept + [prefix + m for m in messages])

    def _write_json(self, job_id: str, name: str, data: dict) -> None:
        path = self.store.directory("scripts", job_id) / name
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def _save_scenes(self, job_id: str, plan: ScenePlan) -> None:
        save_plan(plan, self.store.directory("scripts", job_id) / "scenes.json")

    def frame_size(self, config: JobConfig) -> tuple[int, int]:
        profile = self.settings.video.profiles[config.render_profile]
        return profile.width, profile.height

    # --- stages (named after JobStatus) ------------------------------------------------------------------

    def _stage_scene_planning(self, job: Job) -> None:
        if job.plan is None:
            plan = self.planner.plan(job.story, job.config, self.characters.all())
            self.db.update_job(job.job_id, plan=plan)
            self._save_scenes(job.job_id, plan)
            job.plan = plan
        self._set_warnings(job.job_id, JobStatus.SCENE_PLANNING, job.plan.warnings)

    def _stage_character_generation(self, job: Job) -> None:
        stage = JobStatus.CHARACTER_GENERATION
        # Fail now rather than after minutes of rendering.
        provider = self.images.provider(job.config)
        provider.check_available()
        self.voice.preflight(job.config, job.plan, job.job_id)
        cast = self.characters.all()
        needed = list(dict.fromkeys(c for shot in job.plan.shots for c in shot.character_ids)) if provider.uses_character_pictures else []
        for index, character_id in enumerate(needed):
            self._progress(job.job_id, stage, index / len(needed), f"Character: {cast[character_id].name}")
            source = provider if provider.supports_character(character_id) else self.images.providers["mock"]
            _, created = self._attempt(job.job_id, stage,
                                       lambda c=character_id, p=source: self.characters.ensure_reference(cast[c], p))
            self.db.add_event(job.job_id, stage, f"{character_id}: {'created' if created else 'reused'} reference image")

    def _stage_image_generation(self, job: Job) -> None:
        stage = JobStatus.IMAGE_GENERATION
        provider = self.images.provider(job.config)
        cast = self.characters.all()
        total = len(job.plan.shots)
        placeholders, missing = 0, [s.scene_id for s in job.plan.shots if not provider.supports(s)]
        shots = []
        for scene in job.plan.shots:
            people = [cast[c] for c in scene.character_ids]
            shots.append((scene, job.plan.seeds[scene.scene_id], people, [r for p in people if (r := self.characters.existing_reference(p, provider.name))]))
        try:
            begin = self._batch(job.job_id, stage, f"Making {total} pictures",
                                lambda report: self.images.prepare(job.job_id, shots, job.config, self.frame_size(job.config), report))
            for index, (scene, _, people, references) in enumerate(shots):
                self._progress(job.job_id, stage, begin + (1 - begin) * index / total, f"Image {index + 1} of {total}")
                asset, created = self._attempt(job.job_id, stage, lambda s=scene, p=people, r=references: self.images.generate_scene(
                    job.job_id, s, job.plan.seeds[s.scene_id], job.config, self.frame_size(job.config), p, r))
                placeholders += asset.is_placeholder
                self.db.add_event(job.job_id, stage, f"{scene.scene_id}: {'created' if created else 'reused'} ({asset.provider})")
        finally:
            provider.release()
        notes = [f"{placeholders} of {total} images are drawn placeholders, not AI-generated."] if placeholders else []
        if missing:
            notes.append(f"There is no 3D scene for {', '.join(missing)}. Pick one on the Scenes page, or keep the drawings.")
        self._set_warnings(job.job_id, stage, notes)

    def _stage_animation(self, job: Job) -> None:
        stage = JobStatus.ANIMATION
        provider, reason = self.animation.choose_provider(job.config)
        label = ANIMATION_LABELS[job.config.animation_mode]
        notes = [f"{label} was not used: {reason}"] if reason else []
        fps, total = self.settings.video.fps, len(job.plan.shots)
        voices = {v.scene_id: v for v in self._voices(job)}
        entries = [entry for entry, scene in zip(job.timeline.entries, job.plan.scenes, strict=True) for _ in scene.shots]
        shots = []
        for scene, cut, entry in zip(job.plan.shots, job.timeline.cuts, entries, strict=True):
            frames, mouth = job.timeline.footage(cut), []
            if scene.speaker in scene.character_ids:  # the mouth on screen follows the recording
                mouth = loudness(self.store.absolute(voices[entry.scene_id]), fps, cut.start_frame / fps - entry.narration_start, frames)
            shots.append((scene, self._image(job, scene), frames, job.plan.seeds[scene.scene_id], mouth))
        begin = 0.0
        try:
            begin = self._batch(job.job_id, stage, f"Making {total} clips",
                                lambda report: self.animation.prepare(job.job_id, shots, self.frame_size(job.config), fps, provider, report))
        except JobCancelledError:
            raise
        except AppError as exc:
            notes.append(f"{label} stopped working, FFmpeg was used instead: {exc}")
            provider = self.animation.default
        for index, (scene, image, frames, seed, mouth) in enumerate(shots):
            start = begin + (1 - begin) * index / total
            self._progress(job.job_id, stage, start, f"Clip {index + 1} of {total}")

            def progress(share: float, start: float = start) -> None:
                self._check_cancel(job.job_id)
                self._progress(job.job_id, stage, start + (1 - begin) * share / total)

            _, failure = self._attempt(job.job_id, stage, lambda s=scene, i=image, f=frames, n=seed, cb=progress, pr=provider, m=mouth: self.animation.animate_scene(
                job.job_id, s, i, f, self.frame_size(job.config), fps, n, pr, cb, m))
            if failure:  # do not spend minutes failing the same way on every scene
                notes.append(f"{label} stopped working at {scene.scene_id}, FFmpeg was used instead: {failure}")
                provider = self.animation.default
        self._set_warnings(job.job_id, stage, notes)

    def _batch(self, job_id: str, stage: JobStatus, message: str, work: Callable[[Callable[[float], None]], None]) -> float:
        """Run a provider's batch step, if it has one. Returns the share of the stage that is done afterwards."""
        used = False

        def report(share: float) -> None:
            nonlocal used
            self._check_cancel(job_id)
            self._progress(job_id, stage, BATCH_SHARE * share, None if used else message)
            used = True

        self._attempt(job_id, stage, lambda: work(report))
        return BATCH_SHARE if used else 0.0

    def _image(self, job: Job, scene: Scene) -> Asset:
        image = self.store.get(job.job_id, AssetKind.IMAGE, scene.scene_id)
        if image is None:
            raise MediaError(f"The image for {scene.scene_id} is missing. Run image generation again.")
        return image

    def _stage_voice_generation(self, job: Job) -> None:
        stage = JobStatus.VOICE_GENERATION
        voices = self.voice.generate(job.job_id, job.plan, job.config, self.characters.all(),
                                     lambda share: self._progress(job.job_id, stage, share * 0.95))
        speech = {v.scene_id: (v.meta["duration"], [NarrationSegment(**s) for s in v.meta["segments"]]) for v in voices}
        timeline = build_timeline(job.plan, speech, self.settings.video, self.settings.narration)
        self.db.update_job(job.job_id, timeline=timeline)
        self._write_json(job.job_id, "timeline.json", timeline.model_dump())
        placeholder = any(v.is_placeholder for v in voices)
        self._set_warnings(job.job_id, stage, ["The narration is a placeholder guide tone, not speech."] if placeholder else [])

    def _voices(self, job: Job) -> list[Asset]:
        voices = [self.store.get(job.job_id, AssetKind.VOICE, s.scene_id) for s in job.plan.scenes]
        if not all(voices):
            raise MediaError("Some narration files are missing. Run voice generation again.")
        return voices

    def _stage_audio_mixing(self, job: Job) -> None:
        self.music.build(job.job_id, job.plan, job.timeline, self._voices(job), job.config)

    def _stage_subtitle_generation(self, job: Job) -> None:
        self.subtitles.build(job.job_id, job.timeline, job.story, job.config)

    def _stage_video_assembly(self, job: Job) -> None:
        clips = [self.store.get(job.job_id, AssetKind.CLIP, scene.scene_id) for scene in job.plan.shots]
        if not all(clips):
            raise MediaError("Some clips are missing. Run the animation again.")
        self._progress(job.job_id, JobStatus.VIDEO_ASSEMBLY, 0.2, "Rendering the final video")
        self.editor.assemble(job.job_id, job.timeline, clips, self.store.get(job.job_id, AssetKind.MIX),
                             self.store.get(job.job_id, AssetKind.SUBTITLES_ASS), job.config, self.music.hits(job.plan))

    def _stage_quality_check(self, job: Job) -> None:
        report, _ = self.quality.check(job, job.plan, job.timeline)
        if not report.passed:
            raise MediaError("Quality check failed: " + "; ".join(f"{c.name} ({c.detail})" for c in report.failures))
        self._progress(job.job_id, JobStatus.QUALITY_CHECK, 0.7, "Writing title, description and thumbnail")
        self.metadata.build(job, job.plan, report.provenance)
