import streamlit as st

from dashboard.common import get_app, title
from src.main import environment_checks

title("Settings")
app = get_app()

st.subheader("This computer")
if st.button("Check Again", icon=":material/refresh:"):
    st.rerun()
for label, works, details in environment_checks(app):
    icon = {True: ":green[:material/check_circle:]", None: ":gray[:material/radio_button_unchecked:]", False: ":red[:material/error:]"}[works]
    st.markdown(f"{icon} **{label}**  \n{details}")

st.subheader("Change settings")
st.write("Connections are set in the `.env` file in the project folder. Copy `.env.example` to `.env`, edit it, then restart the dashboard.")
settings = app.settings
st.table({
    "ComfyUI address": settings.comfyui.url, "AI image model": settings.comfyui.model,
    "3D rendering": f"{settings.blender.width}x{settings.blender.height}, {settings.blender.fps} frames per second, {settings.blender.device.upper()}",
    "Realistic film": settings.film.comfyui_dir or "Not set", "Acted voices": settings.studio_voice.python or "Not set",
    "Wan 2.1": "On" if settings.wan.enabled else "Off", "Local language model": settings.local_llm.model or "Not set",
    "Voice folder": str(app.piper.model_dir), "Video files": str(settings.data_path(settings.paths.output))})

st.subheader("Costs and limits")
st.write("This app uses no paid service. AI pictures need ComfyUI, best with an NVIDIA graphics card. The realistic film look also "
         "works without one, but takes hours and 16 GB of memory. Story text comes from a built-in library unless you connect a local language model.")
