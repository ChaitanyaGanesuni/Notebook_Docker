"""Pieces shared by the dashboard pages."""

import time
from collections.abc import Iterator
from contextlib import contextmanager

import streamlit as st

from src.container import App, build_app
from src.errors import AppError
from src.main import start_worker
from src.models import STAGE_WEIGHTS, STAGES, AssetKind, Job, JobStatus

STAGE_NAMES = {
    JobStatus.STORY_GENERATION: "Story", JobStatus.SCENE_PLANNING: "Scenes", JobStatus.CHARACTER_GENERATION: "Characters",
    JobStatus.IMAGE_GENERATION: "Images", JobStatus.ANIMATION: "Animation", JobStatus.VOICE_GENERATION: "Voice",
    JobStatus.AUDIO_MIXING: "Music and sound", JobStatus.SUBTITLE_GENERATION: "Subtitles",
    JobStatus.VIDEO_ASSEMBLY: "Final video", JobStatus.QUALITY_CHECK: "Quality check",
}
START_TIMEOUT = 25  # seconds to wait for the worker process before reporting that it did not start

IMAGE_CHOICES = {"blender": "3D scenes (Blender)", "mock": "Drawn placeholders", "comfyui": "AI images (ComfyUI, needs a GPU)",
                 "film": "Realistic film (hours without a GPU)"}
ANIMATION_CHOICES = {"blender": "3D animation (Blender)", "ffmpeg": "Camera movement over still pictures", "wan": "AI video (Wan 2.1, needs a tested GPU)",
                     "film": "Realistic motion (Wan 2.2, hours without a GPU)"}
IMAGE_SOURCES = {"blender": "3D scene", "mock": "Drawn placeholder", "comfyui": "AI image", "film": "Realistic AI picture", "user": "Your picture"}
CLIP_SOURCES = {"blender": "3D animation", "ffmpeg": "Camera movement", "wan": "AI video", "film": "Realistic AI motion"}


@st.cache_resource
def get_app() -> App:
    return build_app()


