"""Real 3D scenes, rendered by Blender from the scripts in `blender/`. Blender runs as a separate program."""

import json
import logging
import queue
import re
import shutil
import subprocess
import tempfile
import threading
from collections.abc import Callable
from functools import cached_property
from pathlib import Path

from providers.base import (
    AnimationProvider,
    AnimationRequest,
    AnimationResult,
    ImageProvider,
    ImageRequest,
    ImageResult,
)
from src.assets import fingerprint
from src.config import PROJECT_ROOT, BlenderSettings
from src.errors import InputError, MediaError, ProviderUnavailableError, TransientError
from src.ffmpeg_utils import run_ffmpeg
from src.models import CharacterProfile, Scene

logger = logging.getLogger(__name__)
SCRIPTS = PROJECT_ROOT / "blender"
BASE_MESH = SCRIPTS / "human_base_mesh.blend"
OLDEST, NEWEST = (4, 2), (4, 5)
STILL_SECONDS = 2.0  # a still shows the middle of a shot this long

CAST = ("markandeya", "shiva", "yama", "nandanar")
# stage name -> (what it shows, who is in it)
STAGES: dict[str, tuple[str, tuple[str, ...]]] = {
    "vigil": ("Markandeya alone before the Shivling, wide", ("markandeya",)),
    "boy_eyes": ("Markandeya's frightened eyes", ("markandeya",)),
    "lamp": ("Brass lamp in the wind", ()),
    "prayer": ("Markandeya holds the Shivling and prays", ("markandeya",)),
    "hands_on_stone": ("His hand on the stone", ("markandeya",)),
    "tear": ("A tear on his cheek", ("markandeya",)),
    "arrival": ("Yama in the moonlit doorway", ("yama",)),
    "steps": ("Yama's heavy steps", ("yama",)),
    "lamps_tremble": ("Small lamps tremble", ()),
    "demand": ("Yama speaks, rope in hand", ("yama",)),
    "yama_face": ("Yama's burning eyes", ("yama",)),
    "noose_in_hand": ("Hands pull the rope tight", ("yama",)),
    "noose_falls": ("The rope closes round the boy and the Shivling", ("markandeya", "yama")),
    "noose_flies": ("The rope flies through the air", ()),
    "light_breaks": ("Golden light bursts from the Shivling", ()),
    "shiva_appears": ("Shiva appears and speaks", ("shiva",)),
    "shiva_face": ("Shiva opens his eyes", ("shiva",)),
    "yama_steps_back": ("Yama steps back", ("yama",)),
    "yama_bows": ("Yama kneels and bows", ("yama", "markandeya")),
    "rope_on_floor": ("The rope lies on the floor", ()),
    "lamps_light_up": ("The lamps light up again", ()),
    "blessing": ("Shiva blesses Markandeya", ("shiva", "markandeya")),
    "boy_smiles": ("Markandeya smiles", ("markandeya",)),
    "hand_on_shoulder": ("Shiva's hand on the boy's shoulder", ("shiva", "markandeya")),
    "temple_night": ("Nandanar walks to the temple at night, wide", ("nandanar",)),
    "devotee_waits": ("Nandanar waits before the gate", ("nandanar",)),
    "nandi_blocks": ("Stone Nandi blocks his view", ("nandanar",)),
    "devotee_face": ("Nandanar's hopeful face", ("nandanar",)),
    "nandi_side": ("The great stone Nandi", ()),
    "nandi_eye": ("Nandi's stone eye", ()),
    "devotee_tear": ("A tear on Nandanar's cheek", ("nandanar",)),
    "devotee_prays": ("Nandanar kneels and prays", ("nandanar",)),
    "shiva_listens": ("Shiva speaks beside the Shivling", ("shiva",)),
    "shiva_smiles": ("Shiva smiles", ("shiva",)),
    "stone_trembles": ("Nandi's base trembles", ()),
    "nandi_moves": ("Nandi slides aside, wide", ("nandanar",)),
    "nandi_turns": ("Nandi slides aside in the dust", ()),
    "path_of_light": ("The path of light to the Shivling", ("nandanar",)),
    "devotee_joy": ("Nandanar's joy", ("nandanar",)),
    "hall_lamp": ("Clay lamp on a pillar", ()),
    "shivling_glow": ("The Shivling in lamplight", ()),
    "nandi_at_rest": ("Nandi sits aside, the way is open", ()),
    "arms_raised": ("Nandanar raises his arms in the light", ("nandanar",)),
}
CLOSE_UPS = {("markandeya",): "boy_eyes", ("yama",): "yama_face", ("shiva",): "shiva_face", ("nandanar",): "devotee_face",
             ("markandeya", "shiva"): "hand_on_shoulder"}
