import json

import streamlit as st

from dashboard.common import (
    choose_job,
    errors,
    flash,
    get_app,
    image_note,
    needs_plan,
    progress_panel,
    start_button,
    title,
)
from src.models import AssetKind, JobStatus

title("Video Editor")
app = get_app()
job = choose_job()
busy = progress_panel(job)
needs_plan(job)
config, done = job.config, job.status == JobStatus.COMPLETED

with st.expander("Options", expanded=not done):
    profiles = app.settings.video.profiles
    with st.form("options", border=False):
        quality = st.selectbox("Quality", list(profiles), index=list(profiles).index(config.render_profile),
                               format_func=lambda p: f"{p.capitalize()}: {profiles[p].width}x{profiles[p].height}",
                               help="Draft is quick for checking the edit. Use Final for YouTube.")
        subtitles = st.toggle("Subtitles in the picture", config.burn_subtitles)
        styles = {"moving": "Word by word, the spoken word lights up", "sentence": "Whole lines, plain"}
        captions = st.selectbox("Subtitle style", list(styles), index=list(styles).index(config.caption_style), format_func=styles.get)
        show_title = st.toggle("Title at the start", config.show_title)
        show_cta = st.toggle("Call to action at the end", config.show_cta)
        if st.form_submit_button("Save Options", width="stretch", disabled=busy):
            with errors():
                app.orchestrator.update_config(job.job_id, render_profile=quality, burn_subtitles=subtitles, caption_style=captions, show_title=show_title, show_cta=show_cta)
                flash("Options saved")
                st.rerun()

if not busy and not done:
    start_button(job, "Resume Production" if job.error else "Start Production")

video = app.store.get(job.job_id, AssetKind.VIDEO)
if video is None:
    st.stop()
path = app.store.absolute(video)
if not done:
    st.info("This is the previous version. Start production to include your changes.")
if st.toggle("Preview Video", True):
    st.video(str(path))
with path.open("rb") as handle:
    st.download_button("Export MP4", handle, file_name=f"{job.job_id}.mp4", mime="video/mp4", type="primary" if done else "secondary",
                       icon=":material/download:", width="stretch", on_click="ignore")
image_note(job)
for warning in job.warnings:
    if "drawn placeholders" not in warning:
        st.warning(warning.split("] ", 1)[-1])

report = app.store.get(job.job_id, AssetKind.REPORT)
if report:
    checks = json.loads(app.store.absolute(report).read_text(encoding="utf-8"))["checks"]
    passed = sum(c["passed"] for c in checks)
    with st.expander(f"Quality check: {passed} of {len(checks)} passed"):
        st.markdown("  \n".join(f"{':green[:material/check:]' if c['passed'] else ':red[:material/close:]'} "
                                f"{c['name'].replace('_', ' ').capitalize()}: {c['detail']}" for c in checks))

metadata = app.store.get(job.job_id, AssetKind.METADATA)
if metadata:
    st.subheader("For YouTube")
    st.caption("Tap the copy icon on each box.")
    st.code(metadata.meta["title"], language=None, wrap_lines=True)
    st.code(metadata.meta["description"], language=None, wrap_lines=True)
    st.code(" ".join(metadata.meta["hashtags"]), language=None, wrap_lines=True)
thumbnail = app.store.get(job.job_id, AssetKind.THUMBNAIL)
if thumbnail:
    st.subheader("Thumbnail idea")
    picture = app.store.absolute(thumbnail)
    st.image(str(picture), width=240)
    st.download_button("Save Thumbnail", picture.read_bytes(), file_name=f"{job.job_id}.jpg", mime="image/jpeg", on_click="ignore")
