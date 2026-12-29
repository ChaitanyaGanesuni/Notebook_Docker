import streamlit as st

from dashboard.common import (
    choose_job,
    errors,
    flash,
    get_app,
    link,
    needs_plan,
    progress_panel,
    start_button,
    title,
)
from providers.blender_provider import STAGES
from src.models import CAMERA_ANGLES, CAMERA_MOVEMENTS, MAX_SHOTS_PER_SCENE, AssetKind, Insert, Scene
from src.music_engine import sound_names

title("Scene Manager")
app = get_app()
job = choose_job()
busy = progress_panel(job)
needs_plan(job)

cast = app.characters.all()
names = {None: "Narrator", **{c.character_id: c.name for c in cast.values()}}
environments, lighting = list(app.style.environments), list(app.style.lighting)


def words(value: str) -> str:
    return value.replace("_", " ").capitalize()


def sound_label(name: str) -> str:
    sound, _, shot = name.partition("@")
    return f"{words(sound)}, from close-up {int(shot) - 1}" if shot.isdigit() and int(shot) > 1 else words(sound)


def pick(label: str, options: list, value, **kwargs):
    options = options if value in options else [value, *options]
    return st.selectbox(label, options, index=options.index(value), **kwargs)


def pick_3d(value: str, key: str) -> str:
    """Which 3D scene shows a shot. Hidden while the video does not use 3D."""
    if job.config.image_provider != "blender":
        return value
    return st.selectbox("3D scene", ["", *STAGES], index=["", *STAGES].index(value) if value in STAGES else 0, key=key,
                        format_func=lambda s: STAGES[s][0] if s else "Choose from the characters")


def edit(scene: Scene) -> None:
    key = f"{job.job_id}_{scene.scene_id}"
    with st.form(key, border=False):
        narration = st.text_area("Spoken line", scene.narration, height=100)
        speaker = pick("Who says it", list(names), scene.speaker, format_func=lambda c: names.get(c, c))
        st.markdown("**Main shot**")
        description = st.text_area("What we see", scene.visual_description, height=100)
        people = st.multiselect("Characters", list(cast), [c for c in scene.character_ids if c in cast], format_func=names.get)
        stage = pick_3d(scene.stage, f"{key}_3d")
        environment = pick("Place", environments, scene.environment, format_func=words)
        light = pick("Lighting", lighting, scene.lighting, format_func=words)
        angle = pick("Camera angle", list(CAMERA_ANGLES), scene.camera_angle, format_func=str.capitalize)
        movement = pick("Camera movement", list(CAMERA_MOVEMENTS), scene.camera_movement, format_func=words)
        action = st.text_input("Movement in the scene", scene.animation_instructions)
        effects = st.multiselect("Sound effects", sorted({*sound_names(), *scene.sound_effects}), scene.sound_effects, format_func=sound_label)
        inserts = []
        for number in range(MAX_SHOTS_PER_SCENE - 1):
            old = scene.inserts[number] if number < len(scene.inserts) else None
            st.markdown(f"**Close-up {number + 1}**")
            text = st.text_area("What we see", old.visual_description if old else "", key=f"{key}_i{number}", height=68,
                                help="Leave empty to skip this shot.")
            left, right = st.columns(2)
            with left:
                cut_angle = pick("Camera angle", list(CAMERA_ANGLES), old.camera_angle if old else "extreme close-up",
                                 format_func=str.capitalize, key=f"{key}_a{number}")
            with right:
                cut_move = pick("Camera movement", list(CAMERA_MOVEMENTS), old.camera_movement if old else "zoom_in", format_func=words,
                                key=f"{key}_m{number}")
            faces = st.multiselect("Characters", list(cast), [c for c in old.character_ids if c in cast] if old else [], format_func=names.get,
                                   key=f"{key}_c{number}")
            cut_stage = pick_3d(old.stage if old else "", f"{key}_3d{number}")
            motion = st.text_input("Movement in the close-up", old.animation_instructions if old else "", key=f"{key}_w{number}",
                                   help="What moves, for realistic motion. Leave empty to use the movement of the scene.")
            if text.strip():
                inserts.append(Insert(visual_description=text, camera_angle=cut_angle, camera_movement=cut_move, character_ids=faces,
                                      stage=cut_stage, animation_instructions=motion))
        if st.form_submit_button("Save Scene", width="stretch", disabled=busy):
            with errors():
                app.orchestrator.update_scene(job.job_id, Scene(**{
                    **scene.model_dump(), "narration": narration, "speaker": speaker, "visual_description": description, "character_ids": people,
                    "environment": environment, "lighting": light, "camera_angle": angle, "camera_movement": movement,
                    "animation_instructions": action, "sound_effects": effects, "stage": stage, "inserts": inserts}))
                flash("Scene saved")
                st.rerun()


st.caption(f"{len(job.plan.scenes)} scenes, {len(job.plan.shots)} shots, {job.plan.total_duration:.0f} seconds")
for warning in job.plan.warnings:
    st.warning(warning)
for number, scene in enumerate(job.plan.scenes, 1):
    with st.container(border=True):
        st.markdown(f"**Scene {number}** · {names.get(scene.speaker, scene.speaker)} · {scene.duration:.1f} s")
        pictures = [p for s in scene.shots if (p := app.store.get(job.job_id, AssetKind.IMAGE, s.scene_id))]
        if pictures:
            with st.container(horizontal=True):
                for picture in pictures:
                    st.image(str(app.store.absolute(picture)), width=90)
        st.write(scene.narration)
        with st.expander("Edit scene"):
            edit(scene)

if not busy:
    start_button(job)
    link("images", "Pictures for these scenes")
