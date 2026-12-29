import streamlit as st

from dashboard.common import ANIMATION_CHOICES, IMAGE_CHOICES, errors, flash, get_app, go, title
from src.models import MAX_DURATION, MAX_SCENES, MIN_DURATION, MIN_SCENES, JobConfig, Language, StoryCategory
from src.story_engine import MIN_SECONDS_PER_SCENE

title("Create Video")
app = get_app()
defaults = app.settings.defaults
styles = app.style.visual_styles
NARRATION = {"storyteller": "Storyteller", "devotional": "Devotional, slower", "energetic": "Energetic, faster"}
PACE = {3: "Fast: 3 shots per scene", 2: "Medium: 2 shots per scene", 1: "Calm: 1 shot per scene"}

with st.form("create"):
    topic = st.text_input("Topic", placeholder="Lord Shiva and the Power of Devotion", max_chars=300)
    language = st.segmented_control("Language", list(Language), default=Language(defaults.language), format_func=lambda v: v.label, required=True)
    category = st.selectbox("Story category", [None, *StoryCategory], format_func=lambda c: c.label if c else "Detect from the topic")
    duration = st.slider("Duration in seconds", MIN_DURATION, MAX_DURATION, defaults.duration_seconds, 5)
    scenes = st.slider("Number of scenes", MIN_SCENES, MAX_SCENES, defaults.scene_count,
                       help=f"Each scene needs at least {MIN_SECONDS_PER_SCENE} seconds.")
    pace = st.selectbox("Cutting pace", list(PACE), format_func=PACE.get)
    visual_style = st.selectbox("Visual style", list(styles), format_func=lambda s: styles[s]["label"])
    narration_style = st.selectbox("Narration style", list(NARRATION), format_func=NARRATION.get)
    with st.expander("More options"):
        look = app.default_look()
        images = st.selectbox("Pictures", list(IMAGE_CHOICES), index=list(IMAGE_CHOICES).index(look[0]), format_func=IMAGE_CHOICES.get)
        animation = st.selectbox("Animation mode", list(ANIMATION_CHOICES), index=list(ANIMATION_CHOICES).index(look[1]), format_func=ANIMATION_CHOICES.get,
                                 help="3D animation takes about half an hour for a 30-second video on a computer without a GPU.")
        speakers = {"piper": "Computer voice (Piper)", "studio": "Acted voices, one per character (VoxCPM2)", "placeholder": "Guide tone, no speech"}
        voice = st.selectbox("Voices", list(speakers), index=list(speakers).index(defaults.voice_provider), format_func=speakers.get)
        writer = st.selectbox("Story writer", ["template", "local_llm"],
                              format_func={"template": "Built-in story library", "local_llm": "Local language model"}.get)
        audience = st.text_input("Audience", "general")
        tone = st.text_input("Tone", "devotional")
    submitted = st.form_submit_button("Generate Story", type="primary", icon=":material/menu_book:", width="stretch")

if submitted:
    with errors():
        config = JobConfig(
            topic=topic, language=language, duration_seconds=duration, scene_count=scenes, category=category, audience=audience,
            tone=tone, shots_per_scene=pace, visual_style=visual_style, narration_style=narration_style, story_provider=writer,
            image_provider=images, animation_mode=animation, voice_provider=voice,
            render_profile=defaults.render_profile)
        app.orchestrator.stories.check_length(config)
        job = app.orchestrator.create_job(config)
        st.session_state["job_id"] = job.job_id
        with st.spinner("Writing the story"):
            app.orchestrator.generate_story(job.job_id)
        flash("Story ready")
        go("story")

st.caption(f"The built-in library holds {len(app.templates.templates)} hand-written stories and picks the closest one to your topic. "
           "It does not invent new stories. Connect a local language model in Settings for free-form topics.")
