import tempfile
from pathlib import Path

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
from providers.tts_provider import install_voice, voice_catalogue
from src.errors import AppError
from src.models import AssetKind, JobStatus
from src.music_engine import SCORE

title("Voiceover")
app = get_app()
job = choose_job()
busy = progress_panel(job)
needs_plan(job)
config, language = job.config, job.config.language


def change(message: str, **changes) -> None:
    with errors():
        app.orchestrator.update_config(job.job_id, **changes)
        flash(message)
        st.rerun()


SOURCES = {"piper": "Computer voice (Piper, offline)", "studio": "Acted voices, one per character (VoxCPM2)", "imported": "My own recordings", "placeholder": "Guide tone, no speech"}
source = st.selectbox("Narration", list(SOURCES), index=list(SOURCES).index(config.voice_provider), format_func=SOURCES.get, disabled=busy)
if source != config.voice_provider:
    change("Narration changed", voice_provider=source)

if source == "piper":
    voices = {v.voice_id: v for v in app.piper.list_voices(language)}
    if voices:
        ids = list(voices)
        voice = st.selectbox("Voice", ids, index=ids.index(config.voice_id) if config.voice_id in ids else 0,
                             format_func=lambda v: voices[v].name, disabled=busy)
        st.caption(f"Licence: {voices[voice].licence}")
        if voice != (config.voice_id or ids[0]):
            change("Voice changed", voice_id=voice)
        speed = st.slider("Speaking speed", 0.7, 1.4, config.speaking_speed, 0.05, disabled=busy)
        if speed != config.speaking_speed:
            change("Speed changed", speaking_speed=speed)
    else:
        st.warning(f"No {language.label} voice is installed yet.")
    MONEY = {"yes": "can be used in monetised videos", "no": "not for monetised videos", "check": "read the licence before monetising"}
    offers = {k: v for k, v in voice_catalogue().items() if v["language"] == language and k not in voices}
    if offers:
        with st.expander("Add a voice", expanded=not voices):
            picked = st.selectbox("Available voices", list(offers), format_func=lambda k: f"{offers[k]['description']}: {MONEY[offers[k]['commercial']]}")
            st.caption(offers[picked]["licence"])
            if st.button(f"Download ({offers[picked]['size_mb']} MB)", width="stretch"):
                with errors(), st.spinner("Downloading"):
                    install_voice(picked, app.piper.model_dir)
                    flash("Voice installed")
                    st.rerun()

if source == "studio":
    st.caption("Every character has a voice of their own, and each line is acted as the story asks. Without a graphics card, a line takes about half a minute.")
    try:
        app.studio_voice.resolve_voice(language, None)
        st.success("The acted voices are ready")
    except AppError as exc:
        st.error(str(exc))

tracks = [*(["cinematic"] if SCORE.exists() else []), "procedural", "none", *(p.name for p in app.music.list_music())]
music = st.selectbox("Music", tracks, index=tracks.index(config.music) if config.music in tracks else 0, disabled=busy,
                     format_func=lambda m: {"cinematic": "Film score: tension, climax, calm (free to use)",
                                            "procedural": "Quiet generated ambience (free to use)", "none": "No music"}.get(m, m))
if music != config.music:
    change("Music changed", music=music)
with st.expander("Add my own music"):
    upload = st.file_uploader("MP3, WAV, OGG, FLAC or M4A", ["mp3", "wav", "ogg", "flac", "m4a"], key="music")
    licence = st.text_input("Licence", placeholder="My own recording, CC BY 4.0, ...")
    origin = st.text_input("Where it is from")
    if upload and st.button("Save Music", width="stretch"):
        with errors():
            path = app.music.add_file(app.music.music_dir, upload.name, upload.getvalue(), licence, origin)
            app.orchestrator.update_config(job.job_id, music=path.name)
            flash("Music saved")
            st.rerun()

if not busy:
    start_button(job, "Generate Voiceover", JobStatus.VOICE_GENERATION)

st.subheader("Lines")
cast = app.characters.all()
for number, scene in enumerate(job.plan.scenes, 1):
    with st.container(border=True):
        st.markdown(f"**{number}. {cast[scene.speaker].name if scene.speaker in cast else 'Narrator'}**")
        st.write(scene.narration)
        spoken = app.store.get(job.job_id, AssetKind.VOICE, scene.scene_id)
        if spoken:
            if spoken.is_placeholder:
                st.caption("Guide tone, not speech")
            st.audio(str(app.store.absolute(spoken)))
        with st.popover("Use my recording", disabled=busy):
            recording = st.audio_input("Record", key=f"rec_{job.job_id}_{scene.scene_id}")
            upload = recording or st.file_uploader("or choose a file", ["mp3", "wav", "ogg", "flac", "m4a", "aac"], key=f"file_{job.job_id}_{scene.scene_id}")
            if upload and st.button("Save Recording", key=f"save_{scene.scene_id}"):
                with errors(), tempfile.TemporaryDirectory() as folder:
                    path = Path(folder) / f"recording{Path(upload.name).suffix}"
                    path.write_bytes(upload.getvalue())
                    app.orchestrator.use_recording(job.job_id, scene.scene_id, path)
                    flash("Recording saved")
                    st.rerun()
