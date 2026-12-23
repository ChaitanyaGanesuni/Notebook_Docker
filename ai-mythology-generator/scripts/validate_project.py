"""Checks that every required file exists, parses and imports. Run from anywhere: python scripts/validate_project.py"""

import importlib
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

FILES = ["CLAUDE.md", "README.md", "requirements.txt", "pyproject.toml", ".env.example", ".gitignore", "config/settings.yaml", "config/style_reference.json", "config/characters.json", "config/voices.json", "prompts/story_prompt.md", "prompts/character_prompt.md", "prompts/scene_prompt.md", "prompts/animation_prompt.md", "src/main.py", "src/orchestrator.py", "src/story_engine.py", "src/scene_planner.py", "src/character_engine.py", "src/image_engine.py", "src/animation_engine.py", "src/comfyui_client.py", "src/voice_engine.py", "src/music_engine.py", "src/subtitle_engine.py", "src/video_editor.py", "src/quality_checker.py", "providers/base.py", "providers/mock_provider.py", "providers/comfyui_provider.py", "providers/wan_provider.py", "providers/ffmpeg_provider.py", "providers/tts_provider.py", "providers/blender_provider.py", "blender/render.py", "blender/stages.py", "blender/human_base_mesh.blend", "scripts/install_blender.py", "workflows/character_generation.json", "workflows/scene_generation.json", "dashboard/app.py"]
FOLDERS = [f"assets/{n}" for n in ("characters", "backgrounds", "music", "sound_effects", "fonts")] + \
          [f"output/{n}" for n in ("scripts", "images", "clips", "audio", "subtitles", "final")] + ["reports", "tests"]
SECRET = re.compile(r"(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----)")
FORBIDDEN = {".mp4", ".mov", ".safetensors", ".ckpt", ".onnx", ".gguf", ".sqlite3", ".env"}
MAX_BYTES = 2_000_000


def problems() -> list[str]:
    found = [f"Missing file: {name}" for name in FILES if not (ROOT / name).is_file()]
    found += [f"Missing folder: {name}" for name in FOLDERS if not (ROOT / name).is_dir()]
    for path in [*ROOT.glob("config/*.json"), *ROOT.glob("workflows/*.json")]:
        try:
            json.loads(path.read_text(encoding="utf-8"))
        except ValueError as exc:
            found.append(f"{path.relative_to(ROOT)} is not valid JSON: {exc}")
    for package in ("src", "providers", "dashboard"):
        for path in sorted((ROOT / package).glob("*.py")):
            if package == "dashboard" and path.stem == "app":
                continue  # a Streamlit script, covered by tests/test_dashboard.py
            module = f"{package}.{path.stem}"
            try:
                importlib.import_module(module)
            except Exception as exc:
                found.append(f"{module} does not import: {type(exc).__name__}: {exc}")
    tracked = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split("\0")
    for name in filter(None, tracked):
        path = ROOT / name
        if not path.is_file():
            continue
        if path.suffix in FORBIDDEN or path.name == ".env":
            found.append(f"Should not be in Git: {name}")
        elif path.stat().st_size > MAX_BYTES:
            found.append(f"Too large for Git: {name}")
        elif SECRET.search(path.read_text(encoding="utf-8", errors="ignore")):
            found.append(f"Looks like it contains a secret: {name}")
    return found


if __name__ == "__main__":
    issues = problems()
    print("\n".join(issues) or "Project structure, JSON files, imports and tracked files are fine.")
    sys.exit(bool(issues))
