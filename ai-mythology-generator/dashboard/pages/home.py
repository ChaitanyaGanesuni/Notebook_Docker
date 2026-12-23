import streamlit as st

from dashboard.common import choose_job, get_app, image_note, link, progress_panel, start_button, title
from src.models import AssetKind, JobStatus

title("AI Mythology Video Generator")
app = get_app()
jobs = app.db.list_jobs()
if not jobs:
    st.write("Type a topic, approve the story, and get a narrated vertical video. Everything runs on this computer.")
    link("create", "Create your first video")
    st.stop()

job = choose_job()
busy = progress_panel(job)
if not busy:
    if job.status == JobStatus.COMPLETED:
        video = app.store.get(job.job_id, AssetKind.VIDEO)
        if video:
            st.video(str(app.store.absolute(video)))
        image_note(job)
        link("video", "Export MP4 and YouTube text")
    elif job.story is None:
        link("story", "Next: write the story")
    elif not job.approved:
        link("story", "Next: read and approve the story")
    else:
        if job.message and not job.error:
            st.caption(job.message)
        start_button(job, "Resume Production" if job.error or job.progress > 5 else "Start Production")

st.divider()
finished = sum(j.status == JobStatus.COMPLETED for j in jobs)
left, middle, right = st.columns(3)
left.metric("Videos", len(jobs))
middle.metric("Finished", finished)
right.metric("In progress", sum(app.orchestrator.is_running(j) for j in jobs))
link("create", "Create another video")
link("history", "Production History")