WIDER = {("markandeya",): "prayer", ("yama",): "demand", ("shiva",): "shiva_appears", ("nandanar",): "devotee_prays", ("markandeya", "shiva"): "blessing",
         ("markandeya", "yama"): "noose_falls"}


def stage_for(shot: Scene) -> str | None:
    """The 3D stage for a shot: the one the story names, or one that fits its characters. None when there is none."""
    if shot.stage in STAGES:
        return shot.stage
    who = tuple(sorted(shot.character_ids))
    close = "close-up" in shot.camera_angle
    return (CLOSE_UPS.get(who) if close else None) or WIDER.get(who)


class Blender:
    """Finds Blender and runs one render job at a time."""

    def __init__(self, settings: BlenderSettings):
        self.settings = settings

    @staticmethod
    def _candidates() -> list[Path]:
        folders = [PROJECT_ROOT / "tools", Path("C:/Program Files/Blender Foundation"), Path("/Applications/Blender.app/Contents/MacOS")]
        found = [p for folder in folders if folder.is_dir() for pattern in ("blender", "blender.exe", "Blender", "*/blender", "*/blender.exe")
                 for p in sorted(folder.glob(pattern), reverse=True) if p.is_file()]
        on_path = shutil.which("blender")
        return [*found, *([Path(on_path)] if on_path else [])]

    @cached_property
    def executable(self) -> Path:
        if self.settings.executable:
            path = Path(self.settings.executable).expanduser()
            if not path.is_file():
                raise ProviderUnavailableError(f"BLENDER_PATH points to {path}, which does not exist.")
            return path
        for path in self._candidates():
            return path
        raise ProviderUnavailableError(
            "Blender is not installed. Run: python scripts/install_blender.py (free, about 350 MB), or install it from "
            "blender.org and set BLENDER_PATH in .env.")

    @cached_property
    def version(self) -> tuple[int, int]:
        try:
            text = subprocess.run([str(self.executable), "--version"], capture_output=True, text=True, timeout=60, check=False).stdout
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise ProviderUnavailableError(f"Blender at {self.executable} does not start: {exc}") from exc
        match = re.search(r"Blender (\d+)\.(\d+)", text)
        if not match:
            raise ProviderUnavailableError(f"{self.executable} does not look like Blender.")
        return int(match[1]), int(match[2])

    def check_available(self) -> None:
        if not OLDEST <= self.version <= NEWEST:
            raise ProviderUnavailableError("Blender {}.{} is installed; the 3D scenes need 4.2 to 4.5.".format(*self.version))

    def settings_key(self, still: bool = False) -> dict:
        scripts = fingerprint(*(p.read_text(encoding="utf-8") for p in sorted(SCRIPTS.glob("*.py"))))
        keep = self.settings.model_dump(exclude={"executable", "device", "threads", "timeout_seconds", *({"fps", "smooth"} if still else ())})
        return {**keep, "scripts": scripts, "finish": FINISH}

    def size(self, width: int, height: int) -> tuple[int, int]:
        """The render size: never larger than the video needs."""
        share = min(1.0, self.settings.width / width, self.settings.height / height)
        return max(2, round(width * share / 2) * 2), max(2, round(height * share / 2) * 2)

    def render(self, folder: Path, job: dict, on_frame: Callable[[int], None] = lambda done: None) -> None:
        """Render the frames `job` asks for into `folder` as 00000.png, 00001.png, ..."""
        s = self.settings
        job = {**job, "folder": str(folder), "samples": s.samples, "threads": s.threads, "gpu": s.device == "gpu", "base_mesh": str(BASE_MESH)}
        job_file = folder / "job.json"
        job_file.write_text(json.dumps(job), encoding="utf-8")
        command = [str(self.executable), "--background", "--factory-startup", "--python-exit-code", "1", "--python", str(SCRIPTS / "render.py"), "--", str(job_file)]
        process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
        lines: queue.Queue[str | None] = queue.Queue()

        def read() -> None:
            for line in process.stdout:
                lines.put(line.rstrip())
            lines.put(None)

        threading.Thread(target=read, daemon=True).start()
        log, done = [], 0
        try:
            while (line := lines.get(timeout=s.timeout_seconds)) is not None:
                if line.startswith("FRAME"):
                    done += 1
                    on_frame(done)
                elif line:
                    log = [*log[-30:], line]
        except queue.Empty as exc:
            raise TransientError(f"Blender produced nothing for {s.timeout_seconds:.0f} s and was stopped.") from exc
        finally:  # also reached when on_frame raises because the user pressed Stop
            if process.poll() is None and lines.empty():
                try:
                    process.wait(timeout=10 if done else 0.1)
                except subprocess.TimeoutExpired:
                    process.kill()
            elif process.poll() is None:
                process.kill()
            process.wait()
        expected = len(job["only"]) if job.get("only") else job["frames"]
        if process.returncode or done < expected:
            reason = next((entry for entry in reversed(log) if "Error" in entry), log[-1] if log else "no message")
            logger.error("Blender failed:\n%s", "\n".join(log))
            if process.returncode in (-9, 137):
                raise TransientError("Blender was stopped by the system, most likely because memory ran out.")
            raise MediaError(f"Blender could not render this scene: {reason}")