@contextmanager
def errors() -> Iterator[None]:
    """Show expected problems as a message instead of a crash."""
    try:
        yield
    except AppError as exc:
        st.error(str(exc))
    except ValueError as exc:  # Pydantic's messages are long; the first line of each problem is enough
        details = getattr(exc, "errors", None)
        st.error("; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in details()) if details else str(exc))


def go(page: str) -> None:
    st.switch_page(st.session_state["pages"][page])


def link(page: str, label: str) -> None:
    st.page_link(st.session_state["pages"][page], label=label)


def flash(message: str) -> None:
    """Show a short confirmation after the next rerun."""
    st.session_state["flash"] = message


def title(text: str) -> None:
    st.title(text)
    if message := st.session_state.pop("flash", None):
        st.toast(message, icon=":material/check_circle:")


def job_label(job: Job) -> str:
    name = job.story.title if job.story else job.config.topic
    return f"{name} · {job.created_at.astimezone():%d %b %H:%M}"


def choose_job() -> Job:
    """The video this page works on. Remembered while moving between pages."""
    jobs = {j.job_id: j for j in get_app().db.list_jobs()}
    if not jobs:
        st.info("No videos yet.")
        link("create", "Create your first video")
        st.stop()
    ids = list(jobs)
    current = st.session_state.get("job_id")
    chosen = st.selectbox("Video", ids, index=ids.index(current) if current in jobs else 0, format_func=lambda i: job_label(jobs[i]))
    st.session_state["job_id"] = chosen
    return jobs[chosen]


def _marker(job: Job) -> float | None:
    """When this page asked for production, if the worker has not reacted since."""
    asked = st.session_state.get(f"started_{job.job_id}")
    return asked if asked and job.updated_at.timestamp() < asked else None


def is_busy(job: Job) -> bool:
    """Being produced, or asked to start a moment ago."""
    asked = _marker(job)
    return get_app().orchestrator.is_running(job) or (asked is not None and time.time() - asked < START_TIMEOUT)


def start(job: Job, until: JobStatus = JobStatus.QUALITY_CHECK) -> None:
    running = [j for j in get_app().db.list_jobs() if get_app().orchestrator.is_running(j)]
    if running:
        st.error(f"“{job_label(running[0])}” is still being produced. This computer makes one video at a time.")
        return
    start_worker(get_app(), job.job_id, until)
    st.session_state[f"started_{job.job_id}"] = time.time()
    st.rerun()


def _stage_lines(job: Job, running: bool) -> str:
    lines, before = [], 0
    for stage in STAGES:
        weight = STAGE_WEIGHTS[stage]
        share = min(1.0, max(0.0, (job.progress - before) / weight))
        before += weight
        name = STAGE_NAMES[stage]
        if job.status == JobStatus.COMPLETED or share >= 1:
            lines.append(f":green[:material/check_circle:] {name}")
        elif job.failed_stage == stage:
            lines.append(f":red[:material/error:] {name}: stopped with a problem")
        elif running and job.status == stage:
            lines.append(f":orange[:material/progress_activity:] **{name}** {share:.0%}")
        else:
            lines.append(f":gray[:material/radio_button_unchecked: {name}]")
    return "  \n".join(lines)


@st.fragment(run_every=2)
def _live_progress(job_id: str) -> None:
    app = get_app()
    job = app.orchestrator.job(job_id)
    if not is_busy(job):
        st.rerun()
    running = app.orchestrator.is_running(job)
    st.progress(min(1.0, job.progress / 100), text=f"{job.message or 'Starting'} · {job.progress:.0f}%")
    st.markdown(_stage_lines(job, running))
    if running and st.button("Stop", icon=":material/stop_circle:", help="Finished work is kept, so you can resume later."):
        app.orchestrator.cancel(job_id)
        st.toast("Stopping after the current step")


def progress_panel(job: Job) -> bool:
    """Progress of this video. Returns True while it is being produced."""
    if is_busy(job):
        with st.container(border=True):
            _live_progress(job.job_id)
        st.caption("You can close this page. Production continues on the computer.")
        return True
    if _marker(job):
        st.error("Production did not start. The reason is in data/worker.log.")
    elif job.error:
        st.error(f"Stopped in {STAGE_NAMES.get(job.failed_stage, 'production')}: {job.error}")
    return False


def start_button(job: Job, label: str = "Start Production", until: JobStatus = JobStatus.QUALITY_CHECK, primary: bool = True) -> None:
    """Starts, resumes or updates a video, depending on what exists."""
    if not job.approved:
        st.info("Approve the story first.")
        link("story", "Open Story Editor")
        return
    if st.button(label, type="primary" if primary else "secondary", icon=":material/play_arrow:", width="stretch"):
        with errors():
            start(job, until)


def image_note(job: Job) -> None:
    """Say plainly when pictures are not AI-generated."""
    images = get_app().db.list_assets(job.job_id, AssetKind.IMAGE)
    drawn = sum(a.is_placeholder for a in images)
    if drawn:
        st.warning(f"{drawn} of {len(images)} pictures are simple drawn placeholders, not AI images. "
                   "Connect ComfyUI or upload your own pictures to replace them.")


def needs_plan(job: Job) -> None:
    """Stop the page until scenes exist."""
    if job.plan:
        return
    if not job.story:
        st.info("This video has no story yet.")
        link("story", "Open Story Editor")
    elif not job.approved:
        st.info("Approve the story first. Then scenes can be planned.")
        link("story", "Open Story Editor")
    else:
        st.info("The story is approved. Plan its scenes next.")
        generate_scenes_button(job)
    st.stop()


def generate_scenes_button(job: Job) -> None:
    if st.button("Generate Scenes", type="primary", icon=":material/view_agenda:", width="stretch"):
        with errors():
            get_app().orchestrator.run(job.job_id, JobStatus.SCENE_PLANNING)
            flash("Scenes planned")
            st.rerun()
