import streamlit as st

from dashboard.common import (
    choose_job,
    errors,
    flash,
    get_app,
    needs_plan,
    progress_panel,
    start_button,
    title,
)
from src.models import AssetKind, JobStatus

title("Animation")
app = get_app()
job = choose_job()
busy = progress_panel(job)
needs_plan(job)

LABELS = {"ffmpeg": "Camera movement (FFmpeg)", "wan": "AI video (Wan 2.1)"}
mode = st.selectbox("Animation mode", list(LABELS), index=list(LABELS).index(job.config.animation_mode), format_func=LABELS.get, disabled=busy)
if mode != job.config.animation_mode:
    with errors():
        app.orchestrator.update_config(job.job_id, animation_mode=mode)
        st.rerun()

if mode == "ffmpeg":
    st.caption("The camera moves over each picture. The people in the picture do not move.")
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

SOURCES = {"ffmpeg": "Camera movement", "wan": "AI video"}
clips = {a.scene_id: a for a in app.db.list_assets(job.job_id, AssetKind.CLIP)}
if clips:
    shots = [s for s in job.plan.shots if s.scene_id in clips]
    chosen = st.selectbox("Watch a clip", range(len(shots)), format_func=lambda i: f"{shots[i].scene_id[6:8].lstrip('0')}. {shots[i].visual_description[:60]}")
    clip = clips[shots[chosen].scene_id]
    path = app.store.absolute(clip)
    if path.exists():
        st.caption(f"{SOURCES.get(clip.provider, clip.provider)} · {shots[chosen].camera_movement.replace('_', ' ')}")
        st.video(str(path))
