import streamlit as st

from dashboard.common import (
    choose_job,
    errors,
    flash,
    get_app,
    is_busy,
    link,
    progress_panel,
    start_button,
    title,
)
from src.models import JobStatus

title("Story Editor")
app = get_app()
job = choose_job()
busy = progress_panel(job)

if job.story is None:
    if st.button("Generate Story", type="primary", width="stretch", disabled=busy):
        with errors():
            app.orchestrator.generate_story(job.job_id)
            st.rerun()
    st.stop()

story = job.story
st.subheader(story.title)
source = "Traditional story, retold" if story.source_type == "traditional_retelling" else "Original fiction"
st.badge(source, color="orange" if story.source_type == "original_fiction" else "blue")
st.caption(story.source_note)
for warning in story.warnings:
    st.warning(warning)

if job.approved:
    st.success("Story approved")
    if not busy:
        start_button(job, "Start Production" if job.status != JobStatus.COMPLETED else "Produce Again")
        link("scenes", "Look at the scenes first")
elif st.button("Approve Story", type="primary", icon=":material/check:", width="stretch", disabled=busy):
    with errors():
        app.orchestrator.approve_story(job.job_id)
        flash("Story approved")
        st.rerun()

cast = app.characters.all()
if not job.approved:
    st.write(story.story)
with st.form("story", border=False):
    new_title = st.text_input("Title", story.title)
    beats = []
    for number, beat in enumerate(story.beats, 1):
        speaker = f"{cast[beat.speaker].name} says" if beat.speaker in cast else "Narrator"
        text = st.text_area(f"{number}. {beat.role.capitalize()} · {speaker}", beat.narration, key=f"beat_{job.job_id}_{story.provider}_{number}", height=100)
        beats.append(beat.model_copy(update={"narration": text}))
    call_to_action = st.text_input("Call to action", story.call_to_action)
    if job.plan:
        st.caption("Scenes already exist. Saving here plans them again. To keep them, edit the narration in Scene Manager.")
    if st.form_submit_button("Save Changes", width="stretch", disabled=is_busy(job)):
        with errors():
            app.orchestrator.update_story(job.job_id, story.model_copy(update={
                "title": new_title, "beats": beats, "call_to_action": call_to_action}))
            flash("Saved. Approve the story again to continue.")
            st.rerun()

with st.expander("Use a different story"):
    language = job.config.language
    choices = {t["id"]: t["title"][language][0] for t in app.templates.templates
               if job.config.category is None or t["category"] == job.config.category}
    picked = st.selectbox("Built-in stories", list(choices), format_func=choices.get)
    st.caption("This replaces the current text.")
    if st.button("Use This Story", disabled=busy, width="stretch"):
        with errors():
            app.orchestrator.generate_story(job.job_id, picked)
            flash("Story replaced")
            st.rerun()
    if job.config.story_provider == "local_llm" and st.button("Write a New Version", disabled=busy, width="stretch"):
        with errors(), st.spinner("Writing"):
            app.orchestrator.generate_story(job.job_id, new_version=True)
            st.rerun()
