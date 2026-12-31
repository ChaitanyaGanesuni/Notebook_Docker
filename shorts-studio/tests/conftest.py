import json
import subprocess

import pytest

from studio import db, paths


@pytest.fixture
def home(tmp_path, monkeypatch):
    """Every test gets its own empty studio, so real data and projects are never touched."""
    for name in ("DATA", "PROJECTS", "SECRETS"):
        monkeypatch.setattr(paths, name, tmp_path / name.lower())
    monkeypatch.setattr(paths, "DB", tmp_path / "data" / "studio.db")
    return tmp_path


@pytest.fixture
def con(home):
    return db.connect(paths.DB)


def make_story(scale=1.0):
    beats = [("hook", 1.5), ("want", 2.5), ("struggle", 3), ("struggle", 3), ("low point", 3), ("turn", 2.5), ("miracle", 3), ("meaning", 2.5), ("close", 1)]
    shots = [dict(id=f"{i:02}", beat=b, dur=d * scale, place="hill", frame="close-up", camera="locked", cast=["mira"], action=f"Mira does thing {i}", sfx=["bell"]) for i, (b, d) in enumerate(beats, 1)]
    shots[4]["line"] = dict(who="mira", text="दीया बुझ गया", en="The lamp went out", at=.1)
    return dict(title="The lamp", logline="A lamp goes out", style="clay", cast=dict(mira=dict(look="a girl")), props={}, places=dict(hill="a hill"), shots=shots,
                levers=dict(hero="human", hook="object mystery", tone="tears", speech="sparse hindi", length="20-35s", ending="touch", title="outcome gap"),
                publish=dict(title="दीया बुझ गया…", description="An original story.", hashtags=["Bhakti"], synthetic=True))


@pytest.fixture
def story(home):
    s, p = make_story(), paths.project("lamp")
    p.mkdir(parents=True)
    (p / "story.json").write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")
    return s


@pytest.fixture(scope="session")
def good_film(tmp_path_factory):
    """A 22-second file that passes every technical check: nine moving scenes and steady sound."""
    out, total = tmp_path_factory.mktemp("film") / "film.mp4", 22
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"mandelbrot=s=270x480:r=30:end_scale=0.1", "-f", "lavfi", "-i", f"sine=f=220:r=48000",
                    "-t", str(total), "-vf", "scale=1080:1920:flags=neighbor,format=yuv420p,eq=brightness=0.1", "-af", "loudnorm=I=-14:TP=-1.5", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", "-ar", "48000", str(out)], check=True)
    return out
