import streamlit as st

from dashboard.common import STAGE_NAMES, errors, flash, get_app, go, is_busy, job_label, link, title
from src.models import JobStatus

title("Production History")
app = get_app()
jobs = app.db.list_jobs()
if not jobs:
    st.info("No videos yet.")
    link("create", "Create your first video")

for job in jobs:
    busy = is_busy(job)
    if busy:
        state = f":orange[In progress, {job.progress:.0f}%]"
    elif job.status == JobStatus.COMPLETED:
        state = ":green[Finished]"
    elif job.status == JobStatus.FAILED:
        state = f":red[Stopped in {STAGE_NAMES.get(job.failed_stage, 'production')}]"
    else:
        state = "Approved" if job.approved else "Waiting for approval"
    with st.container(border=True):
        st.markdown(f"**{job_label(job)}**  \n{state} · {job.config.language.label} · {job.config.duration_seconds} s · {job.config.scene_count} scenes")
        st.caption(job.config.topic)
        if st.button("Open", key=f"open_{job.job_id}", width="stretch"):
            st.session_state["job_id"] = job.job_id
            go("home")
        with st.expander("Log"):
            for event in app.db.list_events(job.job_id):
                st.caption(f"{event['created_at'][11:19]} · {STAGE_NAMES.get(event['stage'], event['stage'].capitalize())} · {event['message']}")
        with st.popover("Delete", disabled=busy):
            st.write("This removes the video and every file made for it.")
            if st.button("Delete Video", key=f"delete_{job.job_id}", type="primary"):
                with errors():
                    app.orchestrator.delete_job(job.job_id)
                    flash("Video deleted")
                    st.rerun()
