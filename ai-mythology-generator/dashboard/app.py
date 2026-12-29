"""Streamlit dashboard. Start it with: python -m src.main dashboard"""

import sys
from pathlib import Path

import streamlit as st

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

st.set_page_config(page_title="AI Mythology Video Generator", page_icon=":material/temple_hindu:", layout="centered")

PAGES = {
    "home": st.Page("pages/home.py", title="Dashboard", icon=":material/home:", default=True),
    "create": st.Page("pages/create.py", title="Create Video", icon=":material/add_circle:"),
    "story": st.Page("pages/story.py", title="Story Editor", icon=":material/menu_book:"),
    "characters": st.Page("pages/characters.py", title="Character Library", icon=":material/groups:"),
    "scenes": st.Page("pages/scenes.py", title="Scene Manager", icon=":material/view_agenda:"),
    "images": st.Page("pages/images.py", title="Image Generation", icon=":material/image:"),
    "animation": st.Page("pages/animation.py", title="Animation", icon=":material/animation:"),
    "voice": st.Page("pages/voice.py", title="Voiceover", icon=":material/mic:"),
    "video": st.Page("pages/video.py", title="Video Editor", icon=":material/movie:"),
    "history": st.Page("pages/history.py", title="Production History", icon=":material/history:"),
    "settings": st.Page("pages/settings.py", title="Settings", icon=":material/settings:"),
}
st.session_state["pages"] = PAGES
page = st.navigation({
    "": [PAGES["home"], PAGES["create"]],
    "This video": [PAGES[k] for k in ("story", "scenes", "images", "animation", "voice", "video")],
    "Library": [PAGES[k] for k in ("characters", "history", "settings")],
})
page.run()
