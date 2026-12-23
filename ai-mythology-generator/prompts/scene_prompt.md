# Scene image prompt

Used by `src/scene_planner.py` to build `positive_prompt` for every shot. The look comes first: when it was last, SDXL
drifted to realistic skin. The action follows directly, because early words weigh most.

---
$base_prompt, $camera_angle of $visual_description, $characters, $environment, $lighting, $visual_style
