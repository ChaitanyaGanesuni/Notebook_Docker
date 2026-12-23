import streamlit as st

from dashboard.common import (
    IMAGE_CHOICES,
    IMAGE_SOURCES,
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

provider = st.selectbox("Pictures", list(IMAGE_CHOICES), index=list(IMAGE_CHOICES).index(job.config.image_provider),
                        format_func=IMAGE_CHOICES.get, disabled=busy)
if provider != job.config.image_provider:
    with errors():
        # Moving 3D people and other pictures do not mix, so the animation follows the pictures.
        app.orchestrator.update_config(job.job_id, image_provider=provider, animation_mode=provider if provider in ("blender", "film") else "ffmpeg")
        st.rerun()
try:
    app.images.provider(job.config).check_available()
    if provider == "comfyui":
        st.success(f"ComfyUI is ready with {app.settings.comfyui.model}")
    elif provider == "blender":
        st.caption("Each picture is one frame of the 3D scene. To change one, choose another 3D scene in the Scene Manager.")
    elif provider == "film":
        st.caption("Photo-like pictures. Without a graphics card, each one takes about 3 to 5 minutes. Look through them before you make the clips: "
                   "Regenerate draws a different version.")
except AppError as exc:
    st.error(str(exc))
image_note(job)

if not busy:
    start_button(job, "Generate Characters", JobStatus.CHARACTER_GENERATION, primary=False)
    start_button(job, "Generate Images", JobStatus.IMAGE_GENERATION)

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
                st.markdown(f"**{SHOT[shot.scene_id[8:]]}**" + (f" · {IMAGE_SOURCES.get(picture.provider, picture.provider)}" if picture else ""))
                st.caption(shot.visual_description)
                is_3d = picture and picture.provider == "blender"  # a 3D scene always looks the same
                if not is_3d and st.button("Regenerate", key=f"again_{shot.scene_id}", icon=":material/refresh:", disabled=busy or not picture):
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
