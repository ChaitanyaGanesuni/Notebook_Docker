import json
import shutil

import pytest

from studio import assemble, paths, publish


class FakeYouTube:
    """Stands in for the Google client and records what would have been sent."""
    def __init__(self, fail=False):
        self.sent, self.fail = [], fail

    def videos(self): return self
    def captions(self): return self

    def insert(self, **kw):
        self.sent.append(kw)
        return self

    def execute(self):
        if self.fail:
            raise ConnectionError("dropped")
        return dict(id="abc123")


media = lambda path, mime: str(path)


_seen = {}


@pytest.fixture
def ready(con, story, good_film, monkeypatch):
    """An approved-quality film in place. The real checks run once per distinct file, then are reused."""
    real = publish.qc.check
    monkeypatch.setattr(publish.qc, "check", lambda f, s: _seen.setdefault(assemble.sha(f), real(f, s)) if assemble.sha(f) not in _seen else _seen[assemble.sha(f)])
    shutil.copy(good_film, publish.film("lamp"))
    return con


def edit(fn):
    p = paths.project("lamp") / "story.json"
    s = json.loads(p.read_text(encoding="utf-8"))
    fn(s)
    p.write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")


def test_nothing_uploads_without_approval(ready):
    yt = FakeYouTube()
    with pytest.raises(PermissionError):
        publish.upload(ready, "lamp", yt, media)
    publish.register(ready, "lamp")
    with pytest.raises(PermissionError):
        publish.upload(ready, "lamp", yt, media)
    assert yt.sent == []


def test_approved_video_goes_up_once_private_and_labelled_as_ai(ready):
    yt = FakeYouTube()
    publish.approve(ready, "lamp", "yes post this one", "2030-01-05T19:30:00+05:30")
    assert publish.upload(ready, "lamp", yt, media) == "abc123"
    status = yt.sent[0]["body"]["status"]
    assert status == dict(privacyStatus="private", selfDeclaredMadeForKids=False, containsSyntheticMedia=True, publishAt="2030-01-05T14:00:00Z")
    with pytest.raises(RuntimeError, match="already on YouTube"):
        publish.upload(ready, "lamp", yt, media)


@pytest.mark.parametrize("change", ["film", "title", "description"])
def test_any_change_after_approval_blocks_the_upload(ready, change):
    publish.approve(ready, "lamp", "yes")
    if change == "film":
        with publish.film("lamp").open("ab") as f:
            f.write(b"x")
    else:
        edit(lambda s: s["publish"].update({change: "something else"}))
    yt = FakeYouTube()
    with pytest.raises(PermissionError, match="changed after approval"):
        publish.upload(ready, "lamp", yt, media)
    assert yt.sent == []


def test_a_dropped_upload_is_not_repeated_blindly(ready):
    publish.approve(ready, "lamp", "yes")
    with pytest.raises(ConnectionError):
        publish.upload(ready, "lamp", FakeYouTube(fail=True), media)
    with pytest.raises(RuntimeError, match="Check YouTube Studio"):
        publish.upload(ready, "lamp", FakeYouTube(), media)


def test_approval_needs_the_owners_words_and_a_future_time(ready):
    with pytest.raises(ValueError):
        publish.approve(ready, "lamp", " ")
    with pytest.raises(ValueError, match="past"):
        publish.approve(ready, "lamp", "yes", "2020-01-01T10:00:00+05:30")
    with pytest.raises(ValueError, match="zone"):
        publish.approve(ready, "lamp", "yes", "2030-01-01T10:00:00")
    assert not ready.execute("SELECT 1 FROM productions WHERE status='approved'").fetchone()


def test_package_is_complete(ready):
    out = publish.package("lamp")
    assert {"lamp.mp4", "cover.jpg", "youtube.txt", "instagram.txt"} <= {f.name for f in out.iterdir()}
    assert "synthetic content = Yes" in (out / "youtube.txt").read_text(encoding="utf-8")


def test_a_faulty_film_cannot_be_approved(ready):
    publish.film("lamp").write_bytes(b"")
    with pytest.raises(Exception):
        publish.approve(ready, "lamp", "yes")
    assert not ready.execute("SELECT 1 FROM productions WHERE status='approved'").fetchone()
