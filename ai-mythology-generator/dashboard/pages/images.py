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
from src.errors import AppError
from src.models import AssetKind, JobStatus

title("Image Generation")
app = get_app()
job = choose_job()
busy = progress_panel(job)
needs_plan(job)

LABELS = {"mock": "Drawn placeholders (no GPU needed)", "comfyui": "AI images with ComfyUI"}
provider = st.selectbox("Pictures", list(LABELS), index=list(LABELS).index(job.config.image_provider), format_func=LABELS.get, disabled=busy)
if provider != job.config.image_provider:
    with errors():
        app.orchestrator.update_config(job.job_id, image_provider=provider)
        st.rerun()
if provider == "comfyui":
    try:
        app.comfyui.check_available()
        st.success(f"ComfyUI is ready with {app.settings.comfyui.checkpoint}")
    except AppError as exc:
        st.error(str(exc))
image_note(job)

if not busy:
    start_button(job, "Generate Characters", JobStatus.CHARACTER_GENERATION, primary=False)
    start_button(job, "Generate Images", JobStatus.IMAGE_GENERATION)

SOURCES = {"mock": "Drawn placeholder", "comfyui": "AI image", "user": "Your picture"}
SHOT = {"": "Main shot", "_b": "Close-up 1", "_c": "Close-up 2"}
for number, scene in enumerate(job.plan.scenes, 1):
    st.subheader(f"Scene {number}")
    for shot in scene.shots:
        with st.container(border=True):
            picture = app.store.get(job.job_id, AssetKind.IMAGE, shot.scene_id)
            left, right = st.columns([1, 2])
            with left:
                if picture:
                    st.image(str(app.store.absolute(picture)))
                else:
                    st.caption("No picture yet")
            with right:
                st.markdown(f"**{SHOT[shot.scene_id[8:]]}**" + (f" · {SOURCES.get(picture.provider, picture.provider)}" if picture else ""))
                st.caption(shot.visual_description)
                if st.button("Regenerate", key=f"again_{shot.scene_id}", icon=":material/refresh:", disabled=busy or not picture):
                    with errors():
                        app.orchestrator.regenerate_scene(job.job_id, scene.scene_id, shot.scene_id)
                        flash("A new picture will be made in the next run")
                        st.rerun()
                with st.popover("Use my picture", disabled=busy):
                    upload = st.file_uploader("PNG, JPEG or WebP", ["png", "jpg", "jpeg", "webp"], key=f"up_{job.job_id}_{shot.scene_id}")
                    if upload and st.button("Save Picture", key=f"save_{shot.scene_id}"):
                        with errors():
                            app.orchestrator.use_picture(job.job_id, shot.scene_id, upload.getvalue())
                            flash("Picture saved")
                            st.rerun()
                with st.popover("Prompt"):
                    st.code(shot.positive_prompt, language=None, wrap_lines=True)
    if len(scene.shots) > 1 and st.button("Regenerate Scene", key=f"scene_{scene.scene_id}", icon=":material/refresh:", disabled=busy, width="stretch"):
        with errors():
            app.orchestrator.regenerate_scene(job.job_id, scene.scene_id)
            flash("New pictures will be made in the next run")
            st.rerun()
