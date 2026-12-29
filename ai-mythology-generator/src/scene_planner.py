"""Splits an approved story into timed, fully described scenes."""

import json
import re
from pathlib import Path

from src.config import NarrationSettings
from src.errors import InputError
from src.models import (
    CAMERA_MOVEMENTS,
    FILM_STYLES,
    MAX_SCENES,
    MIN_SCENES,
    CharacterProfile,
    Insert,
    JobConfig,
    Scene,
    ScenePlan,
    Story,
    StoryBeat,
)
from src.speech import estimate_seconds
from src.style import StyleGuide, load_prompt

MIN_SCENE_SECONDS = 2.5
MIN_SHOT_PLAN_SECONDS = 1.3
ENDING_HOLD_SECONDS = 1.0  # extra time on the last scene for the call to action


def _join_prompt(text: str) -> str:
    parts = [part.strip() for part in re.split(r"[,\n]", text)]
    return ", ".join(dict.fromkeys(part for part in parts if part))


class ScenePlanner:
    def __init__(self, style: StyleGuide, narration: NarrationSettings):
        self.style = style
        self.narration = narration
        self.prompt = load_prompt("scene_prompt")

    def plan(self, story: Story, config: JobConfig, characters: dict[str, CharacterProfile]) -> ScenePlan:
        if not MIN_SCENES <= len(story.beats) <= MAX_SCENES:
            raise InputError(f"A video needs {MIN_SCENES} to {MAX_SCENES} scenes; this story has {len(story.beats)}.")
        scenes = []
        for index, (beat, duration) in enumerate(zip(story.beats, self._durations(story, config), strict=True), 1):
            used = {*beat.character_ids, *(c for i in beat.inserts for c in i.character_ids), *([beat.speaker] if beat.speaker else [])}
            missing = sorted(used - set(characters))
            if missing:
                raise InputError(f"Scene {index} uses unknown characters: {', '.join(missing)}. "
                                 "Add them in the Character Library or remove them.")
            scene = Scene(
                scene_id=f"scene_{index:02d}", role=beat.role, duration=duration, narration=beat.narration,
                visual_description=beat.visual_description, positive_prompt="",
                negative_prompt=self.style.visual_styles.get(config.visual_style, {}).get("negative") or self.style.negative_prompt, character_ids=beat.character_ids,
                environment=beat.environment, camera_angle=beat.camera_angle,
                camera_movement=beat.camera_movement if beat.camera_movement in CAMERA_MOVEMENTS else "zoom_in",
                lighting=beat.lighting or "golden_hour",
                animation_instructions=beat.animation_instructions, sound_effects=beat.sound_effects, speaker=beat.speaker, delivery=beat.delivery, hold=beat.hold,
                stage=beat.stage,
                inserts=[i.model_copy() for i in (beat.inserts or self._default_inserts(beat, characters))[:self._insert_count(duration, config)]],
            )
            self.write_prompts(scene, config.visual_style, characters)
            scenes.append(scene)
        plan = ScenePlan(language=story.language, total_duration=config.duration_seconds, scenes=scenes, seeds={})
        plan.seeds = {s.scene_id: (config.seed * 1000 + i) % 2**31 for i, s in enumerate(plan.shots)}
        plan.warnings = self.validate(plan, config, characters)
        return plan

    @staticmethod
    def _default_inserts(beat: StoryBeat, characters: dict[str, CharacterProfile]) -> list[Insert]:
        """Cutaways for beats that have none: the first character's face, then a moving detail."""
        if beat.stage or beat.complete:  # a staged 3D shot is complete; an invented cutaway would have no 3D scene
            return []
        inserts = []
        if beat.character_ids:
            who = beat.character_ids[0]
            inserts.append(Insert(visual_description=f"face of {characters[who].name}, strong emotion in the eyes",
                                  character_ids=[who], camera_movement="zoom_in"))
        detail = beat.animation_instructions.split(",")[0].strip()
        if detail:
            inserts.append(Insert(visual_description=f"detail: {detail}", camera_angle="close-up", camera_movement="drift"))
        return inserts

    @staticmethod
    def _insert_count(duration: float, config: JobConfig) -> int:
        """As many cutaways as asked for, as long as every shot stays on screen long enough to be read."""
        return min(config.shots_per_scene, int(duration / MIN_SHOT_PLAN_SECONDS)) - 1

    def write_prompts(self, scene: Scene, visual_style: str, characters: dict[str, CharacterProfile]) -> None:
        """Fill in the image prompt of the main shot and of every cutaway."""
        scene.motion_style = self.style.visual_styles.get(visual_style, {}).get("motion", "")
        main, *cutaways = scene.shots
        scene.positive_prompt = self.build_prompt(main, visual_style, characters)
        for insert, shot in zip(scene.inserts, cutaways, strict=True):
            insert.positive_prompt = self.build_prompt(shot, visual_style, characters)

    def build_prompt(self, scene: Scene, visual_style: str, characters: dict[str, CharacterProfile]) -> str:
        style = self.style.visual_styles.get(visual_style)
        if style is None:
            raise InputError(f"Unknown visual style '{visual_style}'.")
        if visual_style in FILM_STYLES:
            return self._film_prompt(scene, style, [characters[c] for c in scene.character_ids])
        return _join_prompt(self.prompt.substitute(
            camera_angle=scene.camera_angle, visual_description=scene.visual_description,
            characters=", ".join(characters[c].prompt_tag for c in scene.character_ids),
            environment=self.style.environments.get(scene.environment, scene.environment),
            lighting=self.style.lighting.get(scene.lighting, scene.lighting),
            visual_style=style["prompt"], base_prompt=self.style.base_prompt,
        ))

    def _film_prompt(self, scene: Scene, style: dict, cast: list[CharacterProfile]) -> str:
        """Whole sentences, which newer picture models follow far better than lists of words."""
        extreme = "extreme" in scene.camera_angle
        near = extreme or not any(word in scene.camera_angle for word in ("wide", "medium"))
        people = []
        for person in cast:
            people.append(person.realistic_face or f"{person.name}: {person.appearance}, {person.facial_features}, {person.hairstyle}.")
            if not extreme:  # naming clothes makes the camera step back until they are visible
                people.append(person.realistic_clothes or f"Clothing: {person.clothing}, {person.accessories}.")
        place = self.style.environments.get(scene.environment, scene.environment)
        light = self.style.lighting.get(scene.lighting, scene.lighting)
        # The model draws everything that is named, so a near shot only gets the kind of place and the colours of the light.
        where = f"The place: {place}."
        if near:
            where, light = f"Far behind, dark and out of focus: {place.split(',')[0]}.", re.sub(r" through [^,]*", "", light)
        if extreme:
            where = "The face or object is cropped by the edges of the picture and fills it completely. The background is black."
        shot = f"{scene.camera_angle.capitalize()} of {scene.visual_description}."
        return " ".join(filter(None, [style.get("opening"), shot, *people, where, f"The light: {light}.", style["prompt"]]))

    def _durations(self, story: Story, config: JobConfig) -> list[float]:
        """Share the requested duration in proportion to how long each narration takes to speak."""
        needs = [estimate_seconds(b.narration, story.language, config.speaking_speed) + self.narration.lead_seconds
                 + self.narration.tail_seconds + b.hold for b in story.beats]
        needs[-1] += ENDING_HOLD_SECONDS
        total = float(config.duration_seconds)
        scale = total / sum(needs)
        durations = [max(MIN_SCENE_SECONDS, need * scale) for need in needs]
        # Clamping short scenes can overshoot; take the excess from the longer ones.
        for _ in range(5):
            excess = sum(durations) - total
            if excess <= 1e-6:
                break
            flexible = [i for i, d in enumerate(durations) if d > MIN_SCENE_SECONDS]
            room = sum(durations[i] - MIN_SCENE_SECONDS for i in flexible)
            for i in flexible:
                durations[i] -= excess * (durations[i] - MIN_SCENE_SECONDS) / room
        rounded = [round(d, 2) for d in durations[:-1]]
        return [*rounded, round(total - sum(rounded), 2)]

    def retime(self, plan: ScenePlan, story: Story, config: JobConfig) -> None:
        """Share the duration again after narration changed."""
        for scene, duration in zip(plan.scenes, self._durations(story, config), strict=True):
            scene.duration = duration

    def validate(self, plan: ScenePlan, config: JobConfig, characters: dict[str, CharacterProfile]) -> list[str]:
        """Raise on plans that cannot be rendered; return warnings on ones that could be better."""
        warnings = []
        if abs(sum(s.duration for s in plan.scenes) - plan.total_duration) > 0.05:
            raise InputError("Scene durations do not add up to the video duration.")
        pads = self.narration.lead_seconds + self.narration.tail_seconds
        for scene in plan.scenes:
            used = {*(c for shot in scene.shots for c in shot.character_ids), *([scene.speaker] if scene.speaker else [])}
            unknown = sorted(used - set(characters))
            if unknown:
                raise InputError(f"{scene.scene_id} uses unknown characters: {', '.join(unknown)}")
            if scene.duration < 2.0:
                raise InputError(f"{scene.scene_id} is only {scene.duration:.1f} s long; the minimum is 2 s.")
            spoken = estimate_seconds(scene.narration, plan.language, config.speaking_speed)
            if spoken + pads > scene.duration * self.narration.max_speedup:
                warnings.append(f"{scene.scene_id}: the narration may be too long for {scene.duration:.1f} s.")
            if scene.environment not in self.style.environments:
                warnings.append(f"{scene.scene_id}: '{scene.environment}' is not in the style guide, so its look may drift.")
        for before, after in zip(plan.shots, plan.shots[1:], strict=False):
            same = ("environment", "camera_angle", "camera_movement", "character_ids")
            if all(getattr(before, f) == getattr(after, f) for f in same):
                warnings.append(f"{before.scene_id} and {after.scene_id} use the same shot. Change the camera on one.")
        if sum(bool(s.character_ids) for s in plan.scenes) < len(plan.scenes) / 2:
            warnings.append("Most scenes have no characters.")
        return warnings


def save_plan(plan: ScenePlan, path: Path) -> None:
    path.write_text(json.dumps(plan.model_dump(mode="json"), ensure_ascii=False, indent=2), encoding="utf-8")
