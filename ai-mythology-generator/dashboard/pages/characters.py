import re

import streamlit as st

from dashboard.common import errors, flash, get_app, title
from providers.placeholder_figures import PLACEHOLDER_FIGURES
from src.models import CharacterProfile

title("Character Library")
app = get_app()
cast = app.characters.all()
built_in = set(app.characters.built_in())
st.caption("The same description and reference picture are reused in every scene. This keeps characters similar, but text prompts alone "
           "cannot make them identical from picture to picture.")

TEXT_FIELDS = {
    "appearance": "Overall appearance", "facial_features": "Face", "hairstyle": "Hair", "clothing": "Clothing",
    "accessories": "Accessories", "body_proportions": "Body proportions", "prompt_tag": "Short description used in every scene prompt",
}


def form(profile: CharacterProfile | None) -> None:
    key = profile.character_id if profile else "new"
    with st.form(f"character_{key}", border=False):
        name = st.text_input("Name", profile.name if profile else "")
        values = {field: st.text_area(label, getattr(profile, field) if profile else "", height=68) for field, label in TEXT_FIELDS.items()}
        colours = st.text_input("Colours", ", ".join(profile.colour_palette) if profile else "#E07B24, #F3E3C3")
        figures = sorted(PLACEHOLDER_FIGURES)
        figure = st.selectbox("Placeholder drawing", figures, index=figures.index(profile.placeholder_figure) if profile else 0, format_func=str.capitalize)
        pitch = st.slider("Voice pitch", 0.7, 1.5, profile.voice_pitch if profile else 1.0, 0.02, help="Below 1 is deeper. Used when this character speaks.")
        echo = st.toggle("Echo on the voice", profile.voice_echo if profile else False)
        if st.form_submit_button("Save Character", width="stretch"):
            with errors():
                character_id = profile.character_id if profile else re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")
                if not profile and character_id in cast:
                    st.error(f"A character called {cast[character_id].name} already exists.")
                    return
                app.characters.save(CharacterProfile(
                    character_id=character_id, name=name, colour_palette=[c.strip() for c in colours.split(",") if c.strip()],
                    placeholder_figure=figure, voice_pitch=pitch, voice_echo=echo,
                    reference_image_path=profile.reference_image_path if profile else None, **values))
                flash("Character saved")
                st.rerun()


for profile in cast.values():
    with st.container(border=True):
        left, right = st.columns([1, 3])
        reference = next((r for p in ("blender", "comfyui", "mock") if (r := app.characters.existing_reference(profile, p))), None)
        with left:
            if reference:
                st.image(str(reference))
            else:
                st.caption("No reference picture yet")
        with right:
            st.markdown(f"**{profile.name}**")
            st.caption(profile.appearance)
        with st.expander("Edit"):
            form(profile)
            upload = st.file_uploader("Use my own reference picture", ["png", "jpg", "jpeg", "webp"], key=f"ref_{profile.character_id}")
            if upload and st.button("Save Reference", key=f"save_{profile.character_id}"):
                with errors():
                    app.characters.set_reference(profile.character_id, upload.getvalue())
                    flash("Reference saved")
                    st.rerun()
            if app.characters.is_edited(profile.character_id) and st.button(
                    "Undo My Changes" if profile.character_id in built_in else "Delete Character", key=f"reset_{profile.character_id}"):
                app.characters.reset(profile.character_id)
                st.rerun()

with st.expander("Add a character", icon=":material/person_add:"):
    form(None)
