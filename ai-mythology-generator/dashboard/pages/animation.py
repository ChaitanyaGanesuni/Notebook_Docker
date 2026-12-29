import streamlit as st

from dashboard.common import (
    ANIMATION_CHOICES,
    CLIP_SOURCES,
    choose_job,
    errors,
    flash,
    get_app,
    needs_plan,
    progress_panel,
    start_button,
    title,
)
from src.errors import AppError
from src.models import AssetKind, JobStatus

title("Animation")
app = get_app()
job = choose_job()
busy = progress_panel(job)
needs_plan(job)

mode = st.selectbox("Animation mode", list(ANIMATION_CHOICES), index=list(ANIMATION_CHOICES).index(job.config.animation_mode),
                    format_func=ANIMATION_CHOICES.get, disabled=busy)
if mode != job.config.animation_mode:
    with errors():
        app.orchestrator.update_config(job.job_id, animation_mode=mode)
        st.rerun()

if mode == "ffmpeg":
    st.caption("The camera moves over each picture. The people in the picture do not move.")
elif mode == "blender":
    st.caption("People, ropes and flames really move, and mouths follow the voice. Expect about 4 seconds of work per frame without a GPU: "
               "roughly half an hour for a 30-second video.")
    try:
        app.blender.check_available()
        st.success("Blender {}.{} is ready".format(*app.blender.version))
    except AppError as exc:
        st.error(str(exc))
elif mode == "film":
    st.caption("People, cloth and fire move like in a film. Without a graphics card, expect about 8 minutes for every shot. "
               "Clips are kept, so you can stop and continue.")
    try:
        app.film.check(motion=True)
        st.success("The realistic film models are ready")
    except AppError as exc:
        st.error(str(exc))
else:
    st.caption("People in the picture can move, but each clip takes many minutes. If Wan cannot run, FFmpeg is used and the video says so.")
    requirements = app.wan.requirements()
    for label, met, details in requirements:
        st.markdown(f"{':green[:material/check_circle:]' if met else ':red[:material/cancel:]'} **{label}**  \n{details}")
    ready = all(met for _, met, _ in requirements)
    if ready and app.wan.hardware_test_passed():
        st.success("The hardware test passed on this computer")
    elif st.button("Test This Computer", disabled=not ready or busy, width="stretch"):
        with errors(), st.spinner("Rendering a few test frames. This can take several minutes."):
            report = app.wan.run_hardware_test()
            flash("Hardware test passed" if report["passed"] else f"Hardware test failed: {report['error']}")
            st.rerun()

if not busy:
    start_button(job, "Generate Clips", JobStatus.ANIMATION)

clips = {a.scene_id: a for a in app.db.list_assets(job.job_id, AssetKind.CLIP)}
if clips:
    shots = [s for s in job.plan.shots if s.scene_id in clips]
    chosen = st.selectbox("Watch a clip", range(len(shots)), format_func=lambda i: f"{shots[i].scene_id[6:8].lstrip('0')}. {shots[i].visual_description[:60]}")
    clip = clips[shots[chosen].scene_id]
    path = app.store.absolute(clip)
    if path.exists():
        st.caption(f"{CLIP_SOURCES.get(clip.provider, clip.provider)} · {shots[chosen].camera_movement.replace('_', ' ')}")
        st.video(str(path))