# A soft glow round bright things, a little more contrast, darker edges.
FINISH = ("split[a][b];[b]curves=all='0/0 0.62/0 1/0.75',gblur=sigma={blur}[g];[a][g]blend=all_mode=screen,"
          "eq=contrast=1.10:saturation=1.10:gamma=1.12,vignette=PI/5.5")


def finishing(width: int) -> str:
    return "format=gbrp," + FINISH.format(blur=round(width / 34, 1))


class BlenderImageProvider(ImageProvider):
    """One frame of the 3D shot, for approving scenes, character pictures and the thumbnail."""

    name = "blender"

    def __init__(self, blender: Blender):
        self.blender = blender

    def check_available(self) -> None:
        self.blender.check_available()

    def settings_key(self) -> dict:
        return self.blender.settings_key(still=True)

    def supports(self, shot: Scene) -> bool:
        return stage_for(shot) is not None

    def supports_character(self, character_id: str) -> bool:
        return character_id in CAST

    def shot_key(self, shot: Scene, seed: int, visual_style: str, characters: list[CharacterProfile], references: list[Path]) -> tuple:
        return (stage_for(shot),)

    def generate(self, request: ImageRequest) -> ImageResult:
        who = request.characters[0].character_id if request.is_character_reference else None
        stage = "portrait" if who else stage_for(request.shot)
        if stage is None:
            raise InputError("There is no 3D scene for this shot.")
        width, height = self.blender.size(request.width, request.height)
        fps = 30
        frames = round(STILL_SECONDS * fps)
        middle = frames // 2
        with tempfile.TemporaryDirectory(prefix="blender_") as folder:
            self.blender.render(Path(folder), {"stage": stage, "who": who, "frames": frames, "fps": fps, "only": [middle], "width": width, "height": height, "mouth": []})
            run_ffmpeg(["-i", Path(folder) / f"{middle:05d}.png", "-vf",
                        f"{finishing(width)},scale={request.width}:{request.height}:flags=lanczos,format=rgb24", request.output_path])
        return ImageResult(request.output_path, {"method": "3D render (Blender)", "stage": stage, "render_size": [width, height]})


class BlenderAnimationProvider(AnimationProvider):
    name = "blender"
    makes_own_pictures = True

    def __init__(self, blender: Blender):
        self.blender = blender

    def check_available(self) -> None:
        self.blender.check_available()

    def settings_key(self) -> dict:
        return self.blender.settings_key()

    def supports(self, shot: Scene) -> bool:
        return stage_for(shot) is not None

    def shot_key(self, shot: Scene, picture: tuple, mouth: list[float]) -> tuple:
        return (stage_for(shot), [round(m, 2) for m in mouth])

    def animate(self, request: AnimationRequest) -> AnimationResult:
        stage = stage_for(request.shot)
        if stage is None:
            raise InputError("There is no 3D scene for this shot.")
        settings = self.blender.settings
        width, height = self.blender.size(request.width, request.height)
        fps = min(settings.fps, request.fps)
        frames = -(-request.frames * fps // request.fps) + 1  # one more, so there is something to blend towards at the end
        with tempfile.TemporaryDirectory(prefix="blender_") as folder:
            self.blender.render(Path(folder), {"stage": stage, "frames": frames, "fps": fps, "width": width, "height": height,
                                               "mouth": [round(m, 3) for m in request.mouth], "mouth_fps": request.fps},
                                lambda done: request.on_progress(0.97 * done / frames) if request.on_progress else None)
            smooth = f"minterpolate=fps={request.fps}:mi_mode=mci:mc_mode=aobmc:vsbmc=1:scd=none," if settings.smooth and fps < request.fps else ""
            run_ffmpeg(["-framerate", fps, "-i", Path(folder) / "%05d.png", "-vf",
                        f"{finishing(width)},{smooth}fps={request.fps},scale={request.width}:{request.height}:flags=lanczos,"
                        "tpad=stop_mode=clone:stop_duration=1,format=yuv420p", "-frames:v", request.frames, "-r", request.fps,
                        "-c:v", "libx264", "-crf", request.crf, "-preset", "veryfast", request.output_path])
        if request.on_progress:
            request.on_progress(1.0)
        return AnimationResult(request.output_path, {"stage": stage, "render_size": [width, height], "render_fps": fps})
