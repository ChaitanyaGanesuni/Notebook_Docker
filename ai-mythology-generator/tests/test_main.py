import subprocess
import sys

import pytest

from src import main
from src.config import PROJECT_ROOT


@pytest.fixture
def cli(app, monkeypatch, capsys):
    monkeypatch.setattr(main, "build_app", lambda settings: app)

    def run(*args):
        code = main.main(list(args))
        return code, capsys.readouterr()

    return run


def test_make_shows_the_story_and_waits_for_approval(cli, app):
    code, out = cli("make", "Lord Shiva and the Power of Devotion", "--duration", "30", "--scenes", "6")
    job = app.db.list_jobs()[0]
    assert code == 0 and job.story.title in out.out and job.job_id in out.out and not job.approved
    assert cli("run", job.job_id)[0] == 1, "production needs approval"
    assert cli("approve", job.job_id)[0] == 0 and app.orchestrator.job(job.job_id).approved
    code, out = cli("run", job.job_id, "--until", "SCENE_PLANNING")
    assert code == 0 and "SCENE_PLANNING" in out.out
    assert job.job_id in cli("list")[1].out


def test_missing_voice_is_reported_and_not_replaced(cli):
    code, out = cli("make", "Lord Shiva", "--duration", "30", "--scenes", "6", "--approve")
    assert code == 1 and "No Hindi voice is installed" in out.out and "voices --install" in out.out


def test_mistakes_are_explained(cli):
    code, out = cli("make", "Shiva", "--duration", "30", "--scenes", "10")
    assert code == 1 and "Use at most 6 scenes" in out.err and "Traceback" not in out.err
    assert cli("story", "nothing")[0] == 1


def test_doctor_and_voice_list(cli):
    code, out = cli("doctor")
    assert code == 0 and "FFmpeg" in out.out and "ComfyUI is not running" in out.out
    assert "NOT for monetised videos" in cli("voices")[1].out


def test_project_validation_passes():
    result = subprocess.run([sys.executable, "scripts/validate_project.py"], cwd=PROJECT_ROOT, capture_output=True, text=True)
    assert result.returncode == 0, result.stdout + result.stderr
